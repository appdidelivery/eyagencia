import {NextRequest,NextResponse} from 'next/server'
import {imageRequestConfig,estimatedGptImageCost,gptImageRequest,PREMIUM_IMAGE_MODEL,VISUAL_REVIEW_MODEL} from '../../../../scripts/creative-studio.mjs'
import sharp from 'sharp'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=300
// Fixed paid QA cases. Preview only; no CMS or Meta operations.
const gateway='https://ai-gateway.vercel.sh/v1'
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
async function jsonFetch(path:string,key:string,body?:unknown){
  const r=await fetch(gateway+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(body?110000:12000)})
  if(!r.ok)throw Error('Gateway HTTP '+r.status)
  return r.json()
}
async function renderPremiumQA(brand:keyof typeof cases,index:0|1){
  if(process.env.SOCIAL_AGENT_IMAGES_ENABLED!=='true')throw Error('Geracao de imagens desabilitada')
  const key=process.env.AI_GATEWAY_API_KEY||process.env.VERCEL_OIDC_TOKEN
  if(!key)throw Error('Gateway sem autenticacao')
  const b=cases[brand]
  const required=[b.name,b.headlines[index],b.descriptions[index],b.ctas[index],b.site,'ARRASTE PARA O LADO']
  const config=imageRequestConfig({SOCIAL_AGENT_IMAGE_MODEL:PREMIUM_IMAGE_MODEL,SOCIAL_AGENT_IMAGE_QUALITY:'medium',SOCIAL_AGENT_IMAGE_SIZE:'1024x1536',SOCIAL_AGENT_IMAGE_MAX_USD:process.env.SOCIAL_AGENT_IMAGE_MAX_USD})
  const catalog=await jsonFetch('/models',key)
  const entry=catalog.data.find((x:{id:string})=>x.id===config.model)
  let feedback=''
  for(let attempt=1;attempt<=2;attempt++){
    const prompt=[
      'Design a finished premium Instagram carousel advertisement in Brazilian Portuguese, visually striking, cinematic photographic realism, full-bleed photo, energetic commercial art direction, dimensional warm lighting. NOT a generic vector or plain text template.',
      'Brand palette: '+b.palette+'. Scene: '+b.scenes[index]+'.',
      'Use giant condensed bold italic uppercase headline with white and accent highlights, high contrast, luminous CTA banner, visible photographic subject, strong depth, modern premium typography. '+(index===1?'Interior slide: title at top and photo fills lower half.':'Cover: dramatic headline and compelling human scene.'),
      'Compose all text and essential subjects inside central 4:5 safe area of portrait canvas, leave top and bottom 10% free of text for crop.',
      'Print ONLY these exact texts: '+JSON.stringify(required)+'. Do not invent metrics, percentages, product screenshots, logos, labels or claims. No misspellings.',
      feedback?'Correct prior review: '+feedback:'',
    ].filter(Boolean).join(' ')
    const cost=estimatedGptImageCost(entry,config,prompt)
    if(cost===null||cost>config.maxUsd)throw Error('Custo acima do teto aprovado')
    const result=await jsonFetch('/images/generations',key,gptImageRequest(config,prompt))
    if(typeof result?.data?.[0]?.b64_json!=='string')throw Error('Imagem indisponivel')
    const raw=Buffer.from(result.data[0].b64_json,'base64')
    const meta=await sharp(raw).metadata()
    if((meta.width||0)<700||(meta.height||0)<700)throw Error('Resolucao insuficiente')
    const png=await sharp(raw).rotate().resize(1080,1350,{fit:'cover',position:'centre'}).png().toBuffer()
    const reviewImage=await sharp(png).resize(864,1080).jpeg({quality:85}).toBuffer()
    const review=await jsonFetch('/chat/completions',key,{model:VISUAL_REVIEW_MODEL,messages:[{role:'user',content:[{type:'text',text:'Avalie a arte FINAL cortada. Exija fotografia realista, CTA destacado, texto legível, sem cortes, cores da marca, sem números ou resultados inventados. Compare cada texto obrigatório exatamente: '+JSON.stringify(required)+'. Reprove erros, letras ilegíveis, falta de texto ou conteúdo adicional não autorizado. Retorne somente JSON {"approved":boolean,"score":number,"issues":["..."]}.'},{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+reviewImage.toString('base64')}}]}],response_format:{type:'json_object'},max_completion_tokens:300})
    const verdict=JSON.parse(String(review.choices?.[0]?.message?.content||'{}'))
    console.info('[premium-radar-qa]',JSON.stringify({brand,index,attempt,estimatedCostUsd:cost,score:verdict.score,approved:verdict.approved}))
    if(verdict.approved===true&&Number(verdict.score)>=85)return {png,score:Number(verdict.score),attempts:attempt,model:config.model}
    feedback=Array.isArray(verdict.issues)?verdict.issues.join('; ').slice(0,250):'Improve typography and exact text'
  }
  throw Error('Arte final reprovada pela revisao visual')
}
export async function GET(request:NextRequest){
  if(process.env.VERCEL_ENV!=='preview')return new NextResponse(null,{status:404})
  const brand=request.nextUrl.searchParams.get('brand')
  if(brand!=='eyagencia'&&brand!=='velo-delivery')return NextResponse.json({error:'invalid_brand'},{status:400})
  const index=request.nextUrl.searchParams.get('slide')==='2'?1:0
  try{
    const shot=await renderPremiumQA(brand,index)
    if(request.nextUrl.searchParams.get('format')==='image')return new NextResponse(new Uint8Array(shot.png),{headers:{'Content-Type':'image/png','Cache-Control':'private, max-age=3600'}})
    const preview=await sharp(shot.png).resize(540,675).jpeg({quality:80}).toBuffer()
    return NextResponse.json({ok:true,brand,slide:index+1,model:shot.model,score:shot.score,attempts:shot.attempts,dimensions:'1080x1350',publishes:false,preview:preview.toString('base64')},{headers:{'Cache-Control':'no-store'}})
  }catch(error){return NextResponse.json({ok:false,brand,slide:index+1,error:error instanceof Error?error.message.slice(0,160):'unknown',publishes:false},{status:503})}
}
