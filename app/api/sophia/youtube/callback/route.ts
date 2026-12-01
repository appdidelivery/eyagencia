import {NextRequest,NextResponse} from 'next/server'
import {writeClient} from '../../../../../sanity/lib/writeClient'
import {oauthSettings,validateState,exchange,verifyChannel,seal,unseal,EYAGENCIA_CHANNEL,OAUTH_ORIGIN} from '../../../../../scripts/sophia-youtube.mjs'
import {STATE,SESSION,CONNECTION,root,cookieOptions,page,approvedAsset,publishApproved} from '../shared'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=180
export async function GET(request:NextRequest){
 const settings=oauthSettings()
 let brand='porcao-de-fe'
 const done=(r:NextResponse)=>{r.cookies.set(STATE,'',{...cookieOptions,maxAge:0});return r}
 if(!settings||request.nextUrl.origin!==OAUTH_ORIGIN)return done(page('<p>Ambiente não configurado.</p>',503))
 try{
  const code=request.nextUrl.searchParams.get('code')
  if(!code)throw Error('authorization-not-granted')
  const verifier=validateState(request.cookies.get(STATE)?.value||'',request.nextUrl.searchParams.get('state'),settings.key)
  brand=unseal(request.cookies.get(STATE)?.value||'',settings.key).brand||'porcao-de-fe'
  if(!['porcao-de-fe','eyagencia'].includes(brand))throw Error('invalid-brand')
  const t=await exchange(settings,code,verifier)
  if(brand==='eyagencia'){
   const channel=await verifyChannel(t.access_token,fetch,EYAGENCIA_CHANNEL)
   await writeClient.createOrReplace({_id:'sophia-youtube-preview-eyagencia',_type:'sophiaYoutubeConnection',brand:'eyagencia',channelId:channel.id,encryptedRefresh:seal({refreshToken:t.refresh_token,channel:channel.id},settings.key),connectedAt:new Date().toISOString()})
   return done(page('<p>Canal EYAGENCIA autorizado com sucesso.</p><p>ID do canal: '+EYAGENCIA_CHANNEL+'</p><p>Credencial armazenada separadamente. Nenhum vídeo foi enviado.</p>',200,'EYAGENCIA'))
  }
  const channel=await verifyChannel(t.access_token)
  await writeClient.createOrReplace({_id:CONNECTION,_type:'sophiaYoutubeConnection',channelId:channel.id,encryptedRefresh:seal({refreshToken:t.refresh_token,channel:channel.id},settings.key),connectedAt:new Date().toISOString()})
  const r=NextResponse.redirect(root+'/status')
  r.cookies.set(SESSION,seal({channel:channel.id,expires:Date.now()+600000},settings.key),cookieOptions)
  // Only an exact, configured and approved asset can trigger the one-shot upload.
  try{const media=await approvedAsset();if(media)await publishApproved(media)}catch{}
  return done(r)
 }catch{if(brand==='eyagencia')return done(page('<p>Conexão EYAGENCIA não confirmada. Selecione o canal correto e conceda as permissões solicitadas.</p><p><a href="/api/sophia/youtube/connect?brand=eyagencia">Tentar novamente</a></p>',400,'EYAGENCIA'));return done(page('<p>Conexão não confirmada. Verifique se selecionou o canal Porção de Fé, concedeu os dois escopos e cadastrou a URI de retorno.</p><p><a href="/api/sophia/youtube/connect">Tentar conectar novamente</a></p>',400))}
}
