import {ImapFlow} from "imapflow";
import nodemailer from "nodemailer";
import {umblerConfig,safeMailFailure} from "./umbler-config";
import {checkHistory,checkFreshHistory,type HistoryResult} from "./prospect-imap-history";
import {archiveAcceptedCopy,deliverWithSentCopy,type SentCopy} from "./prospect-sent-copy";
import {outreachRecipient} from "./prospect-outreach-policy";
import {hostOf} from "./prospect-agent-model";
import type {Brand} from "./prospecting";
import type {Row} from "./crm-model";
import {hasEmailConsent} from "./prospect-consent";
export type OutreachMessage={email:string;site:string;brand:Brand;subject:string;body:string;id:string};
export async function sendFirstContact(m:OutreachMessage,row:Row){
 if(!hasEmailConsent(row)||row.company!==m.brand||row.email?.toLowerCase()!==m.email.toLowerCase()||row.url!==m.site)return {state:"blocked",reason:"recipient_consent_required"} as const;
 if(!outreachRecipient(m.email,m.site)||/[\r\n]/.test(m.subject)||!m.body.includes("Se preferirem não receber novos contatos comerciais"))return {state:"blocked",reason:"recipient_or_message_invalid"} as const;
 let c:ReturnType<typeof umblerConfig>;
 try{c=umblerConfig("contato",{UMBLER_CONTATO_PASSWORD:process.env.UMBLER_CONTATO_PASSWORD})}catch{return {state:"blocked",reason:"smtp_credential_unavailable"} as const;}
 // Prior correspondence is a conservative stop condition; CRM also checks
 // prior contacts and opposition across both brands. No auto-followups.
 let sentFolder="";
 const openImap=()=>new ImapFlow({host:c.imapHost,port:c.imapPort,secure:true,auth:{user:c.user,pass:c.pass},logger:false,connectionTimeout:7000,greetingTimeout:7000,socketTimeout:8000,tls:{rejectUnauthorized:true,minVersion:"TLSv1.2"},disableAutoIdle:true});
 const imap=openImap();
 imap.on("error",()=>{});
 const timer=setTimeout(()=>imap.close(),43000);
 let history:HistoryResult;
 try{
  await imap.connect();
  history=await checkHistory(imap,hostOf(m.site),safeMailFailure,path=>{sentFolder=path});
 }catch(error){return {state:"blocked",reason:"imap connect: "+safeMailFailure(error)} as const;}
 finally{clearTimeout(timer);imap.close();}
 if(history.state==="unavailable"&&["inbox_search","sent_search","inbox_open","sent_open"].includes(history.stage)){
  const started=Date.now();const initialStage=history.stage;
  history=await checkFreshHistory(async fn=>{
   const remaining=55000-(Date.now()-started);if(remaining<=0)throw Error("fallback_timeout");
   const fresh=openImap();fresh.on("error",()=>{});
   const timeout=setTimeout(()=>fresh.close(),Math.min(remaining,18000));
   try{await fresh.connect();return await fn(fresh);}finally{clearTimeout(timeout);fresh.close();}
  },hostOf(m.site),safeMailFailure,path=>{sentFolder=path});
  console.info("[prospect-imap]",{initialStage,fallbackState:history.state,stage:history.state==="clear"?"complete":history.stage});
 }
 if(history.state==="prior")return {state:"blocked",reason:"prior_correspondence"} as const;
 if(history.state==="unavailable")return {state:"blocked",reason:"imap "+history.stage+": "+history.reason} as const;
 const date=new Date();
 const messageId="<prospect-"+m.id+"@eyagencia.com.br>";
 let raw:Buffer;
 const composer=nodemailer.createTransport({streamTransport:true,buffer:true,newline:"windows"});
 try{
  const rendered=await composer.sendMail({from:{name:m.brand==="VELO"?"Velo Delivery | EYAGENCIA":"EYAGENCIA",address:c.user},replyTo:c.user,to:m.email,subject:m.subject,text:m.body,messageId,date,disableFileAccess:true,disableUrlAccess:true});
  if(!Buffer.isBuffer(rendered.message))return {state:"blocked",reason:"mail_render_unavailable"} as const;
  raw=rendered.message;
 }catch{return {state:"blocked",reason:"mail_render_unavailable"} as const}
 finally{composer.close();}
 const transport=nodemailer.createTransport({host:c.smtpHost,port:c.smtpPort,secure:false,requireTLS:true,auth:{user:c.user,pass:c.pass},tls:{rejectUnauthorized:true,minVersion:"TLSv1.2"},connectionTimeout:7000,greetingTimeout:7000,socketTimeout:15000,logger:false,debug:false});
 try{
  return await deliverWithSentCopy({recipient:m.email,messageId,raw,date},{
   send:(sameRaw,id)=>transport.sendMail({envelope:{from:c.user,to:[m.email]},raw:sameRaw,messageId:id,disableFileAccess:true,disableUrlAccess:true}),
   classify:safeMailFailure,
   archive:async(sameRaw,id,when):Promise<SentCopy>=>{
    if(!sentFolder)return {state:"not_confirmed",reason:"folder_unavailable"};
    const copy=openImap();
    copy.on("error",()=>{});
    const timeout=setTimeout(()=>copy.close(),18000);
    try{
     await copy.connect();
     return await archiveAcceptedCopy(copy,{folder:sentFolder,raw:sameRaw,messageId:id,date:when});
    }catch{return {state:"not_confirmed",reason:"archive_unavailable"}}
    finally{clearTimeout(timeout);copy.close();}
   },
  });
 }finally{transport.close();}
}
