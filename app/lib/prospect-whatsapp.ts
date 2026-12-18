import {publicSite} from "./prospecting.ts";
import type {Row} from "./crm-model.ts";

export function whatsappNumber(raw=""){
 const value=raw.trim();
 if(!/^[+\d][\d ().-]*$/.test(value)&&! /^\(\d{2}\)[\d .-]+$/.test(value))return "";
 let n=value.replace(/\D/g,"");
 if(!value.startsWith("+")&&[10,11].includes(n.length))n="55"+n;
 return /^55(?:1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])(?:[2-5]\d{7}|9\d{8})$/.test(n)?n:"";
}
export function officialWhatsApps(html:string){
 const out=new Set<string>();
 const clean=html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
 for(const a of clean.matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"'<>]+)["']/gi)){
  try{
   const u=new URL(a[1].replace(/&amp;/gi,"&"));
   if(u.username||u.password||u.port)continue;
   let phone="";
   if(u.origin==="https://wa.me"&&/^\/\+?\d+\/?$/.test(u.pathname))phone=u.pathname.replaceAll("/","");
   if(["https://api.whatsapp.com","https://web.whatsapp.com"].includes(u.origin)&&/^\/send\/?$/.test(u.pathname))phone=u.searchParams.get("phone")||"";
   if(u.protocol==="whatsapp:"&&u.hostname==="send")phone=u.searchParams.get("phone")||"";
   const n=whatsappNumber(phone);
   if(n)out.add(n);
  }catch{}
 }
 return [...out];
}
export function waDraft(r:Row){
 if(r.kind!=="prospect"||r.company!=="EYAGENCIA"||!["em revisão","aprovado"].includes(r.status))return "";
 const m=r.notes.split("\n\nMedição mobile:")[0].match(/\n1\. (.+?) — (.+)\nSugestão: (.+)\nFonte: (https:\/\/[^\s]+) \| ([^\s]+)/);
 if(!m){
  if(r.createdBy==="agent:prospect")return "";
  let url="https://www.eyagencia.com.br/diagnostico-gratuito";
  if(r.url)try{url+="?site="+encodeURIComponent(new URL(publicSite(r.url)).hostname)}catch{return ""}
  return ["Olá, equipe da "+r.title+"! Tudo bem? Aqui é o Diego, da EYAGENCIA.",r.url?"Posso compartilhar uma análise de como o site de vocês funciona no celular? O teste gratuito mostra o que pode melhorar em velocidade, SEO e acessibilidade.":"Quem cuida dos canais digitais de vocês? Queria entender como os clientes encontram a empresa e entram em contato pelo celular.",r.url?url:"","Se preferirem que eu não entre mais em contato, é só me avisar."].filter(Boolean).join("\n\n");
 }
 try{
  const domain=new URL(publicSite(r.url)).hostname;
  if(new URL(publicSite(m[4])).hostname.replace(/^www\./,"")!==domain.replace(/^www\./,"")||!Number.isFinite(Date.parse(m[5])))return "";
  const date=new Date(m[5]).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
  return ["Olá, equipe da "+r.title+"! Tudo bem? Aqui é o Diego, da EYAGENCIA.",
   "No teste de "+date+" da página "+domain+" no celular, observei um ponto sobre "+m[1].toLowerCase()+". "+(m[2].startsWith("LCP de 2,5 s")?"O carregamento ficou próximo à referência de 2,5 segundos. Vale repetir o teste para verificar a variação.":m[2]),
   "Minha sugestão é "+m[3][0].toLowerCase()+m[3].slice(1),
   "Vocês já estão cuidando disso? Se quiserem atualizar a análise, o diagnóstico é gratuito e o endereço já está preenchido 👇",
   "https://www.eyagencia.com.br/diagnostico-gratuito?site="+encodeURIComponent(domain),
   "Se preferirem que eu não entre mais em contato, é só me avisar."].join("\n\n");
 }catch{return ""}
}
export function waLink(raw:string,message:string,mobile=false){
 const n=whatsappNumber(raw),text=message.trim();
 if(!n||!text||text.length>1200)return "";
 return (mobile?"https://wa.me/"+n+"?text=":"https://web.whatsapp.com/send?phone="+n+"&text=")+encodeURIComponent(text);
}