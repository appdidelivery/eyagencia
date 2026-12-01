import {NextRequest,NextResponse} from 'next/server'
import {writeClient} from '../../../../../sanity/lib/writeClient'
import {oauthSettings,validateState,exchange,verifyChannel,seal,unseal,EYAGENCIA_CHANNEL,VELO_CHANNEL,CURTINDO_CHANNEL,OAUTH_ORIGIN} from '../../../../../scripts/sophia-youtube.mjs'
import {STATE,SESSION,CONNECTION,root,cookieOptions,page,approvedAsset,publishApproved} from '../shared'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=180
export async function GET(request:NextRequest){
 const settings=oauthSettings()
 let brand='porcao-de-fe'
 let stage='state-validation'
 const done=(r:NextResponse)=>{r.cookies.set(STATE,'',{...cookieOptions,maxAge:0});return r}
 if(!settings||request.nextUrl.origin!==OAUTH_ORIGIN)return done(page('<p>Ambiente não configurado.</p>',503))
 try{
  const verifier=validateState(request.cookies.get(STATE)?.value||'',request.nextUrl.searchParams.get('state'),settings.key)
  brand=unseal(request.cookies.get(STATE)?.value||'',settings.key).brand||'porcao-de-fe'
  const code=request.nextUrl.searchParams.get('code')
  if(!code)throw Error('authorization-not-granted')
  if(!['porcao-de-fe','eyagencia','velo-delivery','curtindo-brasil'].includes(brand))throw Error('invalid-brand')
  stage='token-exchange'
  const t=await exchange(settings,code,verifier)
  stage='channel-verification'
  if(brand==='eyagencia'||brand==='velo-delivery'||brand==='curtindo-brasil'){
   const isVelo=brand==='velo-delivery',isCurtindo=brand==='curtindo-brasil'
   const label=isCurtindo?'Curtindo Brasil':isVelo?'Velo Delivery':'EYAGENCIA'
   const channelId=isCurtindo?CURTINDO_CHANNEL:isVelo?VELO_CHANNEL:EYAGENCIA_CHANNEL
   const channel=await verifyChannel(t.access_token,fetch,channelId)
   stage='credential-storage'
   await writeClient.createOrReplace({_id:isCurtindo?'sophia-youtube-preview-curtindo-brasil':isVelo?'sophia-youtube-preview-velo-delivery':'sophia-youtube-preview-eyagencia',_type:'sophiaYoutubeConnection',brand,channelId:channel.id,encryptedRefresh:seal({refreshToken:t.refresh_token,channel:channel.id},settings.key),connectedAt:new Date().toISOString()})
   return done(page('<p>Canal '+label+' autorizado com sucesso.</p><p>ID do canal: '+channelId+'</p><p>Credencial armazenada separadamente. Nenhum vídeo foi enviado.</p>',200,label))
  }
  const channel=await verifyChannel(t.access_token)
  stage='credential-storage'
  await writeClient.createOrReplace({_id:CONNECTION,_type:'sophiaYoutubeConnection',channelId:channel.id,encryptedRefresh:seal({refreshToken:t.refresh_token,channel:channel.id},settings.key),connectedAt:new Date().toISOString()})
  const r=NextResponse.redirect(root+'/status')
  r.cookies.set(SESSION,seal({channel:channel.id,expires:Date.now()+600000},settings.key),cookieOptions)
  // Only an exact, configured and approved asset can trigger the one-shot upload.
  try{const media=await approvedAsset();if(media)await publishApproved(media)}catch{}
  return done(r)
 }catch(e){
  const reasons:Record<string,string>={
   'authorization-not-granted':'O Google não retornou uma autorização. Confirme as permissões solicitadas.',
   'invalid-state':'A sessão de autorização expirou ou foi interrompida. Inicie pelo link da marca.',
   'oauth-token-rejected':'O Google recusou a troca do código de autorização. É necessário conferir a configuração OAuth e a sessão.',
   'oauth-token-missing':'O Google não retornou o token de acesso.',
   'missing-required-scopes':'O Google não concedeu os dois escopos de leitura e upload do YouTube. Marque ambos no consentimento.',
   'missing-refresh-token':'O Google não retornou o token de acesso offline. A automação ainda não pode ser habilitada.',
   'channel-read-failed':'A API do YouTube não conseguiu consultar o canal autorizado.',
   'no-youtube-channel':'A conta escolhida não retornou um canal YouTube.',
   'ambiguous-youtube-channel':'A conta retornou mais de um canal e não foi possível garantir o destino.',
   'wrong-channel':'O canal devolvido pelo Google é diferente do ID cadastrado. Nenhuma credencial foi gravada.'
  }
  const raw=e instanceof Error?e.message:''
  const reason=Object.prototype.hasOwnProperty.call(reasons,raw)?raw:stage==='credential-storage'?'storage-failed':stage==='state-validation'?'invalid-state':'unexpected-error'
  const detail=reasons[reason]||(reason==='storage-failed'?'Não foi possível salvar a credencial no armazenamento seguro.':'Falha inesperada na integração.')
  console.warn('[sophia-youtube-oauth]',{brand:brand==='curtindo-brasil'?'curtindo-brasil':brand==='velo-delivery'?'velo-delivery':brand==='eyagencia'?'eyagencia':'porcao-de-fe',stage,reason})
  const isEy=brand==='eyagencia',isVelo=brand==='velo-delivery',isCurtindo=brand==='curtindo-brasil'
  const expected=isCurtindo?'<p>Canal esperado: '+CURTINDO_CHANNEL+'</p>':isVelo?'<p>Canal esperado: '+VELO_CHANNEL+'</p>':isEy?'<p>Canal esperado: '+EYAGENCIA_CHANNEL+'</p>':''
  return done(page('<p>Conexão não confirmada.</p><p>'+detail+'</p><p>Diagnóstico: '+reason+'</p>'+expected+'<p><a href="/api/sophia/youtube/connect'+(isCurtindo?'?brand=curtindo-brasil':isVelo?'?brand=velo-delivery':isEy?'?brand=eyagencia':'')+'">Iniciar autorização novamente</a></p>',400,isCurtindo?'Curtindo Brasil':isVelo?'Velo Delivery':isEy?'EYAGENCIA':'Porção de Fé'))
 }
}
