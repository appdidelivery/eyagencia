import type {Row} from "./crm-model.ts";
import {hostOf} from "./prospect-agent-model.ts";
import {outreachRecipient,outreachKey} from "./prospect-outreach-policy.ts";
import type {OutreachMessage} from "./prospect-outreach-mail.ts";
// Only explicit CRM approvals of previously audited agent drafts, never manual
// imports or rows marked "em revisão". Preserve the reviewed body verbatim.
export function approvedMessage(row:Row):OutreachMessage|null{
 if(row.kind!=="prospect"||row.company!=="EYAGENCIA"||row.status!=="aprovado"||row.createdBy!=="agent:prospect"||!row.email||!row.url||!row.source||!outreachRecipient(row.email,row.url)||hostOf(row.source)!==hostOf(row.url))return null;
 const marker="\n\nASSUNTO: ", end="\n\nFOLLOW-UP (rascunho; não programado): ";
 const start=(row.notes||"").indexOf(marker), stop=(row.notes||"").indexOf(end,start+marker.length);
 if(start<0||stop<0)return null;
 const draft=row.notes.slice(start+marker.length,stop),split=draft.indexOf("\n\n");
 if(split<1)return null;
 const subject=draft.slice(0,split),body=draft.slice(split+2);
 if(/[\r\n]/.test(subject)||subject.length>250||body.length>3500||!body.includes("Se preferirem não receber novos contatos comerciais"))return null;
 return {id:outreachKey(row.url),email:row.email,site:row.url,brand:"EYAGENCIA",subject,body};
}
