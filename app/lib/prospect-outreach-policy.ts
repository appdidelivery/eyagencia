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
