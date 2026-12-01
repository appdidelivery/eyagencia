import {NextRequest,NextResponse} from 'next/server'
import {createHash} from 'node:crypto'
import {writeClient} from '../../../../sanity/lib/writeClient'
import {oauthSettings,seal,unseal,refresh,uploadPilot,PILOT_CHANNEL,OAUTH_ORIGIN} from '../../../../scripts/sophia-youtube.mjs'
export const CONNECTION='sophia-youtube-preview-porcao-de-fe'
export const PUBLICATION='sophia-youtube-porcao-de-fe-001'
export const SESSION='sophia_yt_session'
export const STATE='sophia_yt_state'
export const PILOT_HASH='62e4025b3cea0390c7caddc3ace24a1e27b4d9c58dd4171d528d6022c224e26c'
export const root=OAUTH_ORIGIN+'/api/sophia/youtube'
export const cookieOptions={httpOnly:true,secure:true,sameSite:'lax' as const,path:'/api/sophia/youtube',maxAge:600}
export function page(body:string,status=200,brand='Porção de Fé'){
 return new NextResponse('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sophia | YouTube</title><body style="font:18px system-ui;max-width:680px;margin:40px auto;padding:24px;color:#18332b"><h1>Sophia · '+brand+'</h1>'+body+'</body></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}})
}
export function session(request:NextRequest){
 const settings=oauthSettings()
 if(!settings)return null
 try{
  const data=unseal(request.cookies.get(SESSION)?.value||'',settings.key)
  return data.channel===PILOT_CHANNEL&&data.expires>Date.now()?settings:null
 }catch{return null}
}
export async function publishApproved(media:Buffer){
 const settings=oauthSettings()
 if(!settings||process.env.SOPHIA_YOUTUBE_PILOT_ENABLED!=='true')return {status:'disabled'}
 if(createHash('sha256').update(media).digest('hex')!==PILOT_HASH)return {status:'wrong-pilot-file'}
 const doc=await writeClient.fetch<{encryptedRefresh?:string;channelId?:string}|null>('*[_id==$id][0]{encryptedRefresh,channelId}',{id:CONNECTION})
 if(!doc?.encryptedRefresh||doc.channelId!==PILOT_CHANNEL)return {status:'not-connected'}
 const data=unseal(doc.encryptedRefresh,settings.key)
 if(data.channel!==PILOT_CHANNEL||!data.refreshToken)return {status:'not-connected'}
 const token=await refresh(settings,data.refreshToken)
 try{await writeClient.create({_id:PUBLICATION,_type:'sophiaYoutubePublication',status:'reserved',channelId:PILOT_CHANNEL,sha256:PILOT_HASH,createdAt:new Date().toISOString()})}
 catch{return {status:'already-reserved-check-status'}}
 try{
  const result=await uploadPilot({accessToken:token.access_token,media,permit:true})
  await writeClient.patch(PUBLICATION).set({...result,status:'uploaded',finishedAt:new Date().toISOString()}).commit()
  return {status:'uploaded',...result}
 }catch{
  await writeClient.patch(PUBLICATION).set({status:'manual-verification-required'}).commit().catch(()=>{})
  return {status:'manual-verification-required'}
 }
}
export async function approvedAsset(){
 const raw=process.env.SOPHIA_YOUTUBE_PILOT_ASSET_URL
 if(!raw)return null
 const u=new URL(raw)
 const prefix='/files/'+process.env.NEXT_PUBLIC_SANITY_PROJECT_ID+'/'+process.env.NEXT_PUBLIC_SANITY_DATASET+'/'
 if(u.protocol!=='https:'||u.hostname!=='cdn.sanity.io'||!u.pathname.startsWith(prefix)||!u.pathname.endsWith('.mp4'))throw Error('invalid-approved-asset')
 const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(20000)})
 if(!r.ok||Number(r.headers.get('content-length'))>4*1024*1024||!r.body)throw Error('asset-unavailable')
 const reader=r.body.getReader();const parts:Buffer[]=[];let n=0
 try{while(true){const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>4*1024*1024){await reader.cancel();throw Error('asset-too-large')}parts.push(Buffer.from(value))}}finally{reader.releaseLock()}
 return Buffer.concat(parts)
}
