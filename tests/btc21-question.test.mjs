import assert from "node:assert/strict";
import { test } from "node:test";
import { BTC21_ORIGIN, makeBtc21Handler, makeBtc21Quota } from "../app/lib/btc21-question.ts";

const valid = {nome:"Aluno",email:"aluno@example.test",pergunta:"Como funciona a emissão?",modulo:"3",website:""};
const req = (input=valid, overrides={}) => new Request("https://www.eyagencia.com.br/api/btc21/pergunta",{
  method:"POST", body:JSON.stringify(input), headers:{origin:BTC21_ORIGIN,"content-type":"application/json",...overrides}
});
function mockHandler(override={}){
  const seen=[];
  const h=makeBtc21Handler({
    production:()=>true,consume:async()=>"ok",deliver:async(q)=>seen.push(q),...override
  });
  return {seen,...h};
}

test("only the live site can preflight and send; existing classroom addresses are not logged",async()=>{
  const h=mockHandler();
  const allow=h.OPTIONS(new Request("https://www.eyagencia.com.br",{method:"OPTIONS",headers:{origin:BTC21_ORIGIN,"access-control-request-method":"POST"}}));
  assert.equal(allow.status,204);assert.equal(allow.headers.get("access-control-allow-origin"),BTC21_ORIGIN);
  const rejected=await h.POST(req(valid,{origin:"https://unknown.example"}));
  assert.equal(rejected.status,403);assert.equal(rejected.headers.get("access-control-allow-origin"),null);
  const ok=await h.POST(req());
  assert.equal(ok.status,200);assert.deepEqual(await ok.json(),{ok:true});
  assert.deepEqual(h.seen,[{nome:"Aluno",email:"aluno@example.test",pergunta:"Como funciona a emissão?",modulo:"3"}]);
});

test("data format, field limits, header safety, and server-side body cap fail closed",async()=>{
  const h=mockHandler();
  assert.equal((await h.POST(req(valid,{"content-type":"text/plain"}))).status,415);
  for(const invalid of [{...valid,email:"fake@test.abc\r\nBcc: outsider@test.abc"},{...valid,pergunta:"não"},{...valid,nome:"A\nB"},{...valid,pergunta:"a".repeat(1201)},{...valid,modulo:"8"},{...valid,modulo:"final\nBcc: não"}]) {
    assert.equal((await h.POST(req(invalid))).status,400);
  }
  assert.equal((await h.POST(req({...valid,pergunta:"a".repeat(9000)}))).status,413);
  assert.equal(h.seen.length,0);
});

test("preview, honeypot, and rate-limited requests never deliver",async()=>{
  assert.equal((await mockHandler({production:()=>false}).POST(req())).status,503);
  let calls=0;
  const h=mockHandler({consume:async()=>{calls++;return "limited"}});
  assert.equal((await h.POST(req({...valid,website:"filled"}))).status,200);
  assert.equal(calls,0);
  const limited=await h.POST(req());
  assert.equal(limited.status,429);assert.equal(limited.headers.get("retry-after"),"3600");
  assert.equal(h.seen.length,0);
});

test("unknown delivery or quota failure does not falsely acknowledge receipt",async()=>{
  for(const kind of ["deliver","consume"]){
    const r=await mockHandler({[kind]:async()=>{throw new Error("secret@example.test")}}).POST(req());
    assert.equal(r.status,503);
    assert.deepEqual(await r.json(),{ok:false,error:"indisponivel"});
  }
});

function infra(){
  let current=null, seq=0;
  const fake=async(url, opts)=>{
    if(String(url).includes("/query/"))return Response.json({result:current});
    assert.match(String(url),/[?&]visibility=sync/);
    const [mutation]=JSON.parse(opts.body).mutations;
    if(mutation.create) {
      if(current)return Response.json({}, {status:409});
      current={...mutation.create,_rev:"r"+(++seq)};
    }else{
      if(mutation.patch.ifRevisionID!==current?._rev)return Response.json({}, {status:409});
      current={...current,...mutation.patch.set,_rev:"r"+(++seq)};
    }
    return Response.json({});
  };
  return {fake,read:()=>current};
}
const env = {NEXT_PUBLIC_SANITY_PROJECT_ID:"sample123",NEXT_PUBLIC_SANITY_DATASET:"testing",SANITY_API_WRITE_TOKEN:"fixture-in-memory-only"};
test("atomic revision check prevents a cold-instance race; IPv6 subnets share a shard, and the next hour resets",async()=>{
  const s=infra();let now=3_600_000;
  const q1=makeBtc21Quota(env,s.fake,()=>now),q2=makeBtc21Quota(env,s.fake,()=>now);
  assert.deepEqual(await Promise.all([q1("2001:db8:1:2::1"),q2("2001:0db8:0001:0002:1111::4")]),["ok","ok"]);
  assert.equal(await q1("2001:db8:1:2::3"),"ok");
  assert.equal(await q2("2001:db8:1:2::4"),"limited");
  assert.equal(s.read().count,3);
  assert.equal(JSON.stringify(s.read()).includes("2001"),false);
  now+=3_600_000;
  assert.equal(await q2("2001:db8:1:2::3"),"ok");
  assert.equal(s.read().count,1);
});

test("distributed quotas are capped globally even when clients use distinct IPs",async()=>{
  const s=infra(); const q=makeBtc21Quota(env,s.fake,()=>3_600_000);
  let allowed=0;
  for(let i=1;i<=16;i++)if(await q("198.51.100."+i)==="ok") allowed++;
  assert.equal(allowed,12);
  assert.equal(s.read().count,12);
});

test("unavailable credentials or bad upstream data stop before SMTP",async()=>{
  await assert.rejects(makeBtc21Quota({},async()=>{throw new Error("must not call")})("198.51.100.2"), /config/);
  await assert.rejects(makeBtc21Quota(env,async()=>Response.json({result:{count:1}}))("198.51.100.2"), /bad_counter/);
});
