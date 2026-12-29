import {randomUUID} from "node:crypto";
import nodemailer from "nodemailer";
import {readSnapshot,writeSnapshot,CrmError} from "../../../lib/crm-blob";
import {blank,type Row} from "../../../lib/crm-model";
import {umblerConfig} from "../../../lib/umbler-config";
import {parseProjetoLead,projetoLeadRow,projetoMailText,type ProjetoLead} from "../../../lib/diego-projeto";
export const runtime="nodejs";
export const maxDuration=60;
const json=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail=(error:string,status=400)=>json({error},status);

// O envio real (gravar no CRM + avisar por e-mail) só roda em produção.
// Em preview/dev a rota valida tudo e responde em modo de teste, sem gravar
// lead de mentira no CRM e sem enviar e-mail. Para forçar o modo real fora de
// produção, defina DIEGO_PROJETO_LIVE=1 no ambiente.
const liveMode=()=>process.env.VERCEL_ENV==="production"||process.env.DIEGO_PROJETO_LIVE==="1";

export async function POST(req:Request){
 const origin=req.headers.get("origin");
 if(origin&&origin!==new URL(req.url).origin)return fail("Acesse pelo site da EYAGENCIA.",403);
 if(!req.headers.get("content-type")?.startsWith("application/json"))return fail("Revise os campos.");
 const len=Number(req.headers.get("content-length"));
 if(!len||len>6000)return fail("Revise os campos.");
 const body=await req.json().catch(()=>null);
 if(!body||typeof body!=="object")return fail("Revise os campos.");
 let lead:ProjetoLead;
 try{lead=parseProjetoLead(body as Record<string,unknown>)}catch{return fail("Revise seus dados e tente novamente.")}
 if(!liveMode())return json({ok:true,mode:"test"});
 const token=process.env.BLOB_READ_WRITE_TOKEN||"";
 const cfg={token,storeId:token.split("_")[3]};
 if(!cfg.storeId)return fail("Recebimento temporariamente indisponível.",503);
 const crm="ey-crm/records-v1.json";
 const now=new Date();
 const id=randomUUID();
 const row=projetoLeadRow(lead,id,now);
 const task:Row={...blank("task"),id:randomUUID(),clientId:id,company:"EYAGENCIA",title:"Analisar projeto da bio · "+lead.name,date:row.followUpDate||"",owner:"EYAGENCIA",notes:"Lead do formulário 'Conte meu projeto' da bio /diego. Objetivo: "+lead.goal+". Gargalo relatado: "+lead.challenge,createdBy:"form:diego-projeto",updatedBy:"form:diego-projeto",createdAt:row.createdAt,updatedAt:row.updatedAt};
 let saved=false;
 try{
  for(let i=0;i<3&&!saved;i++){
   const db=await readSnapshot<Row>(crm,cfg);
   if(!db||db.rows.length>9998)break;
   if(db.rows.some(x=>x.id===id)){saved=true;break}
   try{await writeSnapshot([...db.rows,row,task],cfg,crm,db.version);saved=true}
   catch(e){if(!(e instanceof CrmError&&e.status===409))throw e}
  }
 }catch{saved=false}
 if(!saved)return fail("Não foi possível registrar seu projeto agora. Tente novamente em um minuto.",503);
 let notified=false;
 try{
  const config=umblerConfig("contato",process.env);
  const smtp=nodemailer.createTransport({host:config.smtpHost,port:config.smtpPort,secure:false,requireTLS:true,auth:{user:config.user,pass:config.pass},tls:{rejectUnauthorized:true,minVersion:"TLSv1.2"},connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000});
  try{
   const r=await smtp.sendMail({from:{name:"EYAGENCIA · Bio Diego",address:config.user},to:"contato@eyagencia.com.br",replyTo:lead.email,subject:"Novo projeto contado na bio · "+lead.name,text:projetoMailText(lead),disableFileAccess:true,disableUrlAccess:true});
   notified=r.accepted.length===1;
  }finally{smtp.close()}
 }catch{notified=false}
 return json({ok:true,mode:"live",saved,notified});
}
