import {ImapFlow} from "imapflow";
import nodemailer from "nodemailer";
import {umblerConfig,safeMailFailure} from "./umbler-config";
import {outreachRecipient} from "./prospect-outreach-policy";
import {hostOf} from "./prospect-agent-model";
import type {Brand} from "./prospecting";
export type OutreachMessage={email:string;site:string;brand:Brand;subject:string;body:string;id:string};
export async function sendFirstContact(m:OutreachMessage){
 if(!outreachRecipient(m.email,m.site)||/[\r\n]/.test(m.subject)||!m.body.includes("Se preferirem não receber novos contatos comerciais"))return {state:"blocked",reason:"recipient_or_message_invalid"} as const;
 let c:ReturnType<typeof umblerConfig>;
 try{c=umblerConfig("contato",process.env)}catch{return {state:"blocked",reason:"smtp_credential_unavailable"} as const;}
 // Prior correspondence is a conservative stop condition; CRM also checks
 // prior contacts and opposition across both brands. No auto-followups.
 const imap=new ImapFlow({host:c.imapHost,port:c.imapPort,secure:true,auth:{user:c.user,pass:c.pass},logger:false,connectionTimeout:7000,greetingTimeout:7000,socketTimeout:8000,tls:{rejectUnauthorized:true,minVersion:"TLSv1.2"},disableAutoIdle:true});
 imap.on("error",()=>{});
 const timer=setTimeout(()=>imap.close(),22000);
 try{
  await imap.connect();
  await imap.mailboxOpen("INBOX",{readOnly:true});
  const prior=await imap.search({from:hostOf(m.site)},{uid:true});
  if(prior===false)return {state:"blocked",reason:"mail_history_unavailable"} as const;
  if(prior.length)return {state:"blocked",reason:"prior_correspondence"} as const;
  const folders=await imap.list();
  const sent=folders.find(x=>x.specialUse==="\\Sent");
  if(!sent)return {state:"blocked",reason:"sent_folder_unavailable"} as const;
  await imap.mailboxOpen(sent.path,{readOnly:true});
  const outgoing=await imap.search({to:hostOf(m.site)},{uid:true});
  if(outgoing===false)return {state:"blocked",reason:"mail_history_unavailable"} as const;
  if(outgoing.length)return {state:"blocked",reason:"prior_correspondence"} as const;
 }catch(error){return {state:"blocked",reason:"imap: "+safeMailFailure(error)} as const;}
 finally{clearTimeout(timer);imap.close();}
 const transport=nodemailer.createTransport({host:c.smtpHost,port:c.smtpPort,secure:false,requireTLS:true,auth:{user:c.user,pass:c.pass},tls:{rejectUnauthorized:true,minVersion:"TLSv1.2"},connectionTimeout:7000,greetingTimeout:7000,socketTimeout:15000,logger:false,debug:false});
 try{
  const info=await transport.sendMail({from:{name:m.brand==="VELO"?"Velo Delivery | EYAGENCIA":"EYAGENCIA",address:c.user},replyTo:c.user,to:m.email,subject:m.subject,text:m.body,messageId:"<prospect-"+m.id+"@eyagencia.com.br>",disableFileAccess:true,disableUrlAccess:true});
  const accepted=(info.accepted||[]).some((v:unknown)=>String(v).toLowerCase()===m.email.toLowerCase());
  return accepted?{state:"accepted",messageId:String(info.messageId||"")} as const:{state:"uncertain",reason:"smtp_acceptance_not_confirmed"} as const;
 }catch(error){return {state:"uncertain",reason:"smtp: "+safeMailFailure(error)} as const;}
 finally{transport.close();}
}
