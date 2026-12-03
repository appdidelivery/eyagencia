import {NextRequest,NextResponse} from 'next/server'
import {renderRadarCarousel} from '../../social-agent/newsRadar'
import {generateFeaturedImage} from '../../content-agent/image'
import {renderPremiumSlide} from '../../social-agent/premiumSlide'
import sharp from 'sharp'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=300
// Fixed paid QA cases. Preview only; no CMS or Meta operations.
const cases={
  eyagencia:{
    name:'EYAGENCIA',site:'eyagencia.com.br',palette:'deep teal #084044, mint #78e1d2, coral #ff997c',
    scenes:['Brazilian ecommerce team organizing products and orders in modern workspace, laptop screen angled away','Close-up of a professional photographing a product and reviewing its catalog on a desk, no legible screens'],
    headlines:['SEU E-COMMERCE ESTÁ PRONTO PARA A IA?','01. ORGANIZE SEU CATÁLOGO'],
    descriptions:['Automação e estratégia começam com dados confiáveis.','Revise títulos, atributos e descrições dos produtos.'],
    ctas:['DESCUBRA POR ONDE COMEÇAR','REVISE SEUS PRODUTOS HOJE']
  },
  'velo-delivery':{
    name:'VELO DELIVERY',site:'velodelivery.com.br',palette:'deep navy #07132b, electric cyan #44e0ff, vivid orange #ff8b25',
    scenes:['Busy Brazilian restaurant kitchen, real chefs packing fresh meals, owner monitoring workflow, cinematic lighting','Close-up of restaurant operator holding a tablet angled away, busy cooks and takeaway packages behind, realistic operations'],
    headlines:['SEU DELIVERY VIRA UMA CORRERIA NOS HORÁRIOS DE PICO?','01. ORGANIZE TODOS OS PEDIDOS'],
    descriptions:['Prepare sua operação antes do horário de maior movimento.','Centralize os pedidos e acompanhe cada etapa da operação.'],
    ctas:['DESCUBRA COMO ORGANIZAR SEUS PEDIDOS','ORGANIZE SUA OPERAÇÃO AGORA']
  }
} as const
export async function GET(request:NextRequest){
  if(process.env.VERCEL_ENV!=='preview')return new NextResponse(null,{status:404})
  const brand=request.nextUrl.searchParams.get('brand')
  if(brand!=='eyagencia'&&brand!=='velo-delivery')return NextResponse.json({error:'invalid_brand'},{status:400})
  const mode=request.nextUrl.searchParams.get('mode')
  if(mode==='carousel'){
    const started=Date.now()
    try {
      const title=brand==='eyagencia'?'Como a inteligência artificial pode melhorar o catálogo do e-commerce':'Como organizar os pedidos de delivery nos horários de pico'
      const source={name:brand==='eyagencia'?'E-Commerce Brasil':'Abrasel',host:'example.com',listUrl:'https://example.com',articlePrefix:'/'}
      const shots=await renderRadarCarousel(brand,source,title)
      const thumbs=await Promise.all(shots.map(x=>sharp(x.png).resize(270,338).jpeg({quality:75}).toBuffer()))
      const sheet=await sharp({create:{width:1080,height:676,channels:3,background:'#111111'}}).composite(thumbs.map((input,i)=>({input,left:(i%4)*270,top:Math.floor(i/4)*338}))).jpeg({quality:80}).toBuffer()
      return NextResponse.json({ok:true,brand,mode,slides:shots.length,scores:shots.map(x=>x.score),attempts:shots.map(x=>x.attempts),model:shots[0].model,elapsedMs:Date.now()-started,publishes:false,preview:sheet.toString('base64')},{headers:{'Cache-Control':'no-store'}})
    }catch(error){return NextResponse.json({ok:false,brand,mode,elapsedMs:Date.now()-started,publishes:false,error:error instanceof Error?error.message.slice(0,160):'unknown'},{status:503})}
  }
  if(mode==='blog'&&brand==='eyagencia'){
    const started=Date.now()
    const shot=await generateFeaturedImage({title:'Como organizar o catálogo de uma loja virtual',excerpt:'Revisão de atributos, fotos e descrições de produtos.',slug:'qa-catalogo'})
    if(!shot.ok)return NextResponse.json({ok:false,brand,mode,error:shot.error,publishes:false},{status:503})
    const meta=await sharp(shot.buffer).metadata()
    const thumb=await sharp(shot.buffer).resize(540,360,{fit:'inside'}).jpeg({quality:80}).toBuffer()
    return NextResponse.json({ok:true,brand,mode,model:shot.model,dimensions:[meta.width,meta.height],elapsedMs:Date.now()-started,publishes:false,preview:thumb.toString('base64')},{headers:{'Cache-Control':'no-store'}})
  }
  const index=request.nextUrl.searchParams.get('slide')==='2'?1:0
  let rejected:{png:Buffer;score:number;attempts:number;model:string;issues:string[]}|undefined
  try{
    const b=cases[brand]
    const shot=await renderPremiumSlide(brand,{headline:b.headlines[index],description:b.descriptions[index],cta:b.ctas[index],scene:b.scenes[index]},index,sample=>{rejected=sample})
    if(request.nextUrl.searchParams.get('format')==='image')return new NextResponse(new Uint8Array(shot.png),{headers:{'Content-Type':'image/png','Cache-Control':'private, max-age=3600'}})
    const preview=await sharp(shot.png).resize(540,675).jpeg({quality:80}).toBuffer()
    return NextResponse.json({ok:true,approved:true,brand,slide:index+1,model:shot.model,score:shot.score,attempts:shot.attempts,dimensions:'1080x1350',publishes:false,preview:preview.toString('base64')},{headers:{'Cache-Control':'no-store'}})
  }catch(error){
    if(rejected){const sample=rejected as {png:Buffer;score:number;attempts:number;model:string;issues:string[]};const preview=await sharp(sample.png).resize(540,675).jpeg({quality:80}).toBuffer();return NextResponse.json({ok:false,approved:false,brand,slide:index+1,score:sample.score,model:sample.model,issues:sample.issues,publishes:false,preview:preview.toString('base64')},{status:422})}
    return NextResponse.json({ok:false,brand,slide:index+1,error:error instanceof Error?error.message.slice(0,160):'unknown',publishes:false},{status:503})
  }
}
