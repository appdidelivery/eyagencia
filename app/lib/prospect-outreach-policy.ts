import {createHash} from "node:crypto";
import {hostOf} from "./prospect-agent-model.ts";
export const PILOT_PER_BRAND=1;
export function outreachWindow(now:Date){
 const weekday=new Intl.DateTimeFormat("en-US",{timeZone:"America/Sao_Paulo",weekday:"short"}).format(now);
 const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",hour:"2-digit",hourCycle:"h23"}).format(now));
 return ["Mon","Tue","Wed"].includes(weekday)&&hour>=9&&hour<12;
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
