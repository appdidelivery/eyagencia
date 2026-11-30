// Gemini TTS contract derived from the successful Google AI Studio export.
export const PODCAST_MODEL='gemini-3.8-flash-tts'
export const PODCAST_VOICES=Object.freeze(['Fola','Rami'])
export const PILOT_TURNS=Object.freeze([
 'Olá! Seja bem-vindo ao Porção de Fé, sua dose diária de esperança.',
 'Hoje queremos refletir sobre um ensinamento de Jesus: viver um dia de cada vez.',
 'Quantas vezes perdemos a paz de hoje por causa das preocupações de amanhã?',
 'A fé não significa ignorar nossas responsabilidades, mas caminhar com confiança enquanto fazemos a nossa parte.',
 'Que Deus abençoe sua família, renove suas forças e ilumine suas decisões.',
 'Compartilhe esta mensagem com alguém especial. E até a nossa próxima Porção de Fé!'
])
const endpoint='https://generativelanguage.googleapis.com/v1beta/models/'+PODCAST_MODEL
const maxBytes=12*1024*1024
export function preparePodcast(turns){
 if(!Array.isArray(turns)||turns.length<2||turns.length>24||turns.some(t=>typeof t!=='string'||!t.trim())||turns.join('').length>3000)throw Error('invalid-script')
 const speakers=['Speaker 1','Speaker 2']
 return {contents:[{role:'user',parts:turns.map((text,i)=>({text,speechMetadata:{speaker:speakers[i%2]}}))}],generationConfig:{temperature:1,responseModalities:['AUDIO'],speechConfig:{multiSpeakerVoiceConfig:{mode:'VERBATIM',speakerVoiceConfigs:speakers.map((speaker,i)=>({speaker,voiceConfig:{prebuiltVoiceConfig:{voiceName:PODCAST_VOICES[i]}}}))}}}}
}
export function pcmToWav(pcm,rate=24000,bits=16){
 if(!Buffer.isBuffer(pcm)||!pcm.length||pcm.length>maxBytes||pcm.length%2||bits!==16||!Number.isInteger(rate)||rate<8000||rate>48000)throw Error('invalid-pcm')
 const h=Buffer.alloc(44)
 h.write('RIFF',0);h.writeUInt32LE(36+pcm.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40)
 return Buffer.concat([h,pcm])
}
export function decodePodcastEvents(events){
 if(!Array.isArray(events))throw Error('invalid-response')
 const chunks=[];let size=0;let mime='';let finished=false
 for(const e of events){
  if(e?.error)throw Error('tts-stream-error')
  const c=e?.candidates?.[0]
  if(c?.finishReason&&c.finishReason!=='STOP')throw Error('tts-incomplete')
  if(c?.finishReason==='STOP')finished=true
  for(const part of c?.content?.parts||[]){
   const d=part.inlineData
   if(!d?.data)continue
   if(typeof d.data!=='string'||!d.mimeType||mime&&mime!==d.mimeType)throw Error('invalid-audio-format')
   mime=d.mimeType;const buf=Buffer.from(d.data,'base64');size+=buf.length
   if(size>maxBytes)throw Error('audio-too-large')
   chunks.push(buf)
  }
 }
 if(!finished||!size)throw Error('tts-incomplete')
 const data=Buffer.concat(chunks)
 if(/^audio\/(wav|x-wav)(;|$)/i.test(mime)){
  if(data.length<44||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WAVE'||data.readUInt32LE(4)+8!==data.length)throw Error('invalid-wav')
  return data
 }
 if(!/^audio\/(L16|pcm|raw)(;|$)/i.test(mime))throw Error('unsupported-audio-format')
 const rate=Number(/(?:^|;)\s*rate=(\d+)/i.exec(mime)?.[1]||24000)
 return pcmToWav(data,rate)
}
export function parseSse(text){
 return text.split(/\r?\n\r?\n/).flatMap(block=>{
  const data=block.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trim()).join('\n')
  return data&&data!=='[DONE]'?[JSON.parse(data)]:[]
 })
}
export async function discoverPodcast({apiKey,fetcher=fetch}={}){
 if(!apiKey)return {configured:false,available:false}
 try{
  const r=await fetcher(endpoint,{method:'GET',headers:{'x-goog-api-key':apiKey},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})
  return {configured:true,available:r.ok,status:r.status}
 }catch{return {configured:true,available:false,error:'metadata-unavailable'}}
}
export async function generatePodcast({apiKey,turns,permit=false,fetcher=fetch}={}){
 if(!permit||!apiKey)throw Error('generation-not-authorized')
 const body=preparePodcast(turns)
 let r
 try{r=await fetcher(endpoint+':streamGenerateContent?alt=sse',{method:'POST',headers:{'x-goog-api-key':apiKey,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(120000)})}
 catch{throw Error('tts-transport-failed')}
 if(!r.ok)throw Error('tts-http-'+r.status)
 if(!r.body)throw Error('tts-empty-response')
 const reader=r.body.getReader();const decoder=new TextDecoder();let content='';let bytes=0
 try{
  while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>20*1024*1024){await reader.cancel();throw Error('response-too-large')}content+=decoder.decode(value,{stream:true})}
  content+=decoder.decode()
 }finally{reader.releaseLock()}
 return decodePodcastEvents(parseSse(content))
}
