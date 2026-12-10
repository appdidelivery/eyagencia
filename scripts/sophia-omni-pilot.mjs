// Isolated single-scene pilot. Never imported by cron or production routes.
// Run dry: node scripts/sophia-omni-pilot.mjs
// Run live only after confirming credit eligibility and account-wide remaining budget.
// Required env: SOPHIA_GEMINI_API_KEY, SOPHIA_PILOT_CREDIT_CENTS,
// SOPHIA_PILOT_REMAINING_CENTS, SOPHIA_PILOT_APPROVAL=luiza-acai-01.
// Run on one trusted persistent workstation; no automatic retries.
import { mkdir, open, readdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

export const model = 'gemini-omni-1.2-flash';
export const job = 'luiza-acai-01';
export const reserveCents = 800; // conservative planning reservation, not a provider hard cap
export const monthlyCents = 4000;
export const payload = {
  model,
  input: 'Vídeo publicitário fotorrealista. Uma atendente fictícia em uma loja genérica de açaí prepara um copo com morangos, banana e granola. Aproximação suave da câmera, iluminação natural. Fala exatamente em português brasileiro: "Tem novidade chegando! Luíza Açaí e Velo Delivery, uma parceria cheia de sabor." Voz natural e som ambiente discreto. Sem logos, sem textos na tela, sem preços, sem promoções. Não represente o estabelecimento real.',
  response_format: {type:'video', aspect_ratio:'9:16', resolution:'720p', duration:'8s'},
  background:false, store:false, stream:false
};
export function budget(env, priorCents=0) {
  const cents = key => {
    const raw=env[key];
    return typeof raw==='string' && /^\d+$/.test(raw) ? Number(raw) : NaN;
  };
  const credit=cents('SOPHIA_PILOT_CREDIT_CENTS');
  const remaining=cents('SOPHIA_PILOT_REMAINING_CENTS');
  if(env.SOPHIA_PILOT_APPROVAL!==job || !env.SOPHIA_GEMINI_API_KEY) return false;
  return [credit,remaining,priorCents].every(Number.isSafeInteger)
    && priorCents>=0 && credit>=reserveCents && remaining>=reserveCents
    && priorCents+reserveCents<=monthlyCents;
}
export function extractMp4(body) {
  if(body?.status!=='completed') throw Error('Interaction not completed; reconcile manually.');
  const videos=(body.steps||[]).filter(s=>s.type==='model_output')
    .flatMap(s=>s.content||[]).filter(c=>c.type==='video'&&c.mime_type==='video/mp4');
  if(videos.length!==1 || typeof videos[0].data!=='string' || videos[0].data.length>90_000_000)
    throw Error('Expected exactly one inline MP4.');
  const bytes=Buffer.from(videos[0].data,'base64');
  if(bytes.length<16 || bytes.subarray(4,8).toString()!=='ftyp') throw Error('Invalid MP4 header.');
  return bytes;
}
export async function pilot({env=process.env,root=join(homedir(),'.sophia-omni-pilot'),fetcher=fetch,live=false}={}) {
  if(!live) return {execute:false,job,reserveCents,payload};
  if(!budget(env)) throw Error('Missing confirmed eligible credit, budget, approval or API key.');
  const month=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).format(new Date());
  const dir=join(root,month);
  await mkdir(dir,{recursive:true,mode:0o700});
  const lock=await open(join(dir,'pilot.lock'),'wx',0o600);
  try {
    const names=(await readdir(dir)).filter(n=>n.endsWith('.reservation.json'));
    let prior=0;
    for(const name of names) {
      const row=JSON.parse(await readFile(join(dir,name),'utf8'));
      if(!Number.isSafeInteger(row.reserveCents)||row.reserveCents<=0) throw Error('Invalid ledger.');
      prior+=row.reserveCents;
    }
    if(!budget(env,prior)) throw Error('Budget exhausted.');
    // Retain reservation even if timeout, HTTP error, or invalid response.
    await writeFile(join(dir,job+'.reservation.json'),JSON.stringify({job,reserveCents,created:new Date().toISOString()}),{flag:'wx',mode:0o600});
    const response=await fetcher('https://generativelanguage.googleapis.com/v1beta/interactions',{
      method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.SOPHIA_GEMINI_API_KEY},
      body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(600_000)
    });
    if(!response.ok) throw Error('Google HTTP '+response.status+'; no automatic retry.');
    const result=await response.json();
    const bytes=extractMp4(result);
    const output=join(dir,job+'.mp4');
    await writeFile(output,bytes,{flag:'wx',mode:0o600});
    await writeFile(join(dir,job+'.receipt.json'),JSON.stringify({id:result.id,status:result.status,usage:result.usage,bytes:bytes.length}),{flag:'wx',mode:0o600});
    return {execute:true,output,bytes:bytes.length,qaRequired:true};
  } finally {
    await lock.close();
    // Single pilot per month by design: keep the lock to prevent duplicate attempts.
  }
}
export function selfTest() {
  const env={SOPHIA_GEMINI_API_KEY:'fake',SOPHIA_PILOT_APPROVAL:job,SOPHIA_PILOT_CREDIT_CENTS:'800',SOPHIA_PILOT_REMAINING_CENTS:'800'};
  assert.equal(budget(env),true);
  assert.equal(budget({},0),false);
  assert.equal(budget(env,3300),false);
  assert.equal(budget({...env,SOPHIA_PILOT_CREDIT_CENTS:'799'}),false);
  assert.equal(budget({...env,SOPHIA_PILOT_APPROVAL:'other'}),false);
  assert.equal(payload.response_format.duration,'8s');
  const bytes=Buffer.from('00000020667479706d70343200000000','hex');
  assert.deepEqual(extractMp4({status:'completed',steps:[{type:'model_output',content:[{type:'video',mime_type:'video/mp4',data:bytes.toString('base64')}]}]}),bytes);
  assert.throws(()=>extractMp4({status:'failed'}));
  assert.throws(()=>extractMp4({status:'completed',steps:[]}));
  return '9 offline assertions passed';
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try {console.log(process.argv.includes('--self-test')?selfTest():JSON.stringify(await pilot({live:process.argv.includes('--live')}),null,2));}
  catch(error){console.error(error instanceof Error ? error.message : 'Pilot failed');process.exitCode=1;}
}
