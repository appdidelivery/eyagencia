import {NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {readSnapshot,writeSnapshot,CrmError} from "@/app/lib/crm-blob";
import {nextProspectReturnDate,type Row} from "@/app/lib/crm-model";
import {buildApproach,type Brand} from "@/app/lib/prospecting";
import {outreachWindow,outreachRecipient,outreachKey,PILOT_PER_BRAND,canRetryDiscovery} from "@/app/lib/prospect-outreach-policy";
import {sendFirstContact,type OutreachMessage} from "@/app/lib/prospect-outreach-mail";
import {sameBusiness,prospectDraft,candidatesFromOfficialSites,hostOf,type Candidate} from "@/app/lib/prospect-agent-model";
import {QUEUE_PATH,normalizeQueue,combineQueue,candidateBatch} from "@/app/lib/prospect-queue";
import {discover,verifyCandidate,auditCandidate} from "@/app/lib/prospect-agent-network";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=300;
const path="ey-crm/records-v1.json";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"}});
function config(){
 const token=process.env.BLOB_READ_WRITE_TOKEN,storeId=token?.split("_")[3];
 if(!token||!storeId||!/^[A-Za-z0-9]+$/.test(storeId))throw Error("storage_unavailable");
 return {token,storeId};
}
type Config=ReturnType<typeof config>;
type RunResult={brand:Brand;discovered:number;verified:number;audited:number;reason:string;row:Row|null;message:OutreachMessage|null};
// Only explicit CRM approvals of previously audited agent drafts, never manual
// imports or rows marked "em revisão". Preserve the reviewed body verbatim.
function approvedMessage(row:Row):OutreachMessage|null{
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
async function snapshot(cfg:Config){
 const main=await readSnapshot<Row>(path,cfg);if(!main)throw Error("crm_not_initialized");
 const archive=await readSnapshot<Row>("ey-crm/contract-import-v1.json",cfg);
 let legacy:Row[]=[];
 if(!archive&&process.env.EY_CRM_CONTRACT_IMPORT_V1){const x=JSON.parse(process.env.EY_CRM_CONTRACT_IMPORT_V1);if(!Array.isArray(x))throw Error("archive_invalid");legacy=x;}
 return {...main,all:[...main.rows,...(archive?.rows||legacy)]};
}
export async function GET(request:Request){
 if(!process.env.CRON_SECRET||request.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return json({error:"Unauthorized"},401);
 if(process.env.VERCEL_ENV!=="production")return json({skipped:"not_production"});
 if(process.env.EY_PROSPECT_AGENT_DISABLED==="1")return json({skipped:"disabled"});
 const params=new URL(request.url).searchParams;
 const recovery=params.get("recovery")==="1";
 if(recovery&&params.get("retry")==="1")return json({error:"invalid_mode"},400);
 if(!outreachWindow(new Date(),recovery))return json({skipped:"outside_commercial_window",sent:0});
 const key=process.env.EY_PAGESPEED_API_KEY;
 const date=new Date().toISOString().slice(0,10);
 const primaryPath="ey-crm/prospect-agent/runs/"+date+".json";
 const retry=params.get("retry")==="1";
 const lockPath=retry?"ey-crm/prospect-agent/runs/"+date+"-retry.json":primaryPath;
 let sent=0;
 try{
  const cfg=config(),initial=await snapshot(cfg);
  // A single EYAGENCIA retry is allowed only after an empty, completed primary run.
  if(retry){
   const previous=await readSnapshot(primaryPath,cfg);
   if(previous?.rows.length!==1||!canRetryDiscovery(previous.rows[0],date))return json({skipped:"retry_not_safe",date});
  }
  // Each slot is claimed atomically. No retry after uncertain writes or a partial run.
  // Store no email bodies or credentials in the ledger.
  if(await readSnapshot(lockPath,cfg))return json({skipped:"already_claimed",date});
  try{await writeSnapshot([{date,state:"claimed"}],cfg,lockPath);}catch(e){if(e instanceof CrmError&&e.status===409)return json({skipped:"already_claimed",date});throw e;}
  const brands:Brand[]=retry||recovery?["EYAGENCIA"]:["EYAGENCIA","VELO"];
  const sentByBrand:Record<Brand,number>={EYAGENCIA:0,VELO:0};
  const sentCopies={saved:0,already_present:0,not_confirmed:0};
  async function dispatch(r:RunResult,expectedStatus:"aprovado"|"em revisão"){
   if(!r.row||!r.message)return;
   if(process.env.EY_PROSPECT_SEND_DISABLED==="1"){r.reason="send_disabled";return;}
   if(!outreachWindow(new Date(),recovery)||sentByBrand[r.brand]>=PILOT_PER_BRAND){r.reason="outside_window_or_cap";return;}
   const rowId=r.row.id,m=r.message;
   const fresh=await snapshot(cfg),stored=fresh.rows.find(x=>x.id===rowId);
   if(!stored||stored.status!==expectedStatus||expectedStatus==="aprovado"&&stored.notes!==r.row.notes||stored.email!==m.email||stored.url!==m.site||sameBusiness(fresh.all.filter(x=>x.id!==rowId),{name:stored.title,site:m.site,brand:r.brand,discovery:""},m.email)){r.reason="duplicate_or_blocked";return;}
   // Reserve the company across both brands BEFORE SMTP. A failed or
   // indeterminate send must never be retried automatically.
   const sendPath="ey-crm/prospect-agent/outreach/"+m.id+".json";
   if(await readSnapshot(sendPath,cfg)){r.reason="prior_attempt";return;}
   try{await writeSnapshot([{date,state:"claimed",brand:r.brand,rowId}],cfg,sendPath);}
   catch(e){if(e instanceof CrmError&&e.status===409){r.reason="prior_attempt";return;}throw e;}
   const outcome=await sendFirstContact(m);
   r.reason=outcome.state==="accepted"?"smtp_accepted":outcome.reason;
   if(outcome.state==="accepted"){
    sent++;sentByBrand[r.brand]++;sentCopies[outcome.sentCopy.state]++;
    console.info("[prospect-agent] smtp_accepted",{date,brand:r.brand,rowId,sentCopy:outcome.sentCopy.state});
   }
   const record=await readSnapshot(sendPath,cfg);
   if(record)await writeSnapshot([{date,brand:r.brand,rowId,...outcome}],cfg,sendPath,record.version);
   // Record acceptance only, not inbox delivery. If the CRM changed, keep the
   // durable reservation and never resend; reconciliation can be manual.
   const after=await snapshot(cfg),currentRow=after.rows.find(x=>x.id===rowId);
   if(currentRow&&currentRow.status===expectedStatus){
    const note=outcome.state==="accepted"?"SMTP aceitou o envio; Message-ID: "+outcome.messageId+
     (outcome.sentCopy.state==="not_confirmed"?"\nCópia em Enviados não confirmada. Não reenviar.":"\nCópia disponível em Enviados da Umbler."):"Envio não confirmado: "+outcome.reason;
    const nextRows=after.rows.map(x=>x.id===rowId?{...x,status:outcome.state==="accepted"?"abordado":x.status,date:outcome.state==="accepted"?date:x.date,notes:(x.notes||"").slice(0,4500)+"\n\n"+note,followUpDate:outcome.state==="accepted"?nextProspectReturnDate(new Date()):x.followUpDate,nextAction:outcome.state==="accepted"?"Aguardar resposta; lembrete interno de retorno, sem reenvio automático.":"Revisar motivo; sem reenvio automático.",updatedAt:new Date().toISOString(),updatedBy:"agent:prospect"}:x);
    try{await writeSnapshot(nextRows,cfg,path,after.version);}catch{console.warn("[prospect-agent] crm_reconciliation_required",{date,brand:r.brand,rowId,state:outcome.state});}
   }
  }
  // Prioritize an explicitly approved EYAGENCIA lead BEFORE any network
  // discovery or PageSpeed request. An attempted slot is never used twice.
  let approvedResult:RunResult|undefined;
  if(brands.includes("EYAGENCIA")){
   const approved=initial.rows.filter(r=>r.kind==="prospect"&&r.company==="EYAGENCIA"&&r.status==="aprovado"&&r.createdBy==="agent:prospect").slice(0,8);
   for(const row of approved){
    const message=approvedMessage(row);
    if(!message||sameBusiness(initial.all.filter(x=>x.id!==row.id),{name:row.title,site:row.url,brand:"EYAGENCIA",discovery:""},row.email))continue;
    if(await readSnapshot("ey-crm/prospect-agent/outreach/"+message.id+".json",cfg))continue;
    approvedResult={brand:"EYAGENCIA",discovered:0,verified:1,audited:0,reason:"approved_queue",row,message};
    await dispatch(approvedResult,"aprovado");
    break;
   }
  }
  const results:RunResult[]=await Promise.all(brands.map(async (brand):Promise<RunResult>=>{
   if(brand==="EYAGENCIA"&&approvedResult)return approvedResult;
   if(!key)return {brand,discovered:0,verified:0,audited:0,reason:"pagespeed_key_missing",row:null,message:null};
   let discovered=0,verified=0,audited=0;
   try{
    // Preserve the existing configured queue; allow private CRM additions.
    // Never import restricted maps data or retry a rate-limited provider.
    const managed=brand==="EYAGENCIA"?normalizeQueue((await readSnapshot<Candidate>(QUEUE_PATH,cfg))?.rows||[]):[];
    const configured=brand==="EYAGENCIA"?candidatesFromOfficialSites(process.env.EY_PROSPECT_OFFICIAL_SITES):[];
    const curated=combineQueue(managed,configured).filter(c=>!sameBusiness(initial.all,c));
    let all:Candidate[];
    if(recovery){all=curated;if(!all.length)return {brand,discovered,verified,audited,reason:"official_queue_empty",row:null,message:null};}
    else if(brand==="EYAGENCIA"&&curated.length&&!retry){all=curated;}
    else{
     try{all=combineQueue(await discover(brand,retry?2:0),curated);}
     catch(e){if(!(e instanceof Error&&e.message==="discovery_unavailable"&&curated.length))throw e;all=curated;}
    }
    const eligible=all.filter(c=>!sameBusiness(initial.all,c));
    discovered=eligible.length;
    const day=Math.floor(Date.now()/86400000)+(retry?2:0);
    const batch=brand==="EYAGENCIA"?candidateBatch(eligible,day):candidateBatch(eligible,day*4);
    // At most four official sites checked per brand, one PageSpeed call per brand.
    let contacts=await Promise.all(batch.map(verifyCandidate));
    if(brand==="EYAGENCIA"&&!contacts.some(c=>c!==null&&outreachRecipient(c.email,c.site)&&!sameBusiness(initial.all,c,c.email))){
     const remaining=eligible.filter(c=>!batch.includes(c));
     const extra=candidateBatch(remaining,day,4);
     if(extra.length)contacts=contacts.concat(await Promise.all(extra.map(verifyCandidate)));
    }
    if(brand==="EYAGENCIA"&&!contacts.some(c=>c!==null&&outreachRecipient(c.email,c.site)&&!sameBusiness(initial.all,c,c.email))){
     try{
      const fallback=combineQueue(await discover(brand,3)).filter(c=>!sameBusiness(initial.all,c)&&!eligible.some(x=>new URL(x.site).hostname===new URL(c.site).hostname));
      discovered+=fallback.length;
      contacts=contacts.concat(await Promise.all(candidateBatch(fallback,day,4).map(verifyCandidate)));
     }catch(e){if(!(e instanceof Error&&e.message==="discovery_unavailable"))throw e;}
    }
    const valid=contacts.filter(c=>c!==null&&outreachRecipient(c.email,c.site)&&!sameBusiness(initial.all,c,c.email));
    verified=valid.length;
    const c=valid[0];if(!c)return {brand,discovered,verified,audited,reason:"no_verified_contact",row:null,message:null};
    audited=1;const audit=await auditCandidate(c,key);
    const row=prospectDraft(c,audit,new Date().toISOString(),randomUUID());
    const approach=row?buildApproach(brand,c.name,audit.findings.slice(0,3)):null;
    const message:OutreachMessage|null=row&&approach?{id:outreachKey(c.site),email:c.email,site:c.site,brand,subject:approach.subject,body:approach.body}:null;
    return {brand,discovered,verified,audited,reason:row?"draft_prepared":"no_actionable_findings",row,message};
   }catch(e){const reason=e instanceof Error&&["discovery_unavailable","discovery_rate_limited","discovery_request_rejected","discovery_size","pagespeed_quota","pagespeed_unavailable"].includes(e.message)?e.message:"source_or_audit_unavailable";return {brand,discovered,verified,audited,reason,row:null,message:null};}
  }));
  let added=0;const current=await snapshot(cfg),next=[...current.rows],dedup=[...current.all];const savedIds:string[]=[];
  for(const r of results){
   const row=r.row;if(!row||row.status==="aprovado")continue;
   if(sameBusiness(dedup,{name:row.title,site:row.url,brand:r.brand,discovery:""},row.email)){r.reason="duplicate_or_blocked";continue;}
   next.push(row);dedup.push(row);savedIds.push(row.id);
  }
  if(savedIds.length){
   await writeSnapshot(next,cfg,path,current.version);
   const stored=await readSnapshot<Row>(path,cfg);
   if(!stored||!savedIds.every(id=>stored.rows.some(r=>r.id===id&&r.status==="em revisão"&&r.createdBy==="agent:prospect")))throw Error("write_not_verified");
   added=savedIds.length;
  }
  for(const r of results){if(r.row&&savedIds.includes(r.row.id))await dispatch(r,"em revisão");}
  const summary={date,retry,recovery,added,results:results.map(({row,message,...rest})=>rest),sent,sentByBrand,sentCopies};
  const ledger=await readSnapshot(lockPath,cfg);if(ledger)await writeSnapshot([{...summary,state:"completed"}],cfg,lockPath,ledger.version);
  console.info("[prospect-agent]",summary);return json(summary);
 }catch(e){const code=e instanceof CrmError?"storage_conflict_or_unavailable":e instanceof Error&&["crm_not_initialized","archive_invalid","storage_unavailable","write_not_verified"].includes(e.message)?e.message:"run_failed";console.warn("[prospect-agent]",{date,code,sent});return json({error:code,date,sent,partial:true},503);}
}
