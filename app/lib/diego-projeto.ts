import {blank,todayBR,nextProspectReturnDate,type Row} from './crm-model.ts';

// Formulário "Conte meu projeto" da bio /diego: opções fechadas dos passos do quiz.
export const businessTypes=["E-commerce","Loja física","Serviços","Outro negócio"] as const;
export const projectGoals=["BI e dados","E-commerce","Automação com IA","Tráfego e vendas"] as const;
export const businessSizes=["Ainda não vendo online","Até R$ 50 mil/mês","De R$ 50 mil a R$ 300 mil/mês","Acima de R$ 300 mil/mês","Prefiro não informar"] as const;

export type ProjetoLead={businessType:string;goal:string;size:string;challenge:string;name:string;whatsapp:string;email:string};

export function parseProjetoLead(raw:Record<string,unknown>):ProjetoLead{
 function line(k:string,max:number,min=1){
  const s=typeof raw[k]==="string"?raw[k].trim():"";
  if(s.length<min||s.length>max||/[\x00-\x1f\x7f]/.test(s))throw Error("input");
  return s;
 }
 // Honeypot: campo invisível que só robôs preenchem.
 if(typeof raw.website==="string"&&raw.website.trim())throw Error("input");
 const pick=(k:string,opts:readonly string[])=>{const s=line(k,60);if(!opts.includes(s))throw Error("input");return s};
 const businessType=pick("businessType",businessTypes);
 const goal=pick("goal",projectGoals);
 const size=pick("size",businessSizes);
 const challenge=line("challenge",300,3);
 const name=line("name",70,2);
 const email=line("email",150).toLowerCase();
 if(!/^[a-z0-9][a-z0-9._%+-]*@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(email))throw Error("input");
 const whatsapp=line("whatsapp",25,10);
 if(!/^[+()\d -]+$/.test(whatsapp)||!/^(55)?\d{10,11}$/.test(whatsapp.replace(/\D/g,"")))throw Error("input");
 return {businessType,goal,size,challenge,name,whatsapp,email};
}

export function projetoLeadRow(l:ProjetoLead,id:string,now:Date):Row{
 const at=now.toISOString();
 return {...blank("client"),id,title:l.name,company:"EYAGENCIA",status:"lead",date:todayBR(now),email:l.email,phone:l.whatsapp,service:l.goal,source:"Bio /diego · Conte meu projeto",createdBy:"form:diego-projeto",updatedBy:"form:diego-projeto",createdAt:at,updatedAt:at,
 followUpDate:nextProspectReturnDate(now),nextAction:"Analisar o projeto contado na bio e responder ao lead.",
 notes:["Tipo de negócio: "+l.businessType,"Quer implementar: "+l.goal,"Tamanho/faturamento: "+l.size,"Maior gargalo: "+l.challenge,"WhatsApp: "+l.whatsapp,"E-mail: "+l.email].join("\n").slice(0,4900)};
}

export function projetoMailText(l:ProjetoLead):string{
 return ["Novo projeto contado na bio /diego (formulário Conte meu projeto)","","Nome: "+l.name,"Tipo de negócio: "+l.businessType,"Quer implementar: "+l.goal,"Tamanho/faturamento: "+l.size,"Maior gargalo: "+l.challenge,"WhatsApp: "+l.whatsapp,"E-mail: "+l.email,"","O lead também foi gravado no CRM da EYAGENCIA (origem: Bio /diego · Conte meu projeto)."].join("\n");
}
