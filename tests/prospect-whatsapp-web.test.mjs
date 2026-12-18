import {test} from "node:test";
import assert from "node:assert/strict";
import {waDraft,waLink,officialWhatsApps,whatsappNumber} from "../app/lib/prospect-whatsapp.ts";
import {prospectDraft} from "../app/lib/prospect-agent-model.ts";
const n="5548991112233",url="https://loja.com.br/",at="2026-12-16T15:00:00Z";
const r=prospectDraft({brand:"EYAGENCIA",name:"Loja & Cia",email:"contato@loja.com.br",phone:n,source:url,site:url,discovery:url},{url,at,scores:{performance:44},findings:[{title:"Desempenho mobile",detail:"44/100 no teste.",url,observedAt:at}]},at,"demo");
test("prefill de WhatsApp Web e celular não muda o status",()=>{
 assert.equal(r.phone,n);
 const text=waDraft(r);assert.match(text,/44\/100/);assert.match(text,/site=loja.com.br/);
 const link=new URL(waLink("(48) 99111-2233",text));
 assert.equal(link.origin,"https://web.whatsapp.com");assert.equal(link.searchParams.get("phone"),n);assert.equal(link.searchParams.get("text"),text);
 assert.equal(new URL(waLink(n,text,true)).pathname,"/"+n);assert.equal(r.status,"em revisão");
});
test("rejeita bloqueados, marca divergente, origem divergente e números inválidos",()=>{
 for(const status of ["abordado","não contatar","descartado"])assert.equal(waDraft({...r,status}),"");
 assert.equal(waDraft({...r,company:"VELO"}),"");assert.equal(waDraft({...r,url:"https://outra.com.br/"}),"");
 for(const raw of ["08001234567","1199","+14155551234","(48) 99111-2233 / 33221122",""])assert.equal(whatsappNumber(raw),"");
 assert.equal(whatsappNumber("(55) 99999-2222"),"5555999992222");
});
test("apenas links diretos de WhatsApp, sem confundir telefones ou scripts",()=>{
 const html='<a href="https://wa.me/'+n+'?text=Oi">Contato</a><a href="https://api.whatsapp.com/send?phone='+n+'">Chat</a><script><a href="https://wa.me/5548999999999"></a></script><a href="tel:5548999999999"></a><a href="https://wa.me.evil.com/5548999999999"></a>';
 assert.deepEqual(officialWhatsApps(html),[n]);
});