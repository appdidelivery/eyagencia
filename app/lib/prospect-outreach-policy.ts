import {createHash} from "node:crypto";
import {hostOf} from "./prospect-agent-model.ts";
export const PILOT_PER_BRAND=1;
export function outreachWindow(now:Date,recovery=false){
 const weekday=new Intl.DateTimeFormat("en-US",{timeZone:"America/Sao_Paulo",weekday:"short"}).format(now);
 const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",hour:"2-digit",hourCycle:"h23"}).format(now));
 const date=now.toISOString().slice(0,10);
 return hour>=9&&hour<12&&(recovery?["2026-12-10","2026-12-11"].includes(date)&&["Thu","Fri"].includes(weekday):["Mon","Tue","Wed"].includes(weekday));
}
// Only functional commercial addresses on the verified official company domain.
// Reservation, ordering, support and named personal mailboxes are excluded.
export function outreachRecipient(email:string,site:string){
 const parts=email.toLowerCase().split("@");
 return parts.length===2&&/^(contato|comercial|vendas|marketing|info|contact|sales|hello)$/.test(parts[0])&&parts[1]===hostOf(site);
}
export function outreachKey(site:string){
 const host=hostOf(site);if(!host)throw Error("invalid_outreach_domain");
 return createHash("sha256").update(host).digest("hex");
}

// Only a conclusively completed run with no CRM additions or sends is retryable.
// Never retry a partial run, an attempted send, a rate limit or an audit failure.
export function canRetryDiscovery(value:unknown,date:string){
 if(!value||typeof value!=="object")return false;
 const r=value as {date?:unknown;state?:unknown;added?:unknown;sent?:unknown;results?:unknown};
 if(r.date!==date||r.state!=="completed"||r.added!==0||r.sent!==0||!Array.isArray(r.results)||r.results.length!==2)return false;
 const ey=r.results.find(x=>x?.brand==="EYAGENCIA");
 const velo=r.results.find(x=>x?.brand==="VELO");
 return !!ey&&!!velo&&ey.audited===0&&ey.verified===0&&["discovery_unavailable","no_verified_contact"].includes(ey.reason)&&velo.audited===0&&velo.verified===0&&["discovery_unavailable","no_verified_contact"].includes(velo.reason);
}

 // Explicit owner-approved, one-off production verification. No recurring
 // expansion of the commercial window; disabled after this local date.
export function proofWindow(now:Date){
 const local=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).format(now);
 return /^2026-12-14 1[56]$/.test(local);
}
export function proofPriorRunsSafe(primary:unknown,retry:unknown,date:string){
 return [primary,retry].every(value=>{
  if(!value||typeof value!=="object")return false;
  const v=value as {date?:unknown;state?:unknown;sent?:unknown;added?:unknown;results?:unknown};
  return v.date===date&&v.state==="completed"&&v.sent===0&&v.added===0&&Array.isArray(v.results)&&v.results.length>0&&v.results.every(r=>r&&r.verified===0&&r.audited===0&&["discovery_unavailable","no_verified_contact"].includes(r.reason));
 });
}

export const QUALIFY_HOURS=[9,10,11,14,15] as const;
export const prospectRunSuffixes=["","-retry","-proof",...QUALIFY_HOURS.map(h=>"-qualify-"+String(h).padStart(2,"0"))];
function localParts(now:Date){
 const p=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
 return {weekday:p.find(x=>x.type==="weekday")?.value,hour:Number(p.find(x=>x.type==="hour")?.value),minute:Number(p.find(x=>x.type==="minute")?.value)};
}
export function qualificationSlot(now:Date){
 const p=localParts(now);
 return ["Mon","Tue","Wed","Thu","Fri"].includes(p.weekday||"")&&QUALIFY_HOURS.some(h=>h===p.hour)&&p.minute>=30?String(p.hour).padStart(2,"0"):null;
}
export function authorizedWindow(now:Date){
 const p=localParts(now);
 return ["Mon","Tue","Wed","Thu","Fri"].includes(p.weekday||"")&&p.hour===9&&p.minute>=10&&p.minute<30;
}
