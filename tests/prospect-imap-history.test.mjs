import {test} from "node:test";
import assert from "node:assert/strict";
import {checkHistory} from "../app/lib/prospect-imap-history.ts";
const classify=()=>"falha controlada";
function fixture({prior=[],outgoing=[],folders=[{specialUse:"\\Sent",path:"Enviados"}],failure=""}={}){
 const calls=[];
 function step(stage){calls.push(stage);if(failure===stage)throw Error("segredo não deve aparecer");}
 const client={
  async mailboxOpen(path,{readOnly}){assert.equal(readOnly,true);step(path==="INBOX"?"inbox_open":"sent_open");},
  async list(){step("sent_list");return folders;},
  async search(query,{uid}){assert.equal(uid,true);const inbound=Object.hasOwn(query,"from");assert.equal(query[inbound?"from":"to"],"example.invalid");step(inbound?"inbox_search":"sent_search");return inbound?prior:outgoing;}
 };
 return {calls,client};
}
test("checks both folders read-only before allowing a new contact",async()=>{
 const {client,calls}=fixture();
 assert.deepEqual(await checkHistory(client,"example.invalid",classify),{state:"clear"});
 assert.deepEqual(calls,["inbox_open","inbox_search","sent_list","sent_open","sent_search"]);
});
test("prior correspondence blocks with no message content returned",async()=>{
 for(const [input,stage] of [[{prior:[1]},"inbox_search"],[{outgoing:[2]},"sent_search"]]){
  const {client}=fixture(input);
  assert.deepEqual(await checkHistory(client,"example.invalid",classify),{state:"prior",stage});
 }
});
test("an unsupported search or missing Sent folder never clears the check",async()=>{
 for(const [input,stage] of [[{prior:false},"inbox_search"],[{outgoing:false},"sent_search"],[{folders:[]},"sent_list"]]){
  const {client}=fixture(input); const result=await checkHistory(client,"example.invalid",classify);
  assert.equal(result.state,"unavailable"); assert.equal(result.stage,stage);
 }
});
test("logs only classified failures and pinpoints all five stages",async()=>{
 for(const stage of ["inbox_open","inbox_search","sent_list","sent_open","sent_search"]){
  const {client}=fixture({failure:stage});
  assert.deepEqual(await checkHistory(client,"example.invalid",classify),{state:"unavailable",stage,reason:"falha controlada"});
 }
});