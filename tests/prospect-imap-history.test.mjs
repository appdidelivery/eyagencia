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
  async search(query,{uid}){assert.equal(typeof uid,"boolean");const inbound=Object.hasOwn(query,"from");assert.equal(query[inbound?"from":"to"],"example.invalid");step(inbound?"inbox_search":"sent_search");return inbound?prior:outgoing;}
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
test("can use ordinary SEARCH after UID SEARCH rejection",async()=>{
 const {client}=fixture();
 let attempts=0;
 client.search=async(_query,{uid})=>{attempts++;if(uid)throw Error("unsupported");return [];};
 assert.deepEqual(await checkHistory(client,"example.invalid",classify),{state:"clear"});
 assert.equal(attempts,4);
});
function scan({messages=[{uid:1,envelope:{from:[{address:"x@other.invalid"}]}}],change=false,count=1}={}){
 const {client}=fixture({folders:[{path:"Enviados",name:"Enviados"}]});
 let folder="",reads=0;
 client.mailboxOpen=async(p,{readOnly})=>{assert.equal(readOnly,true);folder=p;reads=0;};
 client.search=async()=>false;
 client.status=async(p,opts)=>{assert.equal(folder,p);assert.deepEqual(opts,{messages:true,uidNext:true,uidValidity:true});return {messages:count,uidNext:++reads===2&&change?3:2,uidValidity:10n};};
 client.fetch=async function*(range,fields,opts){assert.equal(range,"1:1");assert.deepEqual(fields,{uid:true,envelope:true});assert.deepEqual(opts,{uid:true});yield* messages;};
 return client;
}
test("scans complete immutable envelope range without reading bodies",async()=>{
 assert.deepEqual(await checkHistory(scan(),"example.invalid",classify),{state:"clear"});
 const mail=[{uid:1,envelope:{from:[{address:"p@sub.example.invalid"}]}}];
 assert.deepEqual(await checkHistory(scan({messages:mail}),"example.invalid",classify),{state:"prior",stage:"inbox_search"});
});
test("incomplete, changing or oversized snapshots stay blocked",async()=>{
 for(const input of [{messages:[]},{change:true},{count:12001},{messages:[{uid:1}]}]){
  const result=await checkHistory(scan(input),"example.invalid",classify);
  assert.equal(result.state,"unavailable");assert.equal(result.stage,"inbox_search");
 }
});

test("fresh read-only EXAMINE can recover from rejected STATUS",async()=>{
 const client=scan(); let opens=0,closes=0;
 const open=client.mailboxOpen;
 client.status=async()=>{throw Error("STATUS rejected");};
 client.mailboxClose=async()=>{closes++;return true;};
 client.mailboxOpen=async(p,opts)=>{await open(p,opts);opens++;return {exists:1,uidNext:2,uidValidity:10n};};
 assert.deepEqual(await checkHistory(client,"example.invalid",classify),{state:"clear"});
 assert.equal(closes,4);assert.equal(opens,6);
});
test("fresh EXAMINE with changed UID validity cannot clear history",async()=>{
 const client=scan(); let opens=0;
 const open=client.mailboxOpen;
 client.status=async()=>false;
 client.mailboxClose=async()=>true;
 client.mailboxOpen=async(p,opts)=>{await open(p,opts);return {exists:1,uidNext:2,uidValidity:BigInt(++opens)};};
 const result=await checkHistory(client,"example.invalid",classify);
 assert.equal(result.state,"unavailable");assert.equal(result.stage,"inbox_search");
});
test("failed or incomplete reselect must block sending",async()=>{
 for(const closeOk of [false,true]){
  const client=scan();
  const open=client.mailboxOpen;
  client.status=async()=>false;
  client.mailboxClose=async()=>closeOk;
  client.mailboxOpen=async(p,opts)=>{await open(p,opts);return {exists:1};};
  assert.equal((await checkHistory(client,"example.invalid",classify)).state,"unavailable");
 }
});

import {checkFreshHistory} from "../app/lib/prospect-imap-history.ts";
function freshFixture({prior=false,partial=false,changed=false,missingSent=false}={}){
 let sessions=0;const calls=[];
 const withClient=async fn=>{sessions++;let selected="";
 return fn({
  async mailboxOpen(path,opts){assert.equal(opts.readOnly,true);selected=path;calls.push(path);return {exists:1,uidNext:changed&&sessions===2?3:2,uidValidity:42n}},
  async list(){return missingSent?[]:[{path:"Enviados",specialUse:"\\Sent"}]},
  async *fetch(range,fields,opts){assert.equal(range,"1:1");assert.deepEqual(fields,{uid:true,envelope:true});assert.deepEqual(opts,{uid:false});if(!partial)yield {seq:1,uid:1,envelope:{from:[{address:prior&&selected==="INBOX"?"v@sub.example.invalid":"v@other.invalid"}],to:[{address:"v@other.invalid"}]}}}
 });
 };return {withClient,calls};
}
test("fresh fallback scans both complete folders and verifies each by independent session",async()=>{
 const {withClient,calls}=freshFixture();let sent;
 assert.deepEqual(await checkFreshHistory(withClient,"example.invalid",classify,p=>{sent=p}),{state:"clear"});
 assert.deepEqual(calls,["INBOX","INBOX","Enviados","Enviados"]);assert.equal(sent,"Enviados");
});
test("fresh fallback never clears prior correspondence, partial, changed or missing folders",async()=>{
 for(const [input,expected] of [[{prior:true},"prior"],[{partial:true},"unavailable"],[{changed:true},"unavailable"],[{missingSent:true},"unavailable"]]){
  const {withClient}=freshFixture(input);assert.equal((await checkFreshHistory(withClient,"example.invalid",classify)).state,expected);
 }
});
