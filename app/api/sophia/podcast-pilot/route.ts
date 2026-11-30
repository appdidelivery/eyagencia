import {NextRequest, NextResponse} from 'next/server'
import {timingSafeEqual} from 'node:crypto'
import {writeClient} from '../../../../sanity/lib/writeClient'
import {PODCAST_MODEL,PODCAST_VOICES,PILOT_TURNS,discoverPodcast,generatePodcast} from '../../../../scripts/sophia-podcast-tts.mjs'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=180
const id='sophia-podcast-pilot-porcao-de-fe-20261130'
const headers={'Cache-Control':'no-store'}
function authorized(request:NextRequest){
 const secret=process.env.SOPHIA_PODCAST_PILOT_SECRET
 if(!secret||secret.length<32||process.env.VERCEL_ENV!=='preview')return false
 const expected=Buffer.from('Bearer '+secret)
 const received=Buffer.from(request.headers.get('authorization')||'')
 return expected.length===received.length&&timingSafeEqual(expected,received)
}
export async function GET(request:NextRequest){
 if(!authorized(request))return NextResponse.json({ok:false},{status:401,headers})
 const availability=await discoverPodcast({apiKey:process.env.SOPHIA_GEMINI_API_KEY})
 return NextResponse.json({model:PODCAST_MODEL,voices:PODCAST_VOICES,availability,enabled:process.env.SOPHIA_PODCAST_PILOT_ENABLED==='true'},{headers})
}
export async function POST(request:NextRequest){
 if(!authorized(request))return NextResponse.json({ok:false},{status:401,headers})
 if(process.env.SOPHIA_PODCAST_PILOT_ENABLED!=='true'||!process.env.SOPHIA_GEMINI_API_KEY||!process.env.SANITY_API_WRITE_TOKEN)
  return NextResponse.json({ok:false,status:'disabled-or-credentials-missing'},{status:403,headers})
 try{
  await writeClient.create({_id:id,_type:'sophiaPodcastPilot',brand:'porcao-de-fe',title:'Entregue suas preocupações a Deus',status:'reserved',createdAt:new Date().toISOString(),model:PODCAST_MODEL})
 }catch{return NextResponse.json({ok:false,status:'already-reserved-or-storage-error'},{status:409,headers})}
 try{
  const wav=await generatePodcast({apiKey:process.env.SOPHIA_GEMINI_API_KEY,turns:PILOT_TURNS,permit:true})
  const asset=await writeClient.assets.upload('file',wav,{filename:'porcao-de-fe-piloto.wav',contentType:'audio/wav'})
  await writeClient.patch(id).set({status:'generated-review-required',audioAssetId:asset._id,finishedAt:new Date().toISOString(),byteLength:wav.length}).commit()
  return NextResponse.json({ok:true,status:'generated-review-required',assetId:asset._id,audioUrl:asset.url},{headers})
 }catch{
  await writeClient.patch(id).set({status:'manual-verification-required',finishedAt:new Date().toISOString()}).commit().catch(()=>{})
  return NextResponse.json({ok:false,status:'manual-verification-required'},{status:502,headers})
 }
}
