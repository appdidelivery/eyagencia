import {NextRequest,NextResponse} from 'next/server'
import {oauthSettings,newAuthorization,OAUTH_ORIGIN} from '../../../../../scripts/sophia-youtube.mjs'
import {STATE,cookieOptions,page} from '../shared'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function GET(request:NextRequest){
 const settings=oauthSettings()
 if(!settings||request.nextUrl.origin!==OAUTH_ORIGIN)return page('<p>Ambiente de teste ainda não configurado.</p>',503)
 const brand=request.nextUrl.searchParams.get('brand')||'porcao-de-fe'
 if(!['porcao-de-fe','eyagencia','velo-delivery','curtindo-brasil'].includes(brand))return page('<p>Marca não cadastrada.</p>',400)
 const a=newAuthorization(settings,brand)
 const r=NextResponse.redirect(a.url)
 r.cookies.set(STATE,a.cookie,cookieOptions)
 r.headers.set('Cache-Control','no-store')
 return r
}
