import {readSnapshot} from "../app/lib/crm-blob.ts";
import {interpretAudit} from "../app/lib/prospecting.ts";
import {report} from "../app/lib/diagnostico.ts";
// Read only: only totals and public site scores. No e-mail is sent.
const token=process.env.BLOB_READ_WRITE_TOKEN;
try{
const db=await readSnapshot("ey-crm/records-v1.json",{token,storeId:token.split("_")[3]});
const rows=db.rows.filter(x=>x.company==="EYAGENCIA"&&x.kind==="prospect"&&x.createdBy==="agent:prospect"&&["em revisão","aprovado"].includes(x.status));
const ready=rows.filter(x=>{const m=x.notes.split("\n\nMedição mobile:")[0].match(/\n1\. (.+?) — (.+)\nSugestão: (.+)\nFonte: (https:\/\/[^\s]+) \| ([^\s]+)/);return m&&new URL(m[4]).hostname.replace(/^www\./,"")===new URL(x.url).hostname.replace(/^www\./,"")&&Number.isFinite(Date.parse(m[5]))});
console.log("EY-CHECK pending",rows.length,"briefs",ready.length);
}catch{console.log("EY-CHECK storage unavailable")}
try{
const url="https://www.eyagencia.com.br/";
const p=new URLSearchParams({url,strategy:"mobile",key:process.env.EY_PAGESPEED_API_KEY});
for(const c of ["performance","seo","accessibility"])p.append("category",c);
const r=await fetch("https://www.googleapis.com/pagespeedonline/v5/runPagespeed?"+p,{signal:AbortSignal.timeout(50000)});
console.log("EY-CHECK PageSpeed",r.status);
const data=await r.json();
const a=interpretAudit(data,url,new Date().toISOString());
console.log("EY-CHECK measured",JSON.stringify(a.scores),a.findings.length,report(a).length);
}catch{console.log("EY-CHECK unavailable")}