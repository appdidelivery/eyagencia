type Snapshot={messages?:number;uidNext?:number;uidValidity?:bigint};
type AppendReceipt={destination:string;uid?:number} | false;
export type SentCopyClient={
 mailboxOpen(path:string,options:{readOnly:true}):Promise<unknown>;
 search(query:{header:Record<string,string>},options:{uid:boolean}):Promise<number[]|false|undefined>;
 status?(path:string,query:{messages:true;uidNext:true;uidValidity:true}):Promise<Snapshot|false>;
 fetch?(range:string,query:{envelope:true},opts:{uid:false}):AsyncIterable<{envelope?:{messageId?:string}}>;
 append(path:string,message:Buffer,flags:string[],idate:Date):Promise<AppendReceipt>;
};
export type SentCopy=
 |{state:"saved"|"already_present";folder:string}
 |{state:"not_confirmed";reason:"folder_unavailable"|"duplicate_check_unavailable"|"append_not_confirmed"|"archive_unavailable"};
export type MailOutcome=
 |{state:"accepted";messageId:string;sentCopy:SentCopy}
 |{state:"uncertain";reason:string};
const parts={messages:true,uidNext:true,uidValidity:true} as const;
const validStatus=(x:Snapshot|false):x is Required<Snapshot>=>x!==false&&typeof x.messages==="number"&&Number.isSafeInteger(x.messages)&&x.messages>=0&&typeof x.uidNext==="number"&&Number.isSafeInteger(x.uidNext)&&x.uidNext>0&&typeof x.uidValidity==="bigint"&&x.uidValidity>0n;
const idKey=(x:string)=>x.trim().replace(/^<|>$/g,"");
async function alreadyFiled(client:SentCopyClient,folder:string,messageId:string):Promise<boolean|null>{
 for(const uid of [true,false]){
  try{const r=await client.search({header:{"message-id":messageId}},{uid});if(Array.isArray(r))return r.length>0}catch{}
 }
 // Umbler can reject HEADER search. Check recent envelopes only: a provider
 // copy of this just-accepted email would be one of the last additions.
 if(!client.status||!client.fetch)return null;
 const before=await client.status(folder,parts);
 if(!validStatus(before))return null;
 const total=before.messages,start=Math.max(1,total-79);
 let seen=0;
 if(total)for await(const data of client.fetch(start+":"+total,{envelope:true},{uid:false})){
  if(!data.envelope||++seen>total-start+1)return null;
  if(data.envelope.messageId&&idKey(data.envelope.messageId)===idKey(messageId))return true;
 }
 const after=await client.status(folder,parts);
 if(!validStatus(after)||seen!==Math.min(80,total)||after.messages!==total||after.uidNext!==before.uidNext||after.uidValidity!==before.uidValidity)return null;
 return false;
}
export async function archiveAcceptedCopy(client:SentCopyClient,input:{folder:string;raw:Buffer;messageId:string;date:Date}):Promise<SentCopy>{
 const {folder,raw,messageId,date}=input;
 if(!folder)return {state:"not_confirmed",reason:"folder_unavailable"};
 try{
  await client.mailboxOpen(folder,{readOnly:true});
  const exists=await alreadyFiled(client,folder,messageId);
  if(exists===true)return {state:"already_present",folder};
  if(exists===null)return {state:"not_confirmed",reason:"duplicate_check_unavailable"};
  // No APPEND retry: a dropped connection can occur after Umbler stored it.
  try{
   const result=await client.append(folder,raw,["\\Seen"],date);
   return result&&result.destination===folder?{state:"saved",folder}:{state:"not_confirmed",reason:"append_not_confirmed"};
  }catch{return {state:"not_confirmed",reason:"append_not_confirmed"}}
 }catch{return {state:"not_confirmed",reason:"archive_unavailable"}}
}
export async function deliverWithSentCopy(input:{recipient:string;messageId:string;raw:Buffer;date:Date},deps:{
 send(raw:Buffer,messageId:string):Promise<{accepted?:unknown[];messageId?:string}>;
 archive(raw:Buffer,messageId:string,date:Date):Promise<SentCopy>;
 classify(error:unknown):string;
}):Promise<MailOutcome>{
 let info;
 try{info=await deps.send(input.raw,input.messageId)}
 catch(error){return {state:"uncertain",reason:"smtp: "+deps.classify(error)}}
 if(!Array.isArray(info.accepted)||!info.accepted.some(x=>typeof x==="string"&&x.toLowerCase()===input.recipient.toLowerCase()))return {state:"uncertain",reason:"smtp_acceptance_not_confirmed"};
 let sentCopy:SentCopy;
 try{sentCopy=await deps.archive(input.raw,input.messageId,input.date)}
 catch{sentCopy={state:"not_confirmed",reason:"archive_unavailable"}}
 return {state:"accepted",messageId:input.messageId,sentCopy};
}
