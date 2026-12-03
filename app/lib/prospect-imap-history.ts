export type HistoryStage="inbox_open"|"inbox_search"|"sent_list"|"sent_open"|"sent_search";
type SearchQuery={from:string}|{to:string};
export type HistoryClient={
 mailboxOpen(path:string,options:{readOnly:true}):Promise<unknown>;
 search(query:SearchQuery,options:{uid:true}):Promise<number[]|false>;
 list():Promise<Array<{specialUse?:string;path:string}>>;
};
export type HistoryResult=
 |{state:"clear"}
 |{state:"prior";stage:"inbox_search"|"sent_search"}
 |{state:"unavailable";stage:HistoryStage;reason:string};
export async function checkHistory(client:HistoryClient,domain:string,classify:(error:unknown)=>string):Promise<HistoryResult>{
 let stage:HistoryStage="inbox_open";
 try{
  await client.mailboxOpen("INBOX",{readOnly:true});
  stage="inbox_search";
  const prior=await client.search({from:domain},{uid:true});
  if(prior===false)return {state:"unavailable",stage,reason:"mail_history_unavailable"};
  if(prior.length)return {state:"prior",stage};
  stage="sent_list";
  const folders=await client.list();
  const sent=folders.find(x=>x.specialUse==="\\Sent");
  if(!sent)return {state:"unavailable",stage,reason:"sent_folder_unavailable"};
  stage="sent_open";
  await client.mailboxOpen(sent.path,{readOnly:true});
  stage="sent_search";
  const outgoing=await client.search({to:domain},{uid:true});
  if(outgoing===false)return {state:"unavailable",stage,reason:"mail_history_unavailable"};
  if(outgoing.length)return {state:"prior",stage};
  return {state:"clear"};
 }catch(error){return {state:"unavailable",stage,reason:classify(error)};}
}
