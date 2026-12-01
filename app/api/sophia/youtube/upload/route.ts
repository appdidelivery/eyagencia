import {NextRequest} from 'next/server'
import {OAUTH_ORIGIN} from '../../../../../scripts/sophia-youtube.mjs'
import {session,page,publishApproved} from '../shared'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=180
export async function POST(request:NextRequest){
 if(!session(request))return page('<p>Sessão do canal expirada ou ausente. Reconecte a conta do Porção de Fé.</p><p><a href="/api/sophia/youtube/status">Voltar ao painel</a></p>',403)
 if(request.nextUrl.origin!==OAUTH_ORIGIN||request.headers.get('origin')!==OAUTH_ORIGIN)return page('<p>O navegador não confirmou a origem do formulário. Abra o painel novamente e selecione o arquivo.</p><p><a href="/api/sophia/youtube/status">Voltar ao painel</a></p>',403)
 const len=Number(request.headers.get('content-length')||0)
 if(len<=0||len>4*1024*1024)return page('<p>Arquivo inválido.</p>',413)
 try{
  const form=await request.formData()
  const f=form.get('video')
  if(!f||typeof f==='string'||f.size>3.8*1024*1024)return page('<p>Arquivo inválido.</p>',400)
  const result=await publishApproved(Buffer.from(await f.arrayBuffer()))
  if(result.status==='uploaded')return page('<p>Envio confirmado.</p><p><a href="/api/sophia/youtube/status">Ver resultado da publicação</a></p>')
  return page('<p>Não foi possível confirmar o envio. Confira o arquivo original e o status antes de repetir.</p><p><a href="/api/sophia/youtube/status">Ver status</a></p>',409)
 }catch{return page('<p>Envio não confirmado. Confira o status.</p>',502)}
}
