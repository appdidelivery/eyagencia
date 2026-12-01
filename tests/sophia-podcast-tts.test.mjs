import test from 'node:test'
import assert from 'node:assert/strict'
import {preparePodcast,decodePodcastEvents,generatePodcast,discoverPodcast,parseSse,PILOT_TURNS} from '../scripts/sophia-podcast-tts.mjs'
const event={candidates:[{content:{parts:[{inlineData:{mimeType:'audio/L16;rate=24000',data:Buffer.from([0,0,1,0]).toString('base64')}}]},finishReason:'STOP'}]}
test('exported dialogue uses exact two speakers and verbatim mode',()=>{
 const p=preparePodcast(PILOT_TURNS)
 assert.deepEqual(p.contents[0].parts.map(x=>x.speechMetadata.speaker),['Speaker 1','Speaker 2','Speaker 1','Speaker 2','Speaker 1','Speaker 2'])
 assert.equal(p.generationConfig.speechConfig.multiSpeakerVoiceConfig.mode,'VERBATIM')
 assert.deepEqual(p.generationConfig.speechConfig.multiSpeakerVoiceConfig.speakerVoiceConfigs.map(x=>x.voiceConfig.prebuiltVoiceConfig.voiceName),['Fola','Rami'])
 assert.throws(()=>preparePodcast(['a','b'.repeat(3001)]))
})
test('PCM stream becomes a valid WAV and truncated responses fail closed',()=>{
 const w=decodePodcastEvents([event])
 assert.equal(w.toString('ascii',0,4),'RIFF');assert.equal(w.readUInt32LE(24),24000);assert.equal(w.readUInt32LE(40),4)
 assert.throws(()=>decodePodcastEvents([{candidates:[{finishReason:'OTHER'}]}]),/incomplete/)
 assert.deepEqual(parseSse('data: '+JSON.stringify(event)+'\n\n'),[event])
})
test('generation requires permission and uses server-only key header',async()=>{
 let calls=0
 const fetcher=async(url,options)=>{
  calls++;assert.ok(!url.includes('fake-secret'));assert.equal(options.headers['x-goog-api-key'],'fake-secret');assert.equal(options.method,'POST')
  return new Response('data: '+JSON.stringify(event)+'\n\n')
 }
 await assert.rejects(generatePodcast({apiKey:'fake-secret',turns:PILOT_TURNS,fetcher}),/not-authorized/)
 assert.equal(calls,0)
 const wav=await generatePodcast({apiKey:'fake-secret',turns:PILOT_TURNS,permit:true,fetcher})
 assert.equal(wav.length,48);assert.equal(calls,1)
})
test('discovery is GET only and errors do not expose credentials',async()=>{
 const r=await discoverPodcast({apiKey:'fake-secret',fetcher:async(url,options)=>{assert.equal(options.method,'GET');assert.ok(!url.includes('fake-secret'));return {ok:true,status:200}}})
 assert.equal(r.available,true)
 assert.equal((await discoverPodcast({apiKey:'fake-secret',fetcher:async()=>{throw Error('fake-secret')}})).error,'metadata-unavailable')
})
