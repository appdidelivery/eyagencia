export type HistoryStage="inbox_open"|"inbox_search"|"sent_list"|"sent_open"|"sent_search";
type SearchQuery={from:string}|{to:string};
type Address={address?:string};
type Envelope={from?:Address[];sender?:Address[];replyTo?:Address[];to?:Address[];cc?:Address[];bcc?:Address[]};
type Snapshot={messages?:number;uidNext?:number;uidValidity?:bigint};
export type HistoryClient={
 mailboxOpen(path:string,options:{readOnly:true}):Promise<unknown>;
 mailboxClose?():Promise<boolean>;
 search(query:SearchQuery,options:{uid:boolean}):Promise<number[]|false|undefined>;
 list():Promise<Array<{specialUse?:string;path:string;name?:string;flags?:Set<string>}>>;
 status?(path:string,query:{messages:true;uidNext:true;uidValidity:true}):Promise<Snapshot|false>;
 fetch?(range:string,query:{uid:true;envelope:true},opts:{uid:true}):AsyncIterable<{uid:number;envelope?:Envelope}>;
};
export type HistoryResult=
 |{state:"clear"}
 |{state:"prior";stage:"inbox_search"|"sent_search"}
 |{state:"unavailable";stage:HistoryStage;reason:string};
const MAX_ENVELOPES=12000;
const fields={messages:true,uidNext:true,uidValidity:true} as const;
function snapshotOk(s:Snapshot|false):s is Required<Snapshot>{
 return s!==false&&Number.isSafeInteger(s.messages)&&s.messages!>=0&&Number.isSafeInteger(s.uidNext)&&s.uidNext!>=1&&typeof s.uidValidity==="bigint"&&s.uidValidity>0n;
}
function matches(address:Address,domain:string){
 const value=address.address?.trim().toLowerCase();
 const host=value?.slice(value.lastIndexOf("@")+1).replace(/\.$/,"");
 return Boolean(host&&(host===domain||host.endsWith("."+domain)));
}
// STATUS on an already-selected mailbox is not supported reliably by every
// server. When needed, close the read-only selection and issue a fresh
// EXAMINE. Never trust a cached selection or an incomplete snapshot.
async function folderSnapshot(client:HistoryClient,path:string):Promise<Snapshot|false>{
 if(client.status){
  try{const value=await client.status(path,fields);if(snapshotOk(value))return value;}catch{/* try a fresh EXAMINE */}
 }
 if(!client.mailboxClose)return false;
 if(!await client.mailboxClose())return false;
 const selected=await client.mailboxOpen(path,{readOnly:true}) as {exists?:number;uidNext?:number;uidValidity?:bigint}|undefined;
 const value={messages:selected?.exists,uidNext:selected?.uidNext,uidValidity:selected?.uidValidity};
 return snapshotOk(value)?value:false;
}
async function lookup(client:HistoryClient,path:string,query:SearchQuery,domain:string,classify:(e:unknown)=>string):Promise<boolean|string>{
 let firstIssue="mail_history_unavailable";
 try{const result=await client.search(query,{uid:true});if(Array.isArray(result))return result.length>0;}catch(e){firstIssue=classify(e);}
 // Only existence matters. Some providers reject UID SEARCH but accept SEARCH.
 try{const result=await client.search(query,{uid:false});if(Array.isArray(result))return result.length>0;}catch{/* preserve first classified failure */}
 if((!client.status&&!client.mailboxClose)||!client.fetch)return firstIssue;
 // Last resort: scan only envelope metadata, never message bodies. A partial
 // or changing snapshot must never be treated as absence of correspondence.
 const before=await folderSnapshot(client,path);
 if(!snapshotOk(before)||before.messages>MAX_ENVELOPES)return "histórico fora do limite de verificação";
 let count=0,lastUid=0;
 if(before.messages&&before.uidNext<=1)return "estado da pasta inconsistente";
 if(before.messages)for await(const item of client.fetch("1:"+String(before.uidNext-1),{uid:true,envelope:true},{uid:true})){
  if(!item.envelope||!Number.isSafeInteger(item.uid)||item.uid<=lastUid||item.uid>=before.uidNext||++count>before.messages)return "checagem de cabeçalhos incompleta";
  lastUid=item.uid;
  const env=item.envelope;
  const parties="from" in query?[...(env.from??[]),...(env.sender??[]),...(env.replyTo??[])]:[...(env.to??[]),...(env.cc??[]),...(env.bcc??[])];
  if(parties.some(a=>matches(a,domain)))return true;
 }
 const after=await folderSnapshot(client,path);
 if(!snapshotOk(after)||count!==before.messages||after.messages!==before.messages||after.uidNext!==before.uidNext||after.uidValidity!==before.uidValidity)return "a pasta mudou ou a leitura ficou incompleta";
 return false;
}
export async function checkHistory(client:HistoryClient,domain:string,classify:(error:unknown)=>string,onSentClear?:(path:string)=>void):Promise<HistoryResult>{
 let stage:HistoryStage="inbox_open";
 try{
  await client.mailboxOpen("INBOX",{readOnly:true});
  stage="inbox_search";
  const prior=await lookup(client,"INBOX",{from:domain},domain,classify);
  if(typeof prior==="string")return {state:"unavailable",stage,reason:prior};
  if(prior)return {state:"prior",stage};
  stage="sent_list";
  const folders=(await client.list()).filter(x=>!x.flags?.has("\\Noselect"));
  const marked=folders.filter(x=>x.specialUse==="\\Sent");
  const candidate=marked.length?marked:folders.filter(x=>/^(sent|sent mail|sent items|enviados|itens enviados|mensagens enviadas)$/i.test(x.name??x.path));
  if(candidate.length!==1)return {state:"unavailable",stage,reason:"sent_folder_unavailable"};
  const sent=candidate[0].path;
  stage="sent_open";
  await client.mailboxOpen(sent,{readOnly:true});
  stage="sent_search";
  const outgoing=await lookup(client,sent,{to:domain},domain,classify);
  if(typeof outgoing==="string")return {state:"unavailable",stage,reason:outgoing};
  if(outgoing)return {state:"prior",stage};
  onSentClear?.(sent);
  return {state:"clear"};
 }catch(error){return {state:"unavailable",stage,reason:classify(error)};}
}

