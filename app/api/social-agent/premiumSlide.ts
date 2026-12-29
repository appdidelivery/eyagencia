import {imageRequestConfig,estimatedGptImageCost,gptImageRequest,PREMIUM_IMAGE_MODEL,VISUAL_REVIEW_MODEL} from '../../../scripts/creative-studio.mjs'
import sharp from 'sharp'
import {applyOfficialBrandLogo,officialBrandLogoBytes} from '../../../scripts/official-brand-logo.mjs'
import {assessPremiumVisual,PREMIUM_VISUAL_TARGET} from '../../../scripts/premium-visual-policy.mjs'
const gateway='https://ai-gateway.vercel.sh/v1'
export type PremiumBrand='eyagencia'|'velo-delivery'
export type PremiumSlide={headline:string;description:string;cta:string;scene:string;last?:boolean}
const brands={eyagencia:{name:'EYAGENCIA',site:'eyagencia.com.br',palette:'deep teal #084044, mint #78e1d2, coral #ff997c'},'velo-delivery':{name:'VELO DELIVERY',site:'velodelivery.com.br',palette:'deep navy #07132b, electric cyan #44e0ff, vivid orange #ff8b25'}} as const
// Text fitting for AI-typeset slides. The image model receives the copy as
// exact text and truncates whatever does not fit its layout; long headlines
// and descriptions were the root cause of the visual-QA rejections on
// 27/12/2026 (velo-blog-social slide 5, social-assets slides 4/5). Fit the
// copy BEFORE it becomes the QA reference: cut only at sentence or word
// boundaries, never mid-word and never with an ellipsis. The second attempt
// gets a tighter budget, so a retry asks for strictly less text instead of
// repeating the same overflowing layout.
export function fitSlideCopy(value:string,max:number):string{
  const s=String(value||'').replace(/\s+/g,' ').trim()
  if(s.length<=max)return s
  const sentences=s.match(/[^.!?]+[.!?]+["')\]]?/g)||[]
  let joined=''
  for(const sentence of sentences){
    const candidate=(joined?joined+' ':'')+sentence.trim()
    if(candidate.length>max)break
    joined=candidate
  }
  if(joined&&joined.length>=Math.min(max,60))return joined
  const cut=s.slice(0,max+1).replace(/\s+\S*$/,'').replace(/[,;:(\u2013-]+$/,'').trim()
  return cut||s.slice(0,max)
}
const COPY_BUDGETS=[{headline:95,description:125},{headline:80,description:105}] as const
export function fitSlideTexts(slide:PremiumSlide,attempt:number){
  const budget=COPY_BUDGETS[Math.min(Math.max(attempt,1),COPY_BUDGETS.length)-1]
  return {
    headline:fitSlideCopy(slide.headline,budget.headline),
    description:fitSlideCopy(slide.description,budget.description),
  }
}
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
  const showLogo=index===0
  if(showLogo)officialBrandLogoBytes(brand)
  const config=imageRequestConfig({SOCIAL_AGENT_IMAGE_MODEL:PREMIUM_IMAGE_MODEL,SOCIAL_AGENT_IMAGE_QUALITY:'medium',SOCIAL_AGENT_IMAGE_SIZE:'1024x1536',SOCIAL_AGENT_IMAGE_MAX_USD:process.env.SOCIAL_AGENT_IMAGE_MAX_USD})
  const catalog=await jsonFetch('/models',key)
  const entry=catalog.data.find((x:{id:string})=>x.id===config.model)
  let feedback=''
  let usableFallback:{png:Buffer;score:number;attempts:number;model:string}|undefined
  for(let attempt=1;attempt<=2;attempt++){
    try{
    const fitted=fitSlideTexts(slide,attempt)
    const required=[fitted.headline,fitted.description,slide.cta,b.site,slide.last?'SALVE PARA CONSULTAR':'ARRASTE PARA O LADO'].filter(Boolean)
    if(fitted.headline!==slide.headline||fitted.description!==slide.description)
      console.info('[premium-social-slide] copy_fitted',JSON.stringify({brand,index,attempt,headlineChars:fitted.headline.length,descriptionChars:fitted.description.length}))
    const prompt=[
      'Design a finished premium Instagram carousel advertisement in Brazilian Portuguese, visually striking, cinematic photographic realism, full-bleed photo, energetic commercial art direction, dimensional warm lighting. NOT a generic vector or plain text template.',
      'Brand palette: '+b.palette+'. Scene: '+slide.scene+'.',
      'Use giant condensed bold italic uppercase headline with white and accent highlights, high contrast, luminous CTA banner, visible photographic subject, strong depth, modern premium typography. '+(index>0?'Interior slide: title at top and photo fills lower half.':'Cover: dramatic headline and compelling human scene.'),
      'Use the full portrait canvas. '+(showLogo?'Reserve the TOP LEFT 40% width by 16% height as clear quiet background for the official logo added later; no text or objects in this zone. Start the headline BELOW it.':'Start with the headline; no brand wordmark on interior slides.')+' Add supporting copy, CTA banner, and BOTH website and swipe/save instruction in a footer. Leave 5% safe margins on all sides. Do not omit any required text.',
      'TEXT FITTING IS MANDATORY: wrap the headline to at most 3 lines and the supporting copy to at most 4 lines, and SCALE THE TYPE DOWN whenever needed so every word fits fully inside the canvas. Never crop, clip, overlap, hyphenate or cut off any word or letter. Keep all text inside the central 92% width and anchor the footer inside the bottom 14% of the canvas.',
      'Typeset each of the following exact texts as separate visible blocks, including the final two strings. Print ONLY these exact texts: '+JSON.stringify(required)+'. Do not invent metrics, percentages, product screenshots, logos, labels or claims. No misspellings.',
      feedback?'Correct prior review: '+feedback:'',
    ].filter(Boolean).join(' ')
    const cost=estimatedGptImageCost(entry,config,prompt)
    if(cost===null||cost>config.maxUsd)throw Error('Custo acima do teto aprovado')
    const result=await jsonFetch('/images/generations',key,gptImageRequest(config,prompt))
    if(typeof result?.data?.[0]?.b64_json!=='string')throw Error('Imagem indisponivel')
    const raw=Buffer.from(result.data[0].b64_json,'base64')
    const meta=await sharp(raw).metadata()
    if((meta.width||0)<700||(meta.height||0)<700)throw Error('Resolucao insuficiente')
    const canvas=await sharp(raw).rotate().resize(1080,1350,{fit:'contain',position:'centre',background:brand==='eyagencia'?'#084044':'#07132b'}).png().toBuffer()
    const png=showLogo?await applyOfficialBrandLogo(canvas,brand):canvas
    const reviewImage=await sharp(png).resize(864,1080).jpeg({quality:85}).toBuffer()
    const review=await jsonFetch('/chat/completions',key,{model:VISUAL_REVIEW_MODEL,messages:[{role:'user',content:[{type:'text',text:'Avalie a arte FINAL sem recorte. Priorize fotografia realista, CTA, texto legível, identidade e mensagem correta. Marca esperada: '+b.name+'. '+(showLogo?'O logotipo oficial foi aplicado separadamente; confira se não sobrepõe texto essencial. ':'Slide interno sem logotipo por padrão. ')+'Textos de referência: '+JSON.stringify(required)+'. Marque critical=true SOMENTE para defeito grave: marca ou site incorreto, mensagem principal ou CTA ausente/ilegível, fotografia ausente (arte vetorial genérica), qualquer texto obrigatório cortado, truncado, incompleto ou fora da área segura, alegação enganosa inventada ou conteúdo impróprio. Diferenças estéticas, repetição inofensiva do CTA, pequenas variações tipográficas, texto incidental neutro no fundo e pequenos desvios sem prejuízo do sentido NÃO são críticos; registre como observações. Use nota inteira 0–100, com meta de 65. Confirme textComplete=true SOMENTE quando TODOS os textos de referência estão completos, inteiros e legíveis; na dúvida false. Qualquer corte ou palavra faltante reprova, sem exceção. Retorne somente JSON {"critical":boolean,"textComplete":boolean,"score":numero_inteiro_de_0_a_100,"issues":["..."]}.'},{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+reviewImage.toString('base64')}}]}],response_format:{type:'json_object'},max_completion_tokens:300})
    const verdict=JSON.parse(String(review.choices?.[0]?.message?.content||'{}'))
    const issues=Array.isArray(verdict.issues)?verdict.issues.map((x:unknown)=>String(x).slice(0,130)).slice(0,5):[]
    if(verdict.textComplete!==true)verdict.critical=true
    const decision=assessPremiumVisual(verdict)
    const sample={png,score:Number(verdict.score),attempts:attempt,model:config.model}
    console.info('[premium-social-slide]',JSON.stringify({brand,index,attempt,estimatedCostUsd:cost,score:verdict.score,approved:decision.preferred,usable:decision.usable,critical:verdict.critical,textComplete:verdict.textComplete===true,target:PREMIUM_VISUAL_TARGET,issues}))
    if(decision.preferred)return sample
    if(decision.usable&&(!usableFallback||sample.score>usableFallback.score))usableFallback=sample
    onRejected?.({...sample,issues})
    feedback=issues.join('; ').slice(0,250)||'Improve typography and exact text'
    }catch(error){
      if(!usableFallback)throw error
      console.warn('[premium-social-slide] optional improvement failed; retaining valid image',JSON.stringify({brand,index,attempt}))
      break
    }
  }
  if(usableFallback){
    console.info('[premium-social-slide] aesthetic advisory accepted',JSON.stringify({brand,index,score:usableFallback.score,target:PREMIUM_VISUAL_TARGET}))
    return usableFallback
  }
  throw Error('Arte final reprovada pela revisao visual')
}
