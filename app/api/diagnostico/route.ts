import {createHmac,randomInt,randomUUID,timingSafeEqual} from "node:crypto";
import nodemailer from "nodemailer";
import {readSnapshot,writeSnapshot,CrmError} from "../../lib/crm-blob";
import {blank,type Row,todayBR} from "../../lib/crm-model";
import {umblerConfig} from "../../lib/umbler-config";
import {auditCandidate} from "../../lib/prospect-agent-network";
import {parseLead,report,leadRow} from "../../lib/diagnostico";
export const runtime="nodejs";
export const maxDuration=150;
const json=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail=(error:string,status=400)=>json({error},status);
const origin="https://www.eyagencia.com.br";
type Challenge={start:number;count:number;attempts:number;expires:number;proof:string;used:boolean};
export async function POST(req:Request){
 if(![origin,"https://eyagencia.com.br"].includes(req.headers.get("origin")||"")||!req.headers.get("content-type")?.startsWith("application/json"))return fail("Acesse pelo site da EYAGENCIA.",403);
 const len=Number(req.headers.get("content-length"));
 if(!len||len>4000)return fail("Revise os campos.");
 const b=await req.json().catch(()=>null);
 let l:ReturnType<typeof parseLead>;
 try{l=parseLead(b)}catch{return fail("Revise seus dados. Use só o domínio do site e um telefone com DDD.")}
 const token=process.env.BLOB_READ_WRITE_TOKEN||"",key=process.env.EY_PAGESPEED_API_KEY;
 const cfg={token,storeId:token.split("_")[3]};
 if(!cfg.storeId||!key)return fail("Diagnóstico temporariamente indisponível.",503);
 const hash=(s:string)=>createHmac("sha256",token).update("diagnostico-v1:"+s).digest("hex");
 const path="ey-crm/diagnostico/"+hash(l.email)+".json";
 const now=Date.now();
 const wait=()=>fail("Limite de solicitações atingido. Tente mais tarde.",429);
 try{
  const state=await readSnapshot<Challenge>(path,cfg),prev=state?.rows[0];
  const config=umblerConfig("contato",process.env);
  async function mail(subject:string,text:string){
   const smtp=nodemailer.createTransport({host:config.smtpHost,port:config.smtpPort,secure:false,requireTLS:true,auth:{user:config.user,pass:config.pass},tls:{rejectUnauthorized:true,minVersion:"TLSv1.2"},connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000});
   try{const r=await smtp.sendMail({from:{name:"EYAGENCIA",address:config.user},to:l.email,subject,text,disableFileAccess:true,disableUrlAccess:true});return r.accepted.length===1}finally{smtp.close()}
  }
  if(b.action==="code"){
   const recent=prev&&now-prev.start<86400000;
   if(recent&&(prev.count>=4||prev.expires>now+540000))return wait();
   const ip=req.headers.get("x-vercel-forwarded-for")||req.headers.get("x-real-ip")||"shared";
   for(const [name,cap] of [[hash(ip),8],["total",80]] as const){
    const p="ey-crm/diagnostico/limite-"+name+".json";
    const s=await readSnapshot<{day:string;n:number}>(p,cfg),day=todayBR();
    const n=s?.rows[0]?.day===day?s.rows[0].n:0;
    if(n>=cap)return wait();
    await writeSnapshot([{day,n:n+1}],cfg,p,s?.version);
   }
   const code=String(randomInt(100000,1000000)),expires=now+600000;
   await writeSnapshot([{start:recent?prev.start:now,count:recent?prev.count+1:1,attempts:0,expires,used:false,proof:hash(JSON.stringify(l)+expires+code)}],cfg,path,state?.version);
   const ok=await mail("Confirme seu pedido de diagnóstico • EYAGENCIA","Seu código é "+code+". Ele vale por 10 minutos. Digite-o apenas em www.eyagencia.com.br/diagnostico-gratuito. Se você não fez o pedido, ignore esta mensagem e não compartilhe o código.");
   return ok?json({sent:true}):fail("Envio não confirmado. Tente novamente em um minuto.",503);
  }
  const invalid=()=>fail("Código incorreto, expirado ou já utilizado. Confira os dados ou peça outro código.");
  if(b.action!=="report"||!prev||prev.used||prev.expires<now||prev.attempts>=5||!/^\d{6}$/.test(String(b.code)))return invalid();
  const valid=timingSafeEqual(Buffer.from(prev.proof),Buffer.from(hash(JSON.stringify(l)+prev.expires+b.code)));
  await writeSnapshot([{...prev,used:valid,attempts:prev.attempts+1}],cfg,path,state!.version);
  if(!valid)return invalid();
  let body="",scores=null;
  try{
   const audit=await auditCandidate({site:l.site,name:l.company,brand:"EYAGENCIA",source:l.site,email:l.email,discovery:l.site},key);
   body=report(audit);scores=audit.scores;
  }catch{body="Não foi possível medir este domínio agora. Confira o endereço e tente novamente mais tarde."}
  const crm="ey-crm/records-v1.json",id=randomUUID();
  let saved=false,sent=false;
  const row=leadRow(l,id,new Date(),body,scores?"Entrega por e-mail pendente.":"Medição indisponível. Sem envio de relatório.");
  const task:Row={...blank("task"),id:randomUUID(),clientId:id,company:"EYAGENCIA",title:"Responder ao pedido de diagnóstico • "+l.company,date:row.followUpDate||"",owner:"EYAGENCIA",notes:"Contato por e-mail solicitado. Confira o histórico e eventuais pedidos de descadastro antes de responder. "+l.site,createdBy:row.createdBy,createdAt:row.createdAt,updatedAt:row.updatedAt,updatedBy:row.updatedBy};
  async function persist(update:boolean){
   for(let i=0;i<3;i++){
    const db=await readSnapshot<Row>(crm,cfg);if(!db||(!update&&db.rows.length>9998))return false;
    if(update&&!db.rows.some(x=>x.id===id))return false;
    if(!update&&db.rows.some(x=>x.createdBy==="form:diagnostico"&&x.email===l.email&&x.url===l.site&&x.date===row.date&&x.notes.includes("Relatório aceito pelo servidor.")&&(!l.contact||x.followUpDate)))return true;
    const rows=update?db.rows.map(x=>x.id===id?{...x,notes:x.notes.replace("Entrega por e-mail pendente.",sent?"Relatório aceito pelo servidor.":"Envio não confirmado. Não reenviar automaticamente.")}:x):[...db.rows,row,...(l.contact?[task]:[])];
    try{await writeSnapshot(rows,cfg,crm,db.version);return true}catch(e){if(!(e instanceof CrmError&&e.status===409))throw e}
   }return false;
  }
  saved=await persist(false).catch(()=>false);
  if(scores){
   sent=await mail("Seu diagnóstico mobile • EYAGENCIA",body+"\n\nEquipe EYAGENCIA\n"+origin).catch(()=>false);
   if(saved)await persist(true).catch(()=>false);
  }
  return json({body,scores,saved,sent});
 }catch(e){return e instanceof CrmError&&e.status===409?fail("Pedido simultâneo. Aguarde um instante e tente novamente.",409):fail("Não foi possível concluir o pedido. Tente novamente em um minuto.",503)}
}
