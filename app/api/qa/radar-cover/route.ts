import {NextRequest,NextResponse} from 'next/server'
import {renderRadarPhotoCover} from '../../social-agent/newsRadar'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=300
// Preview-only fixed visual QA. No writes, no Meta calls; remove before merge.
export async function GET(request:NextRequest){
  if(process.env.VERCEL_ENV!=='preview')return new NextResponse(null,{status:404})
  const brand=request.nextUrl.searchParams.get('brand')
  if(brand!=='eyagencia'&&brand!=='velo-delivery')return NextResponse.json({error:'invalid_brand'},{status:400})
  const title=brand==='eyagencia'?'Como a IA está mudando a experiência de compra no e-commerce':'Do grão ao gole: tecnologia e tendências no mercado de café'
  const source={name:'Exemplo editorial',host:'example.com',listUrl:'https://example.com',articlePrefix:'/'}
  try{
    const shot=await renderRadarPhotoCover(brand,source,title,'2026-12-02','qa')
    if(request.nextUrl.searchParams.get('format')==='image')return new NextResponse(new Uint8Array(shot.png),{headers:{'Content-Type':'image/png','Cache-Control':'private, max-age=3600'}})
    const sharp=(await import('sharp')).default
    const preview=await sharp(shot.png).resize(480,480).jpeg({quality:70}).toBuffer()
    return NextResponse.json({ok:true,brand,model:shot.model,score:shot.score,attempts:shot.attempts,dimensions:'1080x1080',publishes:false,preview:preview.toString('base64')},{headers:{'Cache-Control':'no-store'}})
  }catch(error){return NextResponse.json({ok:false,brand,error:error instanceof Error?error.message.slice(0,160):'unknown',publishes:false},{status:503})}
}
