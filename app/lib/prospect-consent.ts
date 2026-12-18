import {todayBR,validDate,type Row} from "./crm-model.ts";
// Explicit recipient authorization, recorded by an authenticated operator.
// Public contact details and internal approval alone never constitute consent.
export function hasEmailConsent(row:Row,now=new Date()){
 return row.kind==="prospect"&&(row.status==="aprovado"||(row.company==="EYAGENCIA"&&row.createdBy==="agent:prospect"&&row.status==="em revisão"))&&Boolean(row.email&&row.consentAddress===row.email.trim().toLowerCase()&&row.consentDate&&validDate(row.consentDate)&&row.consentDate<=todayBR(now)&&row.consentEvidence&&row.consentEvidence.trim().length>=15&&row.consentRecordedBy&&!row.consentRecordedBy.startsWith("agent:"));
}
