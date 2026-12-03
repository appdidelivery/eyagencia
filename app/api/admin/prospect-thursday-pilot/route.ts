import {NextResponse} from "next/server";
import {getCrmUser,validCrmOrigin} from "@/app/lib/crm-google-session";
import {CrmError,readSnapshot,writeSnapshot} from "@/app/lib/crm-blob";
import type {Row} from "@/app/lib/crm-model";
import {sameBusiness} from "@/app/lib/prospect-agent-model";
import {outreachKey,outreachRecipient} from "@/app/lib/prospect-outreach-policy";
import {sendFirstContact,type OutreachMessage} from "@/app/lib/prospect-outreach-mail";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=90;
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"}});
const path="ey-crm/records-v1.json";
const site="https://luadepapel.com.br/";
const email="contato@luadepapel.com.br";
const name="Lua de Papel";
const m:OutreachMessage={id:outreachKey(site),brand:"EYAGENCIA",site,email,subject:"Lua de Papel — uma sugestão para sua presença digital",body:"Olá, equipe da Lua de Papel! Tudo bem?\n\nFaço parte da equipe EYAGENCIA. Em uma análise pontual da presença digital de vocês, identifiquei o seguinte ponto:\n\nCarregamento do conteúdo principal: LCP de 12,1 s no teste de laboratório mobile; referência de boa experiência: até 2,5 s.\nFonte: https://luadepapel.com.br/ (2026-12-02).\n\nUma sugestão inicial: Revisar o tamanho e a prioridade das imagens principais e os recursos que atrasam a renderização; repetir o teste após a correção. Isso pode ajudar a melhorar a presença digital e tornar o caminho até o contato mais simples. Posso enviar a análise gratuita completa, sem compromisso?\n\nSe preferirem não receber novos contatos comerciais, basta responder a este e-mail.\n\nAtenciosamente,\nEquipe EYAGENCIA\nhttps://eyagencia.com.br"};
const date="2026-12-03";
type Ledger={date:string;state:string;brand:string;rowId:string;reason?:string;messageId?:string;pilot?:string};
const timeAllowed=(now:number)=>now>=Date.parse("2026-12-03T03:00:00Z")&&now<Date.parse("2026-12-04T03:00:00Z");
export async function POST(request:Request){
 if(!await getCrmUser())return json({error:"Entre com sua conta Google."},401);
 if(!validCrmOrigin(request))return json({error:"Origem inválida."},403);
 if(process.env.VERCEL_ENV!=="production"||process.env.EY_PROSPECT_SEND_DISABLED!=="1"||!timeAllowed(Date.now()))return json({error:"Exceção fora do prazo ou disparos automáticos não pausados."},403);
 if(!request.headers.get("content-type")?.startsWith("application/json"))return json({error:"Formato inválido."},415);
 if(await request.text()!=='{"confirm":true}'||!outreachRecipient(email,site))return json({error:"Confirmação ou destinatário inválido."},400);
 const token=process.env.BLOB_READ_WRITE_TOKEN,storeId=token?.split("_")[3];
 if(!token||!storeId||!/^[A-Za-z0-9]+$/.test(storeId))return json({error:"Registro indisponível; nenhum envio tentado."},503);
 const cfg={token,storeId},sendPath="ey-crm/prospect-agent/outreach/"+m.id+".json";
 let rowId:string;
 try{
  const main=await readSnapshot<Row>(path,cfg);
  if(!main)return json({error:"CRM indisponível; nenhum envio tentado."},503);
  const archive=await readSnapshot<Row>("ey-crm/contract-import-v1.json",cfg);
  const historical=archive?.rows??(process.env.EY_CRM_CONTRACT_IMPORT_V1?JSON.parse(process.env.EY_CRM_CONTRACT_IMPORT_V1):[]);
  if(!Array.isArray(historical))return json({error:"Histórico do CRM indisponível."},503);
  const matches=main.rows.filter(r=>r.kind==="prospect"&&r.company==="EYAGENCIA"&&r.status==="em revisão"&&r.title===name&&r.email===email&&r.url===site&&r.createdBy==="agent:prospect");
  if(matches.length!==1)return json({error:"Oportunidade original não está elegível."},409);
  const row=matches[0];rowId=row.id;
  if(sameBusiness([...main.rows,...historical].filter((r:Row)=>r.id!==rowId),{name,site,brand:"EYAGENCIA",discovery:""},email))return json({error:"Já há registro relacionado ou oposição no CRM."},409);
  const prior=await readSnapshot<Ledger>(sendPath,cfg);
  if(prior&&(prior.rows.length!==1||prior.rows[0].date!=="2026-12-02"||prior.rows[0].state!=="blocked"||prior.rows[0].brand!=="EYAGENCIA"||prior.rows[0].rowId!==rowId||prior.rows[0].reason!=="imap: Servidor não confirmou a operação"))return json({error:"Há tentativa anterior que não pode ser repetida.",state:prior.rows[0]?.state,messageId:prior.rows[0]?.messageId},409);
  await writeSnapshot<Ledger>([{date,state:"claimed",brand:"EYAGENCIA",rowId,pilot:"thursday_once"}],cfg,sendPath,prior?.version);
 }catch(e){
  return e instanceof CrmError&&e.status===409?json({error:"Teste já reservado; não será repetido."},409):json({error:"Não foi possível validar ou reservar o envio."},503);
 }
 const outcome=await sendFirstContact(m);
 let crmUpdated=false;
 try{
  const claimed=await readSnapshot<Ledger>(sendPath,cfg);
  if(claimed?.rows[0]?.state==="claimed"&&claimed.rows[0].pilot==="thursday_once")await writeSnapshot<Ledger>([{date,brand:"EYAGENCIA",rowId,pilot:"thursday_once",...outcome}],cfg,sendPath,claimed.version);
 }catch{/* Keep original reservation; do not resend. */}
 try{
  const fresh=await readSnapshot<Row>(path,cfg);
  if(fresh?.rows.some(r=>r.id===rowId&&r.status==="em revisão")){
   const note=outcome.state==="accepted"?"SMTP aceitou o envio; Message-ID: "+outcome.messageId:"Envio não confirmado: "+outcome.reason;
   const next=fresh.rows.map(r=>r.id===rowId&&r.status==="em revisão"?{...r,status:outcome.state==="accepted"?"abordado":r.status,date:outcome.state==="accepted"?date:r.date,notes:(r.notes||"").slice(0,4500)+"\n\n"+note,nextAction:outcome.state==="accepted"?"Aguardar resposta; sem follow-up automático.":"Revisar resultado; sem reenvio automático.",updatedAt:new Date().toISOString(),updatedBy:"agent:prospect"}:r);
   await writeSnapshot(next,cfg,path,fresh.version);crmUpdated=true;
  }
 }catch{/* Provider result is independent of CRM reconciliation. */}
 console.info("[sdr-real-pilot]",{state:outcome.state,rowId,crmUpdated,...(outcome.state==="accepted"?{messageId:outcome.messageId}:{})});
 return json({outcome,crmUpdated},outcome.state==="accepted"?200:409);
}
