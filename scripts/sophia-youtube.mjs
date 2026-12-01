import {createCipheriv,createDecipheriv,createHash,randomBytes,timingSafeEqual} from 'node:crypto'
export const YT_SCOPES=['https://www.googleapis.com/auth/youtube.readonly','https://www.googleapis.com/auth/youtube.upload']
export const PILOT_CHANNEL='UCsweScdfz8xYj9wuzJ6ieVg'
export const EYAGENCIA_CHANNEL='UCXuBE9RP3H6UU1SGZ1114IA'
export const VELO_CHANNEL='UC957BHBNBgD0cHyH7UmffsA'
export const CURTINDO_CHANNEL='UCYBYuTodNFSUCPN2koaY6xw'
export const OAUTH_ORIGIN='https://eyagencia-git-feat-sophia-podcast-gemini-tts-velo-delivery.vercel.app'
export const REDIRECT_URI=OAUTH_ORIGIN+'/api/sophia/youtube/callback'
export function oauthSettings(env=process.env){
 const clientId=env.SOPHIA_YOUTUBE_CLIENT_ID||env.GOOGLE_GBP_CLIENT_ID
 const clientSecret=env.SOPHIA_YOUTUBE_CLIENT_SECRET||env.GOOGLE_GBP_CLIENT_SECRET
 const key=env.SOPHIA_YOUTUBE_ENCRYPTION_KEY
 if(env.VERCEL_ENV!=='preview'||!clientId?.startsWith('319172706160-')||!clientId.endsWith('.apps.googleusercontent.com')||!clientSecret||!key||! /^[0-9a-f]{64}$/i.test(key))return null
 return {clientId,clientSecret,key}
}
export function seal(value,key){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv)
 const data=Buffer.concat([c.update(JSON.stringify(value),'utf8'),c.final()])
 return [iv,c.getAuthTag(),data].map(b=>b.toString('base64url')).join('.')
}
export function unseal(value,key){
 const [iv,tag,data]=value.split('.').map(s=>Buffer.from(s,'base64url'))
 const d=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv);d.setAuthTag(tag)
 return JSON.parse(Buffer.concat([d.update(data),d.final()]).toString('utf8'))
}
export function newAuthorization(settings,brand='porcao-de-fe'){
 if(!['porcao-de-fe','eyagencia','velo-delivery','curtindo-brasil'].includes(brand))throw Error('unknown-brand')
 const state=randomBytes(32).toString('base64url'),verifier=randomBytes(48).toString('base64url')
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth')
 url.search=new URLSearchParams({client_id:settings.clientId,redirect_uri:REDIRECT_URI,response_type:'code',scope:YT_SCOPES.join(' '),access_type:'offline',prompt:'consent select_account',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}).toString()
 return {url:url.toString(),cookie:seal({state,verifier,brand,expires:Date.now()+600000},settings.key)}
}
export function validateState(cookie,state,key){
 const payload=unseal(cookie,key)
 if(typeof state!=='string'||typeof payload.state!=='string'||Date.now()>payload.expires)throw Error('invalid-state')
 const a=Buffer.from(state),b=Buffer.from(payload.state)
 if(a.length!==b.length||!timingSafeEqual(a,b))throw Error('invalid-state')
 return payload.verifier
}
async function tokenRequest(settings,params,fetcher=fetch){
 const r=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:settings.clientId,client_secret:settings.clientSecret,...params}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(!r.ok)throw Error('oauth-token-rejected')
 const t=await r.json();if(!t.access_token)throw Error('oauth-token-missing')
 return t
}
export async function exchange(settings,code,verifier,fetcher=fetch){
 const t=await tokenRequest(settings,{grant_type:'authorization_code',code,redirect_uri:REDIRECT_URI,code_verifier:verifier},fetcher)
 if(!YT_SCOPES.every(s=>String(t.scope||'').split(' ').includes(s)))throw Error('missing-required-scopes')
 if(!t.refresh_token)throw Error('missing-refresh-token')
 return t
}
export async function refresh(settings,refreshToken,fetcher=fetch){
 return tokenRequest(settings,{grant_type:'refresh_token',refresh_token:refreshToken},fetcher)
}
export async function verifyChannel(accessToken,fetcher=fetch,expectedChannel=PILOT_CHANNEL){
 if(![PILOT_CHANNEL,EYAGENCIA_CHANNEL,VELO_CHANNEL,CURTINDO_CHANNEL].includes(expectedChannel))throw Error('unknown-channel')
 const r=await fetcher('https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true',{headers:{Authorization:'Bearer '+accessToken},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(!r.ok)throw Error('channel-read-failed')
 const j=await r.json();const items=j.items||[]
 if(items.length===0)throw Error('no-youtube-channel')
 if(items.length!==1)throw Error('ambiguous-youtube-channel')
 if(items[0].id!==expectedChannel)throw Error('wrong-channel')
 return {id:items[0].id,title:String(items[0].snippet?.title||'Porção de Fé')}
}
export async function uploadPilot({accessToken,media,permit=false,fetcher=fetch}){
 if(!permit||!Buffer.isBuffer(media)||media.length<16||media.length>24*1024*1024||media.toString('ascii',4,8)!=='ftyp')throw Error('invalid-or-unapproved-media')
 await verifyChannel(accessToken,fetcher)
 const init=await fetcher('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',{method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json','X-Upload-Content-Type':'video/mp4','X-Upload-Content-Length':String(media.length)},body:JSON.stringify({snippet:{title:'Entregue suas preocupações a Deus | Porção de Fé #001',description:'Uma breve reflexão sobre Mateus 6. Porção de Fé — Uma dose diária de esperança. Narração produzida com inteligência artificial.',categoryId:'22',defaultLanguage:'pt-BR'},status:{privacyStatus:'public',selfDeclaredMadeForKids:false,containsSyntheticMedia:true}}),redirect:'error',signal:AbortSignal.timeout(20000)})
 if(!init.ok)throw Error('upload-init-failed')
 const location=new URL(init.headers.get('location')||'')
 if(location.protocol!=='https:'||location.hostname!=='www.googleapis.com'||!location.pathname.startsWith('/upload/youtube/v3/videos'))throw Error('invalid-upload-session')
 const r=await fetcher(location.toString(),{method:'PUT',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'video/mp4','Content-Length':String(media.length),'Content-Range':'bytes 0-'+(media.length-1)+'/'+media.length},body:media,redirect:'error',signal:AbortSignal.timeout(90000)})
 if(!r.ok)throw Error('upload-verification-required')
 const result=await r.json()
 if(!/^[A-Za-z0-9_-]{11}$/.test(result.id||''))throw Error('upload-id-missing')
 return {id:result.id,privacyStatus:result.status?.privacyStatus||'unknown',url:'https://www.youtube.com/watch?v='+result.id}
}
