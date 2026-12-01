import {createHmac, randomBytes, timingSafeEqual} from 'node:crypto'
import {cookies} from 'next/headers'
import {NextResponse} from 'next/server'
import {getCrmUser} from './crm-google-session'

export const TIKTOK_ORIGIN='https://www.eyagencia.com.br'
export const TIKTOK_REDIRECT_URI=TIKTOK_ORIGIN+'/api/auth/tiktok/callback'
const panel=TIKTOK_ORIGIN+'/admin/social/tiktok'
const stateName='__Host-ey_tiktok_sandbox_state'
const proofName='__Host-ey_tiktok_sandbox_proof'
const options={httpOnly:true,secure:true,sameSite:'lax' as const,path:'/'}
const enabled=()=>process.env.VERCEL_ENV==='production'
export function tiktokSandboxConfigured(){return enabled()&&Boolean(process.env.TIKTOK_SANDBOX_CLIENT_KEY?.trim()&&process.env.TIKTOK_SANDBOX_CLIENT_SECRET?.trim())}
function secret(){const value=process.env.TIKTOK_SANDBOX_CLIENT_SECRET?.trim();if(!value)throw new Error('not_configured');return value}
function equal(a:string,b:string){const aa=Buffer.from(a),bb=Buffer.from(b);return aa.length===bb.length&&timingSafeEqual(aa,bb)}
function signature(body:string){return createHmac('sha256',secret()).update('sophia-tiktok-diagnostic-v1:'+body).digest('base64url')}
function result(status:string){const response=NextResponse.redirect(panel+'?status='+encodeURIComponent(status),303);response.headers.set('Cache-Control','no-store');response.headers.set('Referrer-Policy','no-referrer');return response}
export async function tiktokSandboxEvidence(sub:string){
 try{
  const raw=(await cookies()).get(proofName)?.value
  if(!raw||raw.length>3000)return null
  const [body,sig,...extra]=raw.split('.')
  if(!body||!sig||extra.length||!equal(signature(body),sig))return null
  const data=JSON.parse(Buffer.from(body,'base64url').toString('utf8'))
  if(data.sub!==sub||typeof data.exp!=='number'||data.exp<=Date.now()||typeof data.label!=='string'||typeof data.openIdSuffix!=='string')return null
  return {label:data.label as string,openIdSuffix:data.openIdSuffix as string}
 }catch{return null}
}
export async function beginTikTokSandbox(request:Request){
 const user=await getCrmUser()
 if(!user)return NextResponse.redirect(TIKTOK_ORIGIN+'/admin',303)
 if(!tiktokSandboxConfigured())return result('not_configured')
 if(request.headers.get('origin')!==TIKTOK_ORIGIN)return result('invalid')
 const form=await request.formData()
 if(form.get('consent')!=='yes')return result('consent_required')
 const state=randomBytes(32).toString('base64url'),jar=await cookies()
 jar.set(proofName,'',{...options,maxAge:0})
 jar.set(stateName,JSON.stringify({state,sub:user.sub,exp:Date.now()+600000}),{...options,maxAge:600})
 const url=new URL('https://www.tiktok.com/v2/auth/authorize/')
 url.search=new URLSearchParams({client_key:process.env.TIKTOK_SANDBOX_CLIENT_KEY!.trim(),scope:'user.info.basic',response_type:'code',redirect_uri:TIKTOK_REDIRECT_URI,state}).toString()
 return NextResponse.redirect(url,303)
}
export async function finishTikTokSandbox(request:Request){
 if(!tiktokSandboxConfigured())return result('not_configured')
 const jar=await cookies(),raw=jar.get(stateName)?.value
 jar.set(stateName,'',{...options,maxAge:0})
 try{
  const user=await getCrmUser(),params=new URL(request.url).searchParams
  const state=params.get('state'),code=params.get('code')
  if(!user||!raw||!state)return result('invalid')
  const expected=JSON.parse(raw)
  if(expected.sub!==user.sub||typeof expected.state!=='string'||typeof expected.exp!=='number'||expected.exp<=Date.now()||!equal(state,expected.state))return result('invalid')
  if(params.has('error'))return result('cancelled')
  if(!code)return result('invalid')
  const response=await fetch('https://open.tiktokapis.com/v2/oauth/token/',{
   method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({client_key:process.env.TIKTOK_SANDBOX_CLIENT_KEY!.trim(),client_secret:secret(),code,grant_type:'authorization_code',redirect_uri:TIKTOK_REDIRECT_URI}),
   cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)
  })
  if(!response.ok)return result('provider_error')
  const token=await response.json()
  if(typeof token.access_token!=='string'||typeof token.open_id!=='string'||!String(token.scope||'').split(',').map(s=>s.trim()).includes('user.info.basic'))return result('scope_missing')
  const info=await fetch('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name',{
   headers:{Authorization:'Bearer '+token.access_token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)
  })
  if(!info.ok)return result('profile_error')
  const payload=await info.json(),profile=payload.data?.user
  if(payload.error?.code!=='ok'||profile?.open_id!==token.open_id||typeof profile?.display_name!=='string')return result('profile_error')
  const body=Buffer.from(JSON.stringify({sub:user.sub,label:profile.display_name.slice(0,120),openIdSuffix:token.open_id.slice(-6),exp:Date.now()+600000})).toString('base64url')
  jar.set(proofName,body+'.'+signature(body),{...options,maxAge:600})
  // Diagnostic only: no access/refresh token persistence and no publication.
  return result('diagnostic_ok')
 }catch{return result('connection_failed')}
}
