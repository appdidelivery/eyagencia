import {createHash,createHmac,createCipheriv,createDecipheriv,randomBytes,timingSafeEqual} from 'node:crypto'
import {cookies} from 'next/headers'
import {NextResponse} from 'next/server'
import {getCrmUser} from './crm-google-session'
import {googleClientId,googleClientSecret,GOOGLE_REPUTATION_REDIRECT_URI,reusableGoogleBusinessGrant} from './reputation-google-session'
import {isBrand,isSocialBrand,isChannel,discoverBinding,discoverPortfolio,bindingStatus,saveBinding,disconnectBinding,googleJson,youtubeBrands,type Channel} from './social-google-binding'
const origin='https://www.eyagencia.com.br',cookie='__Host-ey_social_oauth'
const opts={httpOnly:true,secure:true,sameSite:'lax' as const,path:'/'}
const result=(status:string)=>NextResponse.redirect(origin+'/admin/social/google?status='+encodeURIComponent(status),303)
const evidenceCookie='__Host-ey_social_diagnostic'
function evidenceSignature(body:string){return createHmac('sha256',googleClientSecret()).update('social-diagnostic-v1:'+body).digest('base64url')}
export async function diagnosticEvidence(sub:string){
 try{
  const value=(await cookies()).get(evidenceCookie)?.value||''
  const [body,sig,...extra]=value.split('.')
  if(!body||!sig||extra.length)return null
  const expected=evidenceSignature(body)
  if(Buffer.byteLength(sig)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))return null
  const data=JSON.parse(Buffer.from(body,'base64url').toString('utf8'))
  if(data.sub!==sub||!isBrand(data.brand)||!isChannel(data.channel)||typeof data.exp!=='number'||data.exp<Date.now())return null
  return {brand:data.brand,channel:data.channel}
 }catch{return null}
}
async function persistPortfolio(matches:Awaited<ReturnType<typeof discoverPortfolio>>,channel:Channel,access:string,refresh:string){
 if(!matches.length)return 'no_matching_profiles'
 let connected=0,blocked=0
 for(const match of matches){
  try{
   const existing=await bindingStatus(match.brand,channel)
   if(existing&&existing.target!==match.target){blocked++;continue}
   if(channel==='gbp')await googleJson('https://mybusiness.googleapis.com/v4/'+match.target+'/localPosts?pageSize=1',access)
   await saveBinding(match.brand,channel,match.target,match.label,refresh)
   connected++
  }catch{blocked++}
 }
 return connected?(blocked?'portfolio_partial':'portfolio_connected'):'portfolio_blocked'
}
// A short-lived encrypted grant allows an administrator to explicitly map the
// authenticated YouTube channel to a portfolio brand without trusting its title.
const pendingCookie='__Host-ey_social_youtube_pending'
const pendingKey=()=>createHash('sha256').update('social-youtube-pending-v1:'+googleClientSecret()).digest()
function sealPending(sub:string,refresh:string){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',pendingKey(),iv)
 cipher.setAAD(Buffer.from(sub))
 return Buffer.concat([iv,cipher.update(JSON.stringify({sub,refresh,exp:Date.now()+600000}),'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64url')
}
async function readPending(sub:string){
 try{
  const v=(await cookies()).get(pendingCookie)?.value
  if(!v||v.length>3900)return null
  const raw=Buffer.from(v,'base64url'),decipher=createDecipheriv('aes-256-gcm',pendingKey(),raw.subarray(0,12))
  decipher.setAAD(Buffer.from(sub));decipher.setAuthTag(raw.subarray(-16))
  const p=JSON.parse(Buffer.concat([decipher.update(raw.subarray(12,-16)),decipher.final()]).toString('utf8'))
  return p.sub===sub&&typeof p.exp==='number'&&p.exp>Date.now()&&typeof p.refresh==='string'?p.refresh as string:null
 }catch{return null}
}
async function youtubeCandidates(token:string){
 const candidates=new Map<string,{target:string;label:string}>()
 const seenPages=new Set<string>()
 let page=''
 for(let i=0;i<5;i++){
  const url=new URL('https://www.googleapis.com/youtube/v3/channels')
  url.search=new URLSearchParams({part:'id,snippet',mine:'true',maxResults:'50',...(page?{pageToken:page}:{})}).toString()
  const data=await googleJson(url.toString(),token)
  const items=Array.isArray(data.items)?data.items:(data.items==null&&data.pageInfo?.totalResults===0?[]:null)
  console.info('[social-youtube] discovery',{page:i+1,items:items?.length??null,total:typeof data.pageInfo?.totalResults==='number'?data.pageInfo.totalResults:null,next:typeof data.nextPageToken==='string'&&Boolean(data.nextPageToken)})
  if(!items)throw Error('youtube_response_invalid')
  for(const item of items){
   if(/^UC[A-Za-z0-9_-]{22}$/.test(item?.id||'')&&typeof item?.snippet?.title==='string')candidates.set(item.id,{target:item.id,label:item.snippet.title})
  }
  if(items.length&&!candidates.size)throw Error('youtube_response_invalid')
  page=typeof data.nextPageToken==='string'?data.nextPageToken:''
  if(!page)return [...candidates.values()]
  if(seenPages.has(page))throw Error('youtube_pagination_incomplete')
  seenPages.add(page)
 }
 throw Error('youtube_pagination_incomplete')
}
async function pendingAccess(refresh:string){
 const res=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:googleClientId(),client_secret:googleClientSecret(),grant_type:'refresh_token',refresh_token:refresh}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!res.ok)throw Error('provider_error')
 const data=await res.json()
 if(typeof data.access_token!=='string')throw Error('provider_error')
 if(typeof data.scope==='string'&&['https://www.googleapis.com/auth/youtube.upload','https://www.googleapis.com/auth/youtube.readonly'].some(s=>!data.scope.split(/\s+/).includes(s)))throw Error('scope_missing')
 return data.access_token as string
}
export async function pendingYoutubeChannels(sub:string){
 try{
  const refresh=await readPending(sub)
  return refresh?await youtubeCandidates(await pendingAccess(refresh)):null
 }catch{return null}
}
export const isSocialState=(state:string|null)=>Boolean(state?.startsWith('social.'))
export async function beginSocialOAuth(request:Request){
 const user=await getCrmUser();if(!user)return NextResponse.redirect(origin+'/admin',303)
 if(process.env.VERCEL_ENV!=='production')return result('production_only')
 const form=await request.formData(),brand=form.get('brand'),channel=form.get('channel')
 if(request.headers.get('origin')!==origin)return result('invalid_origin')
 if(form.get('action')==='confirm_youtube'){
  if(channel!=='youtube'||!isSocialBrand(brand)||form.get('confirm')!=='yes')return result('consent_required')
  if(process.env.SOCIAL_GOOGLE_BINDINGS_ENABLED!=='true')return result('binding_disabled')
  const refresh=await readPending(user.sub)
  if(!refresh)return result('youtube_selection_expired')
  try{
   const candidate=(await youtubeCandidates(await pendingAccess(refresh))).find(x=>x.target===form.get('target'))
   if(!candidate)return result('youtube_selection_expired')
   for(const other of youtubeBrands){
    const existing=await bindingStatus(other,'youtube')
    if(existing&&((other!==brand&&existing.target===candidate.target)||(other===brand&&existing.target!==candidate.target)))return result('youtube_target_conflict')
   }
   await saveBinding(brand,'youtube',candidate.target,candidate.label,refresh)
   ;(await cookies()).set(pendingCookie,'',{...opts,maxAge:0})
   return result('connected')
  }catch{return result('connection_failed')}
 }
 const portfolio=form.get('action')==='portfolio'||form.get('action')==='portfolio_other'
 if(!isChannel(channel)||(!portfolio&&(!isSocialBrand(brand)||(channel==='gbp'&&!isBrand(brand)))))return result('invalid')
 if(form.get('action')==='disconnect'){
  if(form.get('confirm')!=='yes')return result('consent_required')
  if(!isSocialBrand(brand))return result('invalid')
  try{await disconnectBinding(brand,channel);return result('disconnected')}catch{return result('connection_failed')}
 }
 if(form.get('consent')!=='yes')return result('consent_required')
 const diagnostic=!portfolio&&form.get('action')==='diagnostic'
 if(!diagnostic&&process.env.SOCIAL_GOOGLE_BINDINGS_ENABLED!=='true')return result('binding_disabled')
 if(portfolio&&channel==='gbp'&&form.get('action')!=='portfolio_other'){
  // Do not trust a refresh token inherited from a different browser login.
  // Both the still-valid browser access token and refreshed token must
  // independently identify the exact same destination before reusing it.
  let reusable:null|{matches:Awaited<ReturnType<typeof discoverPortfolio>>;access:string;refresh:string}=null
  try{
   const grant=await reusableGoogleBusinessGrant()
   if(grant){
    const [active,renewed]=await Promise.all([discoverPortfolio('gbp',grant.active),discoverPortfolio('gbp',grant.renewed)])
    const matches=renewed.filter(m=>active.some(a=>a.brand===m.brand&&a.target===m.target))
    const pending=[]
    for(const m of matches){if(!await bindingStatus(m.brand,'gbp'))pending.push(m)}
    if(pending.length)reusable={matches:pending,access:grant.renewed,refresh:grant.refresh}
   }
  }catch{/* Fall back to explicit Google consent; do not log token contents. */}
  if(reusable)return result(await persistPortfolio(reusable.matches,'gbp',reusable.access,reusable.refresh))
 }
 const state='social.'+randomBytes(32).toString('base64url'),verifier=randomBytes(48).toString('base64url')
 const jar=await cookies()
 jar.set(cookie,JSON.stringify({state,verifier,brand:portfolio?null:brand,channel,portfolio,diagnostic,sub:user.sub}),{...opts,maxAge:600})
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth')
 url.search=new URLSearchParams({client_id:googleClientId(),redirect_uri:GOOGLE_REPUTATION_REDIRECT_URI,
 response_type:'code',scope:channel==='gbp'?'https://www.googleapis.com/auth/business.manage':'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly',
 access_type:diagnostic?'online':'offline',prompt:'consent select_account',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}).toString()
 return NextResponse.redirect(url,303)
}
export async function finishSocialOAuth(request:Request){
 if(process.env.VERCEL_ENV!=='production')return result('production_only')
 const jar=await cookies(),stored=jar.get(cookie)?.value;jar.set(cookie,'',{...opts,maxAge:0})
 try{
  const user=await getCrmUser(),p=new URL(request.url).searchParams,state=p.get('state'),code=p.get('code')
  if(!stored||!user||!state||!code||p.has('error'))return result('cancelled')
  const s=JSON.parse(stored)
  if(typeof s.state!=='string'||typeof s.verifier!=='string'||s.sub!==user.sub||
  Buffer.byteLength(s.state)!==Buffer.byteLength(state)||!timingSafeEqual(Buffer.from(s.state),Buffer.from(state))||
  !isChannel(s.channel)||(s.portfolio!==true&&(!isSocialBrand(s.brand)||(s.channel==='gbp'&&!isBrand(s.brand)))))return result('invalid')
  const res=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
   headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:googleClientId(),
   client_secret:googleClientSecret(),code,grant_type:'authorization_code',redirect_uri:GOOGLE_REPUTATION_REDIRECT_URI,code_verifier:s.verifier}),
   cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!res.ok)return result('provider_error')
  const data=await res.json()
  if(typeof data.access_token!=='string'||(s.diagnostic!==true&&typeof data.refresh_token!=='string'))return result('offline_access_missing')
  const granted=new Set(String(data.scope||'').split(/\s+/))
  const required=s.channel==='gbp'?['https://www.googleapis.com/auth/business.manage']:['https://www.googleapis.com/auth/youtube.upload','https://www.googleapis.com/auth/youtube.readonly']
  if(required.some(scope=>!granted.has(scope)))return result('scope_missing')
  if(s.portfolio===true){
   if(process.env.SOCIAL_GOOGLE_BINDINGS_ENABLED!=='true')return result('binding_disabled')
   if(s.channel==='youtube'){
    // The Google access token must actually return at least one channel.
    const candidates=await youtubeCandidates(data.access_token)
    if(!candidates.length)return result('youtube_no_channels')
    const sealed=sealPending(user.sub,data.refresh_token)
    if(sealed.length>3900)return result('connection_failed')
    jar.set(pendingCookie,sealed,{...opts,maxAge:600})
    return result('youtube_select')
   }
   const matches=await discoverPortfolio(s.channel,data.access_token)
   return result(await persistPortfolio(matches,s.channel,data.access_token,data.refresh_token))
  }
  const b=await discoverBinding(s.brand,s.channel,data.access_token)
  if(s.channel==='gbp')await googleJson('https://mybusiness.googleapis.com/v4/'+b.target+'/localPosts?pageSize=1',data.access_token)
  if(s.diagnostic===true){
   const body=Buffer.from(JSON.stringify({sub:user.sub,brand:s.brand,channel:s.channel,exp:Date.now()+600000})).toString('base64url')
   jar.set(evidenceCookie,body+'.'+evidenceSignature(body),{...opts,maxAge:600})
   return result('diagnostic_ok')
  }
  if(process.env.SOCIAL_GOOGLE_BINDINGS_ENABLED!=='true')return result('binding_disabled')
  await saveBinding(s.brand,s.channel,b.target,b.label,data.refresh_token)
  return result('connected')
 }catch(error){
  const reason=error instanceof Error?error.message:'unknown'
  const safeReason=/^(channel_identity_not_unique|location_identity_not_unique|existing_target_mismatch|google_http_\d+|private_storage_missing|account_pagination_incomplete|location_pagination_incomplete|youtube_response_invalid|youtube_pagination_incomplete)$/.test(reason)?reason:'connection_failed'
  console.warn('[social-google] callback_failed',{reason:safeReason})
  return result(/^(channel_identity_not_unique|location_identity_not_unique|existing_target_mismatch|google_http_\d+|private_storage_missing|account_pagination_incomplete|location_pagination_incomplete|youtube_response_invalid|youtube_pagination_incomplete)$/.test(reason)?reason:'connection_failed')
 }
}
