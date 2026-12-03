import {NextResponse} from "next/server";
import nodemailer from "nodemailer";
import {getCrmUser,validCrmOrigin} from "@/app/lib/crm-google-session";
import {CrmError,readSnapshot,writeSnapshot} from "@/app/lib/crm-blob";
import {umblerConfig,safeMailFailure} from "@/app/lib/umbler-config";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=45;
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"}});
const path="ey-crm/prospect-agent/internal-smoke/2026-12-03.json";
const to="financeiro@eyagencia.com.br";
const subject="Teste interno do SDR em produção";
const body="Mensagem de teste da EYAGENCIA para validar o envio do SDR em produção. Não é uma abordagem comercial e não precisa de resposta.";
const messageId="<sdr-smoke-20261203@eyagencia.com.br>";
type Smoke={state:"claimed"|"accepted"|"uncertain";timestamp:string;messageId?:string};
export async function POST(request:Request){
 if(!await getCrmUser())return json({error:"Entre com sua conta Google."},401);
 if(!validCrmOrigin(request))return json({error:"Origem inválida."},403);
 if(process.env.VERCEL_ENV!=="production"||process.env.EY_PROSPECT_SEND_DISABLED!=="1"||Date.now()>=Date.parse("2026-12-04T03:00:00Z"))return json({error:"Teste interno indisponível ou disparos automáticos não pausados."},403);
 if(!request.headers.get("content-type")?.startsWith("application/json"))return json({error:"Formato inválido."},415);
 try{if(await request.text()!=='{"confirm":true}')return json({error:"Confirmação inválida."},400);}catch{return json({error:"Confirmação inválida."},400);}
 const token=process.env.BLOB_READ_WRITE_TOKEN,storeId=token?.split("_")[3];
 if(!token||!storeId||!/^[A-Za-z0-9]+$/.test(storeId))return json({error:"Registro de teste indisponível; nenhum envio tentado."},503);
 const cfg={token,storeId};
 let c:ReturnType<typeof umblerConfig>;
 try{c=umblerConfig("contato",{UMBLER_CONTATO_PASSWORD:process.env.UMBLER_CONTATO_PASSWORD});}catch{return json({error:"Configuração da caixa comercial indisponível."},503);}
 try{
  const prior=await readSnapshot<Smoke>(path,cfg);
  if(prior)return json({error:"Já existe uma tentativa; não será reenviada.",result:prior.rows[0]},409);
  await writeSnapshot<Smoke>([{state:"claimed",timestamp:new Date().toISOString()}],cfg,path);
 }catch(e){
  if(e instanceof CrmError&&e.status===409)return json({error:"Teste já reservado; não será reenviado."},409);
  return json({error:"Não foi possível reservar o teste; nenhum envio tentado."},503);
 }
 const transport=nodemailer.createTransport({host:c.smtpHost,port:c.smtpPort,secure:false,requireTLS:true,auth:{user:c.user,pass:c.pass},tls:{rejectUnauthorized:true,minVersion:"TLSv1.2"},connectionTimeout:7000,greetingTimeout:7000,socketTimeout:15000,logger:false,debug:false});
 let state:Smoke["state"]="uncertain",reason="Aceite do servidor não confirmado.";
 try{
  const result=await transport.sendMail({from:{name:"EYAGENCIA",address:c.user},to,subject,text:body,messageId,disableFileAccess:true,disableUrlAccess:true});
  if((result.accepted||[]).some((value:unknown)=>String(value).toLowerCase()===to))state="accepted";
 }catch(e){reason=safeMailFailure(e);}finally{transport.close();}
 const result:Smoke={state,timestamp:new Date().toISOString(),messageId};
 try{const ledger=await readSnapshot<Smoke>(path,cfg);if(ledger)await writeSnapshot([result],cfg,path,ledger.version);}catch{/* The original reservation prevents a duplicate. */}
 console.info("[sdr-smoke]",{state,messageId});
 return state==="accepted"?json({result}):json({result,error:reason+" Não repetir automaticamente."},502);
}
