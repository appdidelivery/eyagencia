import test from "node:test";
import assert from "node:assert/strict";
import {collect,segments,searchQuery,moveLead,leadItem} from "../app/lib/lead-board.ts";
import {waDraft} from "../app/lib/prospect-whatsapp.ts";
const seg=Object.keys(segments)[0],a={type:"node",id:52,tags:{name:"Loja Teste",phone:"+55 48 3333-1234"}},b={type:"way",id:53,tags:{name:"Loja B",website:"https://teste.com.br/"}};
const list=(items,rows=[])=>collect(items,seg,"São José","SC",rows);
test("busca por segmento e município sem interpolação livre",()=>{
 assert.match(searchQuery(seg,"São José","SC"),/BR-SC/);
 assert.throws(()=>searchQuery(seg,'";out;',"SC"));
});
test("deduplica inclusive oposição e aceita lead só com telefone",()=>{
 const hit=list([a,a,b]);assert.equal(hit.hits.length,2);assert.equal(hit.skipped,1);
 const row={...leadItem(hit.hits[0]),id:"id"};
 assert.equal(row.phone,"554833331234");assert.ok(waDraft(row).includes("Loja Teste"));
 assert.equal(list([a],[{...row,status:"não contatar"}]).hits.length,0);
 assert.equal(waDraft({...row,status:"não contatar"}),"");
});
test("avanço, retorno e descarte preservam o registro sem aprovar e-mail",()=>{
 let r={...leadItem(list([b]).hits[0]),id:"id",notes:"preservado"};
 assert.throws(()=>moveLead({...r,status:"não contatar"},"em revisão"));
 assert.throws(()=>moveLead(r,"aprovado"));assert.throws(()=>moveLead(r,"convertido"));
 r=moveLead(r,"abordado",new Date("2026-12-18T15:00:00Z"));
 assert.equal(r.followUpDate,"2026-12-21");
 for(const s of ["respondeu","reunião","proposta","convertido","proposta","descartado","em revisão"])r=moveLead(r,s);
 assert.equal(r.notes,"preservado");assert.equal(r.followUpDate,"");assert.equal(r.id,"id");
});