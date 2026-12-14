import type {Row} from "./crm-model.ts";
import {hostOf} from "./prospect-agent-model.ts";
import {outreachRecipient,outreachKey} from "./prospect-outreach-policy.ts";
import type {OutreachMessage} from "./prospect-outreach-mail.ts";
// Only explicit CRM approvals of previously audited agent drafts, never manual
// imports or rows marked "em revisão". Preserve the reviewed body verbatim.
export function approvedMessage(row:Row,recoverPreSmtp=false):OutreachMessage|null{
 if(row.kind!=="prospect"||(row.company!=="EYAGENCIA"&&row.company!=="VELO")||(row.status!=="aprovado"&&!(recoverPreSmtp&&row.status==="em revisão"))||row.createdBy!=="agent:prospect"||!row.email||!row.url||!row.source||!outreachRecipient(row.email,row.url)||hostOf(row.source)!==hostOf(row.url))return null;
 const marker="\n\nASSUNTO: ", end="\n\nFOLLOW-UP (rascunho; não programado): ";
 const start=(row.notes||"").indexOf(marker), stop=(row.notes||"").indexOf(end,start+marker.length);
 if(start<0||stop<0)return null;
 const draft=row.notes.slice(start+marker.length,stop),split=draft.indexOf("\n\n");
 if(split<1)return null;
 const subject=draft.slice(0,split),body=draft.slice(split+2);
 if(/[\r\n]/.test(subject)||subject.length>250||body.length>3500||!body.includes("Se preferirem não receber novos contatos comerciais"))return null;
 return {id:outreachKey(row.url),email:row.email,site:row.url,brand:row.company,subject,body};
}

export function canRecoverPreSmtp(value:unknown,rowId:string,brand:string,date:string){
 if(!value||typeof value!=="object")return false;
 const v=value as {state?:unknown;reason?:unknown;rowId?:unknown;brand?:unknown;date?:unknown;recoveryAttempts?:unknown};
 return v.state==="blocked"&&v.rowId===rowId&&v.brand===brand&&typeof v.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v.date)&&v.date<date&&
 (v.recoveryAttempts===undefined||v.recoveryAttempts===0)&&typeof v.reason==="string"&&/^imap (?:connect|inbox_open|inbox_search|sent_list|sent_open|sent_search): /.test(v.reason);
}
