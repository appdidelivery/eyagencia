import {publicSite,recommendation,type Audit} from './prospecting.ts';
import {blank,todayBR,nextProspectReturnDate,type Row} from './crm-model.ts';

export const offer="Quero conversar com a EYAGENCIA por e-mail sobre as melhorias do meu site.";
export function parseLead(raw:Record<string,unknown>){
 function line(k:string,max:number,min=2){
  const s=typeof raw[k]==="string"?raw[k].trim():"";
  if(s.length<min||s.length>max||/[\x00-\x1f\x7f]/.test(s))throw Error("input");
  return s;
 }
 const email=line("email",150).toLowerCase();
 if(!/^[a-z0-9][a-z0-9._%+-]*@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(email)||raw.website||raw.request!==true)throw Error("input");
 const url=line("site",150);
 const u=new URL(publicSite(/^https?:\/\//i.test(url)?url:"https://"+url));
 if(u.pathname!=="/"||u.href.length>150)throw Error("input");
 const phone=line("phone",25,0);
 if(phone&&(!/^[+()\d -]+$/.test(phone)||! /^(55)?\d{10,11}$/.test(phone.replace(/\D/g,""))))throw Error("input");
 return {email,site:u.href,name:line("name",70),company:line("company",95),phone,contact:raw.contact===true};
}
export type Lead=ReturnType<typeof parseLead>;
export function report(a:Audit){
 const score=(n:number|null)=>n===null?"indisponível":n+"/100";
 const items=a.findings.map((f,i)=>(i+1)+". "+f.title+"\n"+f.detail+"\nComo melhorar: "+recommendation(f,"EYAGENCIA"));
 return ["Diagnóstico mobile • "+a.url,"Google PageSpeed Insights / Lighthouse • "+new Date(a.at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})+" (Brasília)",
 "Desempenho "+score(a.scores.performance)+"   |   SEO "+score(a.scores.seo)+"   |   Acessibilidade "+score(a.scores.accessibility),
 ...(items.length?items:["O teste não apontou falhas nos critérios que verificamos. Como próximo passo, teste o contato ou a compra em um celular real."]),
 "Esta medição de laboratório pode variar. Ela não mede vendas nem substitui uma avaliação manual."].join("\n\n");
}
export function leadRow(l:Lead,id:string,now:Date,body:string,delivery:string):Row{
 const at=now.toISOString();
 return {...blank("client"),id,title:l.company,company:"EYAGENCIA",status:"lead",date:todayBR(now),url:l.site,email:l.email,phone:l.phone,source:"Diagnóstico gratuito",createdBy:"form:diagnostico",updatedBy:"form:diagnostico",createdAt:at,updatedAt:at,
 followUpDate:l.contact?nextProspectReturnDate(now):"",nextAction:l.contact?"Verificar histórico e responder ao pedido de conversa por e-mail.":"Somente relatório solicitado. Sem contato comercial.",
 notes:["Solicitante: "+l.name,"E-mail confirmado por código em "+at+" • "+l.email,l.contact?offer:"Sem autorização comercial.",delivery,body].join("\n\n").slice(0,4900)};
}
