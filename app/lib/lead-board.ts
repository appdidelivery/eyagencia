import {blank,type Row,type Item,nextProspectReturnDate,todayBR} from "./crm-model.ts";
import {whatsappNumber} from "./prospect-whatsapp.ts";
import {publicSite} from "./prospecting.ts";

export const stages=[
 ["em revisão","Captados"],["abordado","Abordagem inicial"],["respondeu","Responderam"],
 ["reunião","Reunião"],["proposta","Proposta"],["convertido","Fechados"],["descartado","Descartados"],["não contatar","Não contatar"]
] as const;
export const stage=(s:string)=>s==="aprovado"?"em revisão":s;
export function moveLead(r:Row,to:string,now=new Date()):Row{
 const current=stages.findIndex(([id])=>id===stage(r.status)),dest=stages.findIndex(([id])=>id===to);
 if(r.kind!=="prospect"||r.company!=="EYAGENCIA"||current<0||current===7||dest<0||!(dest===6||(current===6&&dest===0)||(dest<=5&&current<=5&&Math.abs(current-dest)===1)))throw Error("Mudança de etapa indisponível.");
 if(dest===0&&r.consentDate)throw Error("Revise a autorização de e-mail no cadastro antes de voltar à captação.");
 return {...r,status:to,date:todayBR(now),followUpDate:dest===1?nextProspectReturnDate(now):"",nextAction:["Revisar oportunidade antes do contato.","Conferir resposta antes de retomar.","Combinar a próxima conversa.","Preparar proposta após a reunião.","Acompanhar a proposta.","Registrar como cliente.","Descartado."][dest]};
}
export const segments:Record<string,string>={
 "Móveis e decoração":"shop=furniture|interior_decoration|houseware|curtain|bed|lighting",
 "Moda e calçados":"shop=clothes|shoes|fashion|boutique|bag",
 "Beleza e estética":"shop=hairdresser|beauty|cosmetics|massage|perfumery",
 "Pet shops":"shop=pet|pet_grooming",
 "Óticas":"shop=optician",
 "Esporte e bicicletas":"shop=sports|bicycle|outdoor",
 "Restaurantes e cafés":"amenity=restaurant|cafe|fast_food|ice_cream",
 "Padarias e confeitarias":"shop=bakery|confectionery|pastry",
 "Oficinas e autopeças":"shop=car_repair|car_parts|tyres",
 "Hotéis e pousadas":"tourism=hotel|guest_house|hostel",
 "Clínicas e consultórios":"amenity=clinic|dentist|doctors",
 "Lojas em geral":"shop=."
};
export function searchQuery(segment:string,city:string,uf:string){
 if(!Object.hasOwn(segments,segment)||!/^[\p{L}][\p{L} '\-]{1,53}$/u.test(city)||!/^[A-Z]{2}$/.test(uf))throw Error("Informe segmento, município e UF.");
 const [key,values]=segments[segment].split("=");
 const sel=values==="."?'["shop"]':'["'+key+'"~"^('+values+')$"]';
 return '[out:json][timeout:18];area["ISO3166-2"="BR-'+uf+'"]["admin_level"="4"]->.estado;rel(area.estado)["admin_level"="8"]["boundary"="administrative"]["name"~"^'+city+'$",i];map_to_area->.cidade;nwr(area.cidade)'+sel+'["name"];out tags 240;';
}
export type Hit={title:string;url:string;source:string;phone:string;wa:boolean;email:string;where:string;service:string};
function domain(u:string){try{return new URL(publicSite(u)).hostname.replace(/^www\./,"")}catch{return ""}}
export function duplicate(rows:Row[],h:Pick<Hit,"url"|"source"|"phone"|"email"|"title">,exclude=""){
 const site=domain(h.url),num=whatsappNumber(h.phone),title=h.title.trim().toLowerCase();
 return rows.some(r=>r.id!==exclude&&["client","prospect"].includes(r.kind)&&
 ((h.source.startsWith("https://www.openstreetmap.org/")&&r.source===h.source)||(site&&domain(r.url)===site)||(num&&num===whatsappNumber(r.phone))||(h.email&&r.email?.toLowerCase()===h.email.toLowerCase())||r.title.trim().toLowerCase()===title));
}
export function collect(elements:any[],service:string,city:string,uf:string,rows:Row[]){
 const out:Hit[]=[];let skipped=0;
 for(const x of elements.slice(0,240)){
  if(!["way","node","relation"].includes(x?.type)||!Number.isSafeInteger(x.id)||x.id<=0)continue;
  const t=x.tags||{},title=String(t.name||"").replace(/[\x00-\x1f]/g," ").trim();
  if(title.length<2||title.length>180)continue;
  let url="";
  try{url=publicSite(String(t.website||t["contact:website"]||"").replace(/^http:/i,"https:"));if(url.length>500||/(^|\.)(facebook\.com|instagram\.com|wa\.me|whatsapp\.com|eyagencia\.com\.br|velodelivery\.com\.br)$/.test(domain(url)))url=""}catch{}
  const direct=whatsappNumber(String(t["contact:whatsapp"]||t.whatsapp||""));
  const phone=direct||whatsappNumber(String(t["contact:phone"]||t.phone||"").split(";")[0]);
  const addr=String(t["contact:email"]||t.email||"").trim().toLowerCase();
  const email=/^(contato|comercial|vendas|info|marketing)@[\w.-]+\.[a-z]+$/.test(addr)&&addr.split("@")[1]===domain(url)?addr:"";
  if(!phone&&!url)continue;
  const h={title,url,phone,wa:!!direct,email,source:"https://www.openstreetmap.org/"+x.type+"/"+x.id,service,where:[t["addr:suburb"],city,uf].filter(Boolean).join(" • ").slice(0,130)};
  if(duplicate(rows,h)||out.some(i=>i.title===title||(url&&domain(i.url)===domain(url))||(phone&&i.phone===phone))){skipped++;continue}
  out.push(h);
 }
 return {hits:out.sort((a,b)=>Number(!!b.phone)+Number(!!b.url)-Number(!!a.phone)-Number(!!a.url)).slice(0,25),skipped};
}
export function leadItem(h:Hit):Item{
 return {...blank("prospect"),company:"EYAGENCIA",title:h.title,email:h.email,phone:h.phone,service:h.service,unit:h.where,source:h.source,url:h.url,date:todayBR(),notes:["Captação • © OpenStreetMap contributors",h.where,h.source,h.wa?"WhatsApp informado na fonte.":h.phone?"Telefone comercial. Confirmar WhatsApp antes de abordar.":"Consultar contato no site oficial."].join("\n"),nextAction:h.url?"Gerar diagnóstico mobile.":"Confirmar site e canal comercial."};
}