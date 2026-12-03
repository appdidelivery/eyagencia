import {imageRequestConfig,estimatedGptImageCost,gptImageRequest,PREMIUM_IMAGE_MODEL,VISUAL_REVIEW_MODEL} from '../../../scripts/creative-studio.mjs'
import sharp from 'sharp'
const gateway='https://ai-gateway.vercel.sh/v1'
export type PremiumBrand='eyagencia'|'velo-delivery'
export type PremiumSlide={headline:string;description:string;cta:string;scene:string;last?:boolean}
const brands={eyagencia:{name:'EYAGENCIA',site:'eyagencia.com.br',palette:'deep teal #084044, mint #78e1d2, coral #ff997c'},'velo-delivery':{name:'VELO DELIVERY',site:'velodelivery.com.br',palette:'deep navy #07132b, electric cyan #44e0ff, vivid orange #ff8b25'}} as const
async function jsonFetch(path:string,key:string,body?:unknown){
  const r=await fetch(gateway+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(body?110000:12000)})
  if(!r.ok)throw Error('Gateway HTTP '+r.status)
  return r.json()
}
export async function renderPremiumSlide(brand:PremiumBrand,slide:PremiumSlide,index:number,onRejected?:(sample:{png:Buffer;score:number;attempts:number;model:string;issues:string[]})=>void){
  if(process.env.SOCIAL_AGENT_IMAGES_ENABLED!=='true')throw Error('Geracao de imagens desabilitada')
  const key=process.env.AI_GATEWAY_API_KEY||process.env.VERCEL_OIDC_TOKEN
  if(!key)throw Error('Gateway sem autenticacao')
  const b=brands[brand]
  const required=[b.name,slide.headline,slide.description,slide.cta,b.site,slide.last?'SALVE PARA CONSULTAR':'ARRASTE PARA O LADO'].filter(Boolean)
  const config=imageRequestConfig({SOCIAL_AGENT_IMAGE_MODEL:PREMIUM_IMAGE_MODEL,SOCIAL_AGENT_IMAGE_QUALITY:'medium',SOCIAL_AGENT_IMAGE_SIZE:'1024x1536',SOCIAL_AGENT_IMAGE_MAX_USD:process.env.SOCIAL_AGENT_IMAGE_MAX_USD})
  const catalog=await jsonFetch('/models',key)
  const entry=catalog.data.find((x:{id:string})=>x.id===config.model)
  let feedback=''
  for(let attempt=1;attempt<=2;attempt++){
    const prompt=[
      'Design a finished premium Instagram carousel advertisement in Brazilian Portuguese, visually striking, cinematic photographic realism, full-bleed photo, energetic commercial art direction, dimensional warm lighting. NOT a generic vector or plain text template.',
      'Brand palette: '+b.palette+'. Scene: '+slide.scene+'.',
      'Use giant condensed bold italic uppercase headline with white and accent highlights, high contrast, luminous CTA banner, visible photographic subject, strong depth, modern premium typography. '+(index>0?'Interior slide: title at top and photo fills lower half.':'Cover: dramatic headline and compelling human scene.'),
      'Use the full portrait canvas. Put the exact brand name visibly at top, headline below, supporting copy, CTA banner, and BOTH website and swipe/save instruction in a footer. Leave 5% safe margins on all sides. Do not omit any required text.',
      'Typeset each of the following exact texts as separate visible blocks, including the first and final two strings. Print ONLY these exact texts: '+JSON.stringify(required)+'. Do not invent metrics, percentages, product screenshots, logos, labels or claims. No misspellings.',
      feedback?'Correct prior review: '+feedback:'',
    ].filter(Boolean).join(' ')
    const cost=estimatedGptImageCost(entry,config,prompt)
    if(cost===null||cost>config.maxUsd)throw Error('Custo acima do teto aprovado')
    const result=await jsonFetch('/images/generations',key,gptImageRequest(config,prompt))
    if(typeof result?.data?.[0]?.b64_json!=='string')throw Error('Imagem indisponivel')
    const raw=Buffer.from(result.data[0].b64_json,'base64')
    const meta=await sharp(raw).metadata()
    if((meta.width||0)<700||(meta.height||0)<700)throw Error('Resolucao insuficiente')
    const png=await sharp(raw).rotate().resize(1080,1350,{fit:'contain',position:'centre',background:brand==='eyagencia'?'#084044':'#07132b'}).png().toBuffer()
    const reviewImage=await sharp(png).resize(864,1080).jpeg({quality:85}).toBuffer()
    const review=await jsonFetch('/chat/completions',key,{model:VISUAL_REVIEW_MODEL,messages:[{role:'user',content:[{type:'text',text:'Avalie a arte FINAL sem recorte. Exija fotografia realista, CTA destacado, texto legível, sem cortes, cores da marca, sem números ou resultados inventados. Compare cada texto obrigatório exatamente: '+JSON.stringify(required)+'. Reprove erros, letras ilegíveis, falta de texto ou conteúdo adicional não autorizado. Use escala inteira de ZERO A CEM (0–100, NÃO 0–10). Uma arte excelente recebe 90 a 100. approved=true somente quando score>=85 e todos os textos obrigatórios estiverem corretos. Retorne somente JSON {"approved":boolean,"score":numero_inteiro_de_0_a_100,"issues":["..."]}.'},{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+reviewImage.toString('base64')}}]}],response_format:{type:'json_object'},max_completion_tokens:300})
    const verdict=JSON.parse(String(review.choices?.[0]?.message?.content||'{}'))
    const issues=Array.isArray(verdict.issues)?verdict.issues.map((x:unknown)=>String(x).slice(0,130)).slice(0,5):[]
    console.info('[premium-social-slide]',JSON.stringify({brand,index,attempt,estimatedCostUsd:cost,score:verdict.score,approved:verdict.approved,issues}))
    if(verdict.approved===true&&Number(verdict.score)>=85)return {png,score:Number(verdict.score),attempts:attempt,model:config.model}
    onRejected?.({png,score:Number(verdict.score),attempts:attempt,model:config.model,issues})
    feedback=issues.join('; ').slice(0,250)||'Improve typography and exact text'
  }
  throw Error('Arte final reprovada pela revisao visual')
}
