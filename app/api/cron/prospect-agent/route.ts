import {NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {readSnapshot,writeSnapshot,CrmError} from "@/app/lib/crm-blob";
import {nextProspectReturnDate,todayBR,type Row} from "@/app/lib/crm-model";
import {buildApproach,type Brand} from "@/app/lib/prospecting";
import {authorizedWindow,qualificationSlot,QUALIFY_HOURS,outreachRecipient,outreachKey,PILOT_PER_BRAND} from "@/app/lib/prospect-outreach-policy";
import {sendFirstContact,type OutreachMessage} from "@/app/lib/prospect-outreach-mail";
import {sameBusiness,prospectDraft,candidatesFromOfficialSites,type Candidate} from "@/app/lib/prospect-agent-model";
import {QUEUE_PATH,normalizeQueue,combineQueue,candidateBatch} from "@/app/lib/prospect-queue";
import {discover,verifyCandidate,auditCandidate} from "@/app/lib/prospect-agent-network";
import {queuedMessage,canRecoverPreSmtp} from "@/app/lib/prospect-approved-message";
import {publicSeed} from "@/app/lib/prospect-public-seed";
import {hasEmailConsent} from "@/app/lib/prospect-consent";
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
async function snapshot(cfg:Config){
 const main=await readSnapshot<Row>(path,cfg);if(!main)throw Error("crm_not_initialized");
 const archive=await readSnapshot<Row>("ey-crm/contract-import-v1.json",cfg);
 let legacy:Row[]=[];
 if(!archive&&process.env.EY_CRM_CONTRACT_IMPORT_V1){const x=JSON.parse(process.env.EY_CRM_CONTRACT_IMPORT_V1);if(!Array.isArray(x))throw Error("archive_invalid");legacy=x;}
 return {...main,all:[...main.rows,...(archive?.rows||legacy)]};
}
export async function GET(request:Request){
 if(process.env.VERCEL_ENV==="preview"&&new URL(request.url).searchParams.get("check")==="public-seed"){
  const results=await Promise.all(publicSeed.map(async c=>({host:new URL(c.site).hostname,verified:Boolean(await verifyCandidate(c))})));
  return json({mode:"read_only_public_sites",checked:results.length,verified:results.filter(r=>r.verified).length,results,sent:0});
 }
 if(!process.env.CRON_SECRET||request.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return json({error:"Unauthorized"},401);
 if(process.env.VERCEL_ENV!=="production")return json({skipped:"not_production"});
 if(process.env.EY_PROSPECT_AGENT_DISABLED==="1")return json({skipped:"disabled"});
 const params=new URL(request.url).searchParams;
 if(params.has("retry")||params.has("recovery")||params.has("proof"))return json({skipped:"legacy_mode_retired",sent:0});
 const qualify=params.get("qualify")==="1";
 const slot=qualify?qualificationSlot(new Date()):null;
 const windowAllowed=()=>!qualify&&authorizedWindow(new Date());
 if(qualify?!slot:!windowAllowed())return json({skipped:"outside_commercial_window",sent:0});
 const key=process.env.EY_PAGESPEED_API_KEY;
 const date=todayBR();
 const lockPath="ey-crm/prospect-agent/runs/"+date+(qualify?"-qualify-"+slot:"")+".json";
 let sent=0;
 try{
  const cfg=config(),initial=await snapshot(cfg);
  // Each slot is claimed atomically. No retry after uncertain writes or a partial run.
  // Store no email bodies or credentials in the ledger.
  if(await readSnapshot(lockPath,cfg))return json({skipped:"already_claimed",date});
  try{await writeSnapshot([{date,state:"claimed"}],cfg,lockPath);}catch(e){if(e instanceof CrmError&&e.status===409)return json({skipped:"already_claimed",date});throw e;}
  const brands:Brand[]=["EYAGENCIA","VELO"];
  const sentByBrand:Record<Brand,number>={EYAGENCIA:0,VELO:0};
  const sentCopies={saved:0,already_present:0,not_confirmed:0};
  async function dispatch(r:RunResult,expectedStatus:"aprovado"|"em revisão",recoverPreSmtp=false){
   if(qualify||!r.row||!r.message)return;
   if(process.env.EY_PROSPECT_SEND_DISABLED==="1"){r.reason="send_disabled";return;}
   if(!windowAllowed()||sentByBrand[r.brand]>=PILOT_PER_BRAND){r.reason="outside_window_or_cap";return;}
   if(!hasEmailConsent(r.row)){r.reason="recipient_consent_required";return;}
   const rowId=r.row.id,m=r.message;
   const fresh=await snapshot(cfg),stored=fresh.rows.find(x=>x.id===rowId);
   if(!stored||!hasEmailConsent(stored)){r.reason="recipient_consent_required";return;}
   const confirmed=queuedMessage(stored);
   if(!confirmed||confirmed.brand!==m.brand||confirmed.subject!==m.subject||confirmed.body!==m.body||stored.status!==expectedStatus||stored.notes!==r.row.notes||stored.source!==r.row.source||stored.email!==m.email||stored.url!==m.site||sameBusiness(fresh.all.filter(x=>x.id!==rowId),{name:stored.title,site:m.site,brand:r.brand,discovery:""},m.email)){r.reason="duplicate_or_blocked";return;}
   // Reserve the company across both brands BEFORE SMTP. A failed or
   // indeterminate send must never be retried automatically.
   const sendPath="ey-crm/prospect-agent/outreach/"+m.id+".json";
   const prior=await readSnapshot(sendPath,cfg);
   if(recoverPreSmtp?(!prior||prior.rows.length!==1||!canRecoverPreSmtp(prior.rows[0],rowId,r.brand,date)):Boolean(prior)){r.reason="prior_attempt";return;}
   const recoveryAttempts=recoverPreSmtp?1:0;
   try{await writeSnapshot([{date,state:"claimed",brand:r.brand,rowId,recoveryAttempts}],cfg,sendPath,prior?.version);}
   catch(e){if(e instanceof CrmError&&e.status===409){r.reason="prior_attempt";return;}throw e;}
   const outcome=await sendFirstContact(m,stored);
   r.reason=outcome.state==="accepted"?"smtp_accepted":outcome.reason;
   if(outcome.state==="accepted"){
    sent++;sentByBrand[r.brand]++;sentCopies[outcome.sentCopy.state]++;
    console.info("[prospect-agent] smtp_accepted",{date,brand:r.brand,rowId,sentCopy:outcome.sentCopy.state});
   }
   const record=await readSnapshot(sendPath,cfg);
   if(record)await writeSnapshot([{date,brand:r.brand,rowId,recoveryAttempts,...outcome}],cfg,sendPath,record.version);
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
  // Recover only explicitly logged pre-SMTP failures. Unknown/accepted SMTP
  // outcomes and prior correspondence are never automatically retried.
  // One slot per brand; no increase in outreach rate.
  const queued=new Map<Brand,RunResult>();
  if(!qualify)for(const brand of brands){
   const candidates=initial.rows.filter(r=>r.kind==="prospect"&&r.company===brand&&hasEmailConsent(r)&&r.createdBy==="agent:prospect");
   for(const row of candidates){
    if(row.status!=="aprovado"&&row.status!=="em revisão")continue;
    const message=queuedMessage(row);
    if(!message||sameBusiness(initial.all.filter(x=>x.id!==row.id),{name:row.title,site:row.url,brand,discovery:""},row.email))continue;
    const record=await readSnapshot("ey-crm/prospect-agent/outreach/"+message.id+".json",cfg);
    const recover=Boolean(record&&record.rows.length===1&&canRecoverPreSmtp(record.rows[0],row.id,brand,date));
    if(record&&!recover)continue;
    const result:RunResult={brand,discovered:0,verified:1,audited:0,reason:"approved_queue",row,message};
    await dispatch(result,row.status,recover);
    queued.set(brand,result);
    break;
   }
  }
  const results:RunResult[]=await Promise.all(brands.map(async (brand):Promise<RunResult>=>{
   const queuedResult=queued.get(brand);if(queuedResult)return queuedResult;
   if(!qualify)return {brand,discovered:0,verified:0,audited:0,reason:"no_authorized_contact",row:null,message:null};
   if(!key)return {brand,discovered:0,verified:0,audited:0,reason:"pagespeed_key_missing",row:null,message:null};
   let discovered=0,verified=0,audited=0;
   try{
    // Preserve the existing configured queue; allow private CRM additions.
    // Never import restricted maps data or retry a rate-limited provider.
    const managed=brand==="EYAGENCIA"?normalizeQueue((await readSnapshot<Candidate>(QUEUE_PATH,cfg))?.rows||[]):[];
    const configured=brand==="EYAGENCIA"?candidatesFromOfficialSites(process.env.EY_PROSPECT_OFFICIAL_SITES):[];
    const curated=combineQueue(managed,configured,brand==="EYAGENCIA"?publicSeed:[]).filter(c=>!sameBusiness(initial.all,c));
    // Rotate geographic tiles and curated batches across five daily slots.
    // After a provider rate limit, no further external discovery for this brand today.
    const offset=QUALIFY_HOURS.indexOf(Number(slot) as typeof QUALIFY_HOURS[number]);
    const earlier=await Promise.all(QUALIFY_HOURS.slice(0,offset).map(h=>readSnapshot<{state?:string;results?:{brand?:string;reason?:string}[]}>("ey-crm/prospect-agent/runs/"+date+"-qualify-"+String(h).padStart(2,"0")+".json",cfg)));
    const limited=earlier.some(x=>x?.rows[0]?.results?.some(r=>r.brand===brand&&r.reason==="discovery_rate_limited"));
    let all=curated;
    if(!limited&&curated.length<4){
     try{all=combineQueue(curated,await discover(brand,offset));}
     catch(e){if(!curated.length||!(e instanceof Error&&e.message==="discovery_unavailable"))throw e;}
    }
    if(!all.length&&limited)return {brand,discovered,verified,audited,reason:"discovery_rate_limited",row:null,message:null};
    const eligible=all.filter(c=>!sameBusiness(initial.all,c));
    discovered=eligible.length;
    const day=Math.floor(Date.now()/86400000)*5+offset;
    const batch=brand==="EYAGENCIA"?candidateBatch(eligible,day):candidateBatch(eligible,day*4);
    // At most four official sites checked per brand, one PageSpeed call per brand.
    let contacts=await Promise.all(batch.map(verifyCandidate));
    if(!contacts.some(c=>c!==null&&outreachRecipient(c.email,c.site)&&!sameBusiness(initial.all,c,c.email))){
     const remaining=eligible.filter(c=>!batch.includes(c));
     const extra=candidateBatch(remaining,day,4);
     if(extra.length)contacts=contacts.concat(await Promise.all(extra.map(verifyCandidate)));
    }
    if(brand==="EYAGENCIA"&&!limited&&curated.length>=4&&!contacts.some(c=>c!==null&&outreachRecipient(c.email,c.site)&&!sameBusiness(initial.all,c,c.email))){
     try{
      const fallback=combineQueue(await discover(brand,3)).filter(c=>!sameBusiness(initial.all,c)&&!eligible.some(x=>new URL(x.site).hostname===new URL(c.site).hostname));
      discovered+=fallback.length;
      contacts=contacts.concat(await Promise.all(candidateBatch(fallback,day,4).map(verifyCandidate)));
     }catch(e){if(!(e instanceof Error&&e.message==="discovery_unavailable"))throw e;}
    }
    const valid=contacts.filter(c=>c!==null&&outreachRecipient(c.email,c.site)&&!sameBusiness(initial.all,c,c.email));
    verified=valid.length;
    const c=valid[0];if(!c)return {brand,discovered,verified,audited,reason:"no_verified_contact",row:null,message:null};
    const audit=await auditCandidate(c,key);audited=1;
    const row=prospectDraft(c,audit,new Date().toISOString(),randomUUID());
    const approach=row?buildApproach(brand,c.name,audit.findings.slice(0,3)):null;
    const message:OutreachMessage|null=row&&approach?{id:outreachKey(c.site),email:c.email,site:c.site,brand,subject:approach.subject,body:approach.body}:null;
    return {brand,discovered,verified,audited,reason:row?"qualified_awaiting_consent":"no_actionable_findings",row,message};
   }catch(e){const reason=e instanceof Error&&["discovery_unavailable","discovery_rate_limited","discovery_request_rejected","discovery_size","pagespeed_quota","pagespeed_unavailable"].includes(e.message)?e.message:"source_or_audit_unavailable";return {brand,discovered,verified,audited,reason,row:null,message:null};}
  }));
  let added=0;const current=await snapshot(cfg),next=[...current.rows],dedup=[...current.all];const savedIds:string[]=[];
  for(const r of results){
   const row=r.row;if(!row||queued.get(r.brand)===r)continue;
   if(sameBusiness(dedup,{name:row.title,site:row.url,brand:r.brand,discovery:""},row.email)){r.reason="duplicate_or_blocked";continue;}
   next.push(row);dedup.push(row);savedIds.push(row.id);
  }
  if(savedIds.length){
   await writeSnapshot(next,cfg,path,current.version);
   const stored=await readSnapshot<Row>(path,cfg);
   if(!stored||!savedIds.every(id=>stored.rows.some(r=>r.id===id&&r.status==="em revisão"&&r.createdBy==="agent:prospect")))throw Error("write_not_verified");
   added=savedIds.length;
  }
  // New qualification records never trigger a send. Only the independent consent-checked queue can dispatch.
  const summary={date,slot:qualify?"qualify-"+slot:"authorized",added,results:results.map(({row,message,...rest})=>({...rest,added:row&&savedIds.includes(row.id)?1:0})),sent,sentByBrand,sentCopies};
  const ledger=await readSnapshot(lockPath,cfg);if(ledger)await writeSnapshot([{...summary,state:"completed"}],cfg,lockPath,ledger.version);
  console.info("[prospect-agent]",summary);return json(summary);
 }catch(e){const code=e instanceof CrmError?"storage_conflict_or_unavailable":e instanceof Error&&["crm_not_initialized","archive_invalid","storage_unavailable","write_not_verified"].includes(e.message)?e.message:"run_failed";console.warn("[prospect-agent]",{date,code,sent});return json({error:code,date,sent,partial:true},503);}
}
