import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import nodemailer from "nodemailer";
import {archiveAcceptedCopy,deliverWithSentCopy} from "../app/lib/prospect-sent-copy.ts";
import {checkHistory} from "../app/lib/prospect-imap-history.ts";

const messageId="<prospect-test@example.invalid>",recipient="comercial@recipient.invalid",date=new Date("2026-12-03T14:20:00Z");
const input={recipient,messageId,date,raw:Buffer.from("From: noreply@example.invalid\r\nTo: "+recipient+"\r\nMessage-ID: "+messageId+"\r\n\r\nExample.\r\n"),folder:"INBOX.Enviados"};
const classify=()=>"falha controlada";
function mail({search=async()=>[],append=async(folder)=>({destination:folder,uid:24})}={}){
 const calls=[];
 return {calls,client:{
  mailboxOpen:async(folder,opts)=>{calls.push(["open",folder]);assert.equal(opts.readOnly,true)},
  search:async(q,opts)=>{calls.push(["search",opts.uid]);assert.deepEqual(q,{header:{"message-id":messageId}});return search(q,opts)},
  append:async(folder,raw,flags,when)=>{calls.push(["append",folder]);assert.strictEqual(raw,input.raw);assert.deepEqual(flags,["\\Seen"]);assert.strictEqual(when,date);return append(folder,raw,flags,when)},
 }};
}
test("provider accepts then same bytes and message id are archived exactly once",async()=>{
 const {client,calls}=mail();
 const result=await deliverWithSentCopy(input,{
  classify,send:async(raw,id)=>{calls.push(["smtp"]);assert.strictEqual(raw,input.raw);assert.equal(id,messageId);return {accepted:[recipient.toUpperCase()]};},
  archive:async(raw,messageId,date)=>archiveAcceptedCopy(client,{folder:input.folder,raw,messageId,date})
 });
 assert.deepEqual(result,{state:"accepted",messageId,sentCopy:{state:"saved",folder:input.folder}});
 assert.deepEqual(calls.map(x=>x[0]),["smtp","open","search","append"]);
});
test("a prior copy blocks a duplicate and an uncertain append does not retry or re-send",async()=>{
 let f=mail({search:async()=>[7]});
 assert.deepEqual(await archiveAcceptedCopy(f.client,input),{state:"already_present",folder:input.folder});
 assert.ok(!f.calls.some(x=>x[0]==="append"));
 let attempts=0;
 f=mail({append:async()=>{attempts++;throw Error("transient") }});
 let sends=0;const r=await deliverWithSentCopy(input,{classify,send:async()=>{sends++;return {accepted:[recipient]}},archive:()=>archiveAcceptedCopy(f.client,input)});
 assert.equal(r.state,"accepted");assert.equal(r.sentCopy.reason,"append_not_confirmed");
 assert.equal(attempts,1);assert.equal(sends,1);
});
test("rejected or uncertain SMTP never creates an IMAP copy",async()=>{
 for(const send of [async()=>({accepted:[]}),async()=>{throw Error("infra detail")} ]){
  const result=await deliverWithSentCopy(input,{send,archive:async()=>assert.fail("not accepted"),classify});
  assert.equal(result.state,"uncertain");
  assert.doesNotMatch(result.reason,/infra detail/);
 }
});
test("uses a stable bounded envelope scan if both search forms fail",async()=>{
 const f=mail({search:async()=>false});
 f.client.status=async()=>({messages:2,uidNext:30,uidValidity:1n});
 f.client.fetch=async function*(range,query,opt){
  assert.equal(range,"1:2");assert.deepEqual(query,{envelope:true});assert.equal(opt.uid,false);
  yield {envelope:{messageId:"other"}};yield {envelope:{messageId:messageId.slice(1,-1)}};
 };
 assert.equal((await archiveAcceptedCopy(f.client,input)).state,"already_present");
 f.client.fetch=async function*(){yield {envelope:{messageId:"unrelated"}}};
 assert.equal((await archiveAcceptedCopy(f.client,input)).reason,"duplicate_check_unavailable");
 assert.ok(!f.calls.some(x=>x[0]==="append"));
});
test("archiving targets the trusted Sent path from the mailbox history check",async()=>{
 let folder="";
 const result=await checkHistory({
  mailboxOpen:async()=>{},
  list:async()=>[{specialUse:"\\Sent",path:"INBOX.Enviados"}],
  search:async()=>[],
 },"recipient.invalid",classify,p=>{folder=p});
 assert.equal(result.state,"clear");assert.equal(folder,"INBOX.Enviados");
});
test("Nodemailer composes a raw MIME message locally with a stable Message-ID",async()=>{
 const t=nodemailer.createTransport({streamTransport:true,buffer:true,newline:"windows"});
 const rendered=await t.sendMail({from:"noreply@example.invalid",to:recipient,subject:"Teste da cópia",text:"Mensagem sem envio durante o teste.",messageId,date,disableFileAccess:true,disableUrlAccess:true});
 assert.ok(Buffer.isBuffer(rendered.message));const raw=rendered.message.toString();
 assert.ok(raw.includes("Message-ID: "+messageId+"\r\n"));
 assert.ok(raw.includes("\r\n\r\nMensagem sem envio durante o teste."));
 assert.ok(!/(^|[^\r])\n/.test(raw));
});
test("production flow keeps deduplication before send and archive failure separate from acceptance",async()=>{
 const src=await fs.readFile(new URL("../app/api/cron/prospect-agent/route.ts",import.meta.url),"utf8");
 assert.ok(src.includes('if(process.env.EY_PROSPECT_SEND_DISABLED==="1")')&&src.indexOf('if(process.env.EY_PROSPECT_SEND_DISABLED==="1")')<src.indexOf("const outcome=await sendFirstContact(m,stored)"));
 assert.ok(src.includes('writeSnapshot([{date,state:"claimed",brand:r.brand,rowId,recoveryAttempts}]')&&src.indexOf('writeSnapshot([{date,state:"claimed",brand:r.brand,rowId,recoveryAttempts}]')<src.indexOf("const outcome=await sendFirstContact(m,stored)"));
 assert.ok(src.includes("if(qualify||!r.row||!r.message)return;")&&src.includes("!hasEmailConsent(stored)")&&!src.includes('dispatch(r,"em revisão")'));
 assert.match(src,/sentCopies\[outcome\.sentCopy\.state\]\+\+/);
 assert.match(src,/Cópia em Enviados não confirmada\. Não reenviar\./);
});
