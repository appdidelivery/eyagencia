import {NextRequest} from 'next/server'
import {writeClient} from '../../../../../sanity/lib/writeClient'
import {oauthSettings,OAUTH_ORIGIN} from '../../../../../scripts/sophia-youtube.mjs'
import {session,page,PUBLICATION} from '../shared'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function GET(request:NextRequest){
 if(request.nextUrl.origin!==OAUTH_ORIGIN)return page('<p>Use o endereço oficial de testes.</p>',400)
 const settings=oauthSettings()
 if(!settings)return page('<p>Configuração OAuth pendente.</p>',503)
 if(!session(request)){
  const client=settings.clientId.startsWith('319172706160-ib3n')?'veloappv7':settings.clientId.startsWith('319172706160-pfv')?'eYagencia Reputation AI':'Cliente OAuth do projeto Velo API GMB'
  return page('<p>Conecte o canal Porção de Fé para publicar o episódio piloto via API.</p><p>Cliente: '+client+'</p><p><a href="/api/sophia/youtube/connect">Conectar YouTube</a></p>')
 }
 const p=await writeClient.fetch<{status?:string;id?:string;privacyStatus?:string}|null>('*[_id==$id][0]{status,id,privacyStatus}',{id:PUBLICATION})
 if(p?.status==='uploaded'&&/^[A-Za-z0-9_-]{11}$/.test(p.id||''))return page('<p>Upload confirmado pela API.</p><p>Visibilidade: '+(p.privacyStatus==='public'?'público':p.privacyStatus==='private'?'privado':p.privacyStatus==='unlisted'?'não listado':'a verificar')+'</p><p><a href="https://www.youtube.com/watch?v='+p.id+'">Ver episódio</a></p>')
 if(p)return page('<p>O envio foi reservado. Confira o resultado antes de tentar novamente; nenhuma duplicação automática será feita.</p>')
 return page('<p>Canal Porção de Fé autorizado. A Sophia publicará somente o vídeo piloto aprovado.</p><p>Se o arquivo ainda não estiver na biblioteca do agente, carregue o MP4 original aqui uma única vez. A publicação é feita pela API, não pelo YouTube Studio.</p><form action="/api/sophia/youtube/upload" method="post" enctype="multipart/form-data"><input type="file" name="video" accept="video/mp4" required><p><button type="submit">Enviar ao agente e publicar</button></p></form>')
}