// A provider may reject SEARCH, STATUS or UID FETCH on the original session.
// Use separate read-only EXAMINE sessions and sequence FETCH with UID evidence.
// No partial folder scan or changed snapshot may authorize an outreach.
type FreshClient={
 mailboxOpen(path:string,options:{readOnly:true}):Promise<unknown>;
 list():Promise<Array<{specialUse?:string;path:string;name?:string;flags?:Set<string>}>>;
 fetch(range:string,query:{uid:true;envelope:true},options:{uid:false}):AsyncIterable<{uid:number;seq:number;envelope?:Envelope}>;
};
type WithFreshClient=<T>(fn:(client:FreshClient)=>Promise<T>)=>Promise<T>;
function selectedSnapshot(s:unknown):Required<Snapshot>{
 const v=s as {exists?:number;uidNext?:number;uidValidity?:bigint}|undefined;
 const x={messages:v?.exists,uidNext:v?.uidNext,uidValidity:v?.uidValidity};
 if(!snapshotOk(x)||x.messages>MAX_ENVELOPES||x.messages&&x.uidNext<=1)throw Error("folder_snapshot_invalid");
 return x;
}
export async function checkFreshHistory(withClient:WithFreshClient,domain:string,classify:(error:unknown)=>string,onSentClear?:(path:string)=>void):Promise<HistoryResult>{
 let stage:HistoryStage="inbox_open";
 try{
  const check=async(path:string,inbound:boolean)=>{
   const read=await withClient(async client=>{
    const before=selectedSnapshot(await client.mailboxOpen(path,{readOnly:true}));
    stage=inbound?"inbox_search":"sent_search";
    let count=0,lastUid=0;
    if(before.messages)for await(const item of client.fetch("1:"+before.messages,{uid:true,envelope:true},{uid:false})){
     if(!item.envelope||item.seq!==count+1||!Number.isSafeInteger(item.uid)||item.uid<=lastUid||item.uid>=before.uidNext||++count>before.messages)throw Error("incomplete_envelope_scan");
     lastUid=item.uid;const e=item.envelope;
     const parties=inbound?[...(e.from??[]),...(e.sender??[]),...(e.replyTo??[])]:[...(e.to??[]),...(e.cc??[]),...(e.bcc??[])];
     if(parties.some(a=>matches(a,domain)))return {before,prior:true,count};
    }
    if(count!==before.messages)throw Error("incomplete_envelope_scan");
    return {before,prior:false,count};
   });
   if(read.prior)return true;
   const after=await withClient(async client=>selectedSnapshot(await client.mailboxOpen(path,{readOnly:true})));
   if(after.messages!==read.before.messages||after.uidNext!==read.before.uidNext||after.uidValidity!==read.before.uidValidity)throw Error("folder_changed");
   return false;
  };
  if(await check("INBOX",true))return {state:"prior",stage:"inbox_search"};
  stage="sent_list";
  const folders=(await withClient(client=>client.list())).filter(x=>!x.flags?.has("\\Noselect"));
  const marked=folders.filter(x=>x.specialUse==="\\Sent");
  const candidate=marked.length?marked:folders.filter(x=>/^(sent|sent mail|sent items|enviados|itens enviados|mensagens enviadas)$/i.test(x.name??x.path));
  if(candidate.length!==1)return {state:"unavailable",stage,reason:"sent_folder_unavailable"};
  stage="sent_open";const sent=candidate[0].path;
  if(await check(sent,false))return {state:"prior",stage:"sent_search"};
  onSentClear?.(sent);return {state:"clear"};
 }catch(error){const code=error instanceof Error&&["folder_snapshot_invalid","incomplete_envelope_scan","folder_changed"].includes(error.message)?error.message:classify(error);return {state:"unavailable",stage,reason:code};}
}
