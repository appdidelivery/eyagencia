import {imageRequestConfig,estimatedGptImageCost,gptImageRequest,PREMIUM_IMAGE_MODEL,VISUAL_REVIEW_MODEL} from '../../../scripts/creative-studio.mjs'
import sharp from 'sharp'
import {applyOfficialBrandLogo,officialBrandLogoBytes} from '../../../scripts/official-brand-logo.mjs'
import {assessPremiumVisual,PREMIUM_VISUAL_TARGET} from '../../../scripts/premium-visual-policy.mjs'
import {rasterizeSocialSvg} from '../../../scripts/social-media-render.mjs'
const gateway='https://ai-gateway.vercel.sh/v1'
export type PremiumBrand='eyagencia'|'velo-delivery'
export type PremiumSlide={headline:string;description:string;cta:string;scene:string;last?:boolean}
const brands={eyagencia:{name:'EYAGENCIA',site:'eyagencia.com.br',palette:'deep teal #084044, mint #78e1d2, coral #ff997c',deep:'#084044',accent:'#78e1d2',ctaFill:'#ff997c'},'velo-delivery':{name:'VELO DELIVERY',site:'velodelivery.com.br',palette:'deep navy #07132b, electric cyan #44e0ff, vivid orange #ff8b25',deep:'#07132b',accent:'#44e0ff',ctaFill:'#ff8b25'}} as const
// Text fitting for the code-typeset premium slides. The copy is fitted
// BEFORE it is composed and before it becomes the QA reference: cut only
// at sentence or word boundaries, never mid-word and never with an
// ellipsis. Long headlines and descriptions were the root cause of the
// visual-QA rejections on 27/12/2026 (velo-blog-social slide 5,
// social-assets slides 4/5). The second attempt gets a tighter budget,
// so a retry composes strictly less text instead of repeating the same
// overflowing layout. The layout itself never drops a word: when the
// fitted copy still needs room it wraps to more lines or a smaller (but
// still legible) font size — see fitTextBlock below.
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
// Deterministic text composition (30/12/2026). The image model renders
// ONLY the photographic plate; every word on the slide — headline,
// description, CTA banner and the footer with site + swipe/save note —
// is typeset by code over the photo, in the same zones and hierarchy the
// AI-typeset slides used (headline top, CTA above a footer band anchored
// in the bottom 14%). This is the split the house already uses for the
// Porção de Fé arts and the deterministic social renderer, and it removes
// the unreliable layer behind the 27/12 and 29/12/2026 blocks: GPT Image
// kept cutting sentences mid-phrase (visual QA scores 40/45, critical,
// textComplete:false) even with the copy pre-fitted by fitSlideCopy.
// Text completeness no longer depends on the image model; the visual QA
// below is unchanged and still reviews the final composed art against
// the same reference texts.
const SLIDE_W=1080,SLIDE_H=1350,SLIDE_MARGIN=64,SLIDE_TEXT_W=SLIDE_W-SLIDE_MARGIN*2
const FOOTER_TOP=1170 // footer band anchored inside the bottom 14% of the canvas
const BOLD_FACTOR=0.68 // glyph advance factor, bold uppercase: worst real line measured 0.639 (Noto Sans via resvg, 30/12/2026)
const REGULAR_FACTOR=0.55 // glyph advance factor, regular case: worst real line measured 0.511, same calibration
function xmlEscape(value:string){
  return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
}
function estTextWidth(text:string,size:number,factor:number){return text.length*size*factor}
// Greedy word wrap against an estimated line width. Words are never
// dropped, split or hyphenated: a word wider than the zone simply gets
// its own line, and fitTextBlock answers with a smaller font instead.
function wrapWords(text:string,size:number,factor:number):string[]{
  const words=String(text||'').replace(/\s+/g,' ').trim().split(' ').filter(Boolean)
  const lines:string[]=[]
  let line=''
  for(const word of words){
    const candidate=line?line+' '+word:word
    if(line&&estTextWidth(candidate,size,factor)>SLIDE_TEXT_W){lines.push(line);line=word}
    else line=candidate
  }
  if(line)lines.push(line)
  return lines
}
// Pick the largest size whose wrap fits the line budget; if even the
// smallest size needs more lines, keep every word and let the block grow
// lines at that minimum legible size — the copy is never cut.
function fitTextBlock(text:string,sizes:number[],factor:number,maxLines:number){
  for(const size of sizes){
    const lines=wrapWords(text,size,factor)
    if(lines.length&&lines.length<=maxLines&&lines.every(l=>estTextWidth(l,size,factor)<=SLIDE_TEXT_W))return{size,lines}
  }
  const size=sizes[sizes.length-1]
  return{size,lines:wrapWords(text,size,factor)}
}
export type PremiumSlideTexts={headline:string;description:string;cta:string;footerNote:string}
export function premiumTextLayout(texts:PremiumSlideTexts,cover:boolean){
  const headline=fitTextBlock(String(texts.headline||'').toLocaleUpperCase('pt-BR'),[88,80,72,64,56,50,46],BOLD_FACTOR,4)
  const description=fitTextBlock(String(texts.description||''),[38,36,34,32,30],REGULAR_FACTOR,4)
  const ctaText=String(texts.cta||'').toLocaleUpperCase('pt-BR')
  const ctaSize=[36,34,32,30].find(size=>estTextWidth(ctaText,size,BOLD_FACTOR)<=SLIDE_TEXT_W-160)||30
  return{headline,description,ctaText,ctaSize,footerNote:String(texts.footerNote||''),cover}
}
export function premiumSlideOverlaySvg(brand:PremiumBrand,texts:PremiumSlideTexts,cover:boolean):string{
  const b=brands[brand]
  const layout=premiumTextLayout(texts,cover)
  const headFirstY=cover?356:204
  const headLineHeight=Math.round(layout.headline.size*1.14)
  const headLines=layout.headline.lines.map((line,i)=>'<text x="'+SLIDE_MARGIN+'" y="'+(headFirstY+i*headLineHeight)+'" fill="'+(i===layout.headline.lines.length-1?b.accent:'#ffffff')+'" font-size="'+layout.headline.size+'" font-weight="800" font-family="Arial,DejaVu Sans,sans-serif">'+xmlEscape(line)+'</text>').join('')
  const headBottom=layout.headline.lines.length?headFirstY+(layout.headline.lines.length-1)*headLineHeight+Math.round(layout.headline.size*0.30):headFirstY
  const descFirstY=headBottom+60
  const descLineHeight=Math.round(layout.description.size*1.38)
  const descLines=layout.description.lines.map((line,i)=>'<text x="'+SLIDE_MARGIN+'" y="'+(descFirstY+i*descLineHeight)+'" fill="#eef7f3" font-size="'+layout.description.size+'" font-weight="400" font-family="Arial,DejaVu Sans,sans-serif">'+xmlEscape(line)+'</text>').join('')
  const pillY=1050,pillH=80
  const pillW=Math.min(SLIDE_TEXT_W,Math.ceil(estTextWidth(layout.ctaText,layout.ctaSize,BOLD_FACTOR))+84)
  const ctaGroup=layout.ctaText?'<rect x="'+SLIDE_MARGIN+'" y="'+pillY+'" width="'+pillW+'" height="'+pillH+'" rx="'+(pillH/2)+'" fill="'+b.ctaFill+'"/><text x="'+(SLIDE_MARGIN+pillW/2)+'" y="'+(pillY+pillH/2+Math.round(layout.ctaSize*0.35))+'" text-anchor="middle" fill="'+b.deep+'" font-size="'+layout.ctaSize+'" font-weight="800" font-family="Arial,DejaVu Sans,sans-serif">'+xmlEscape(layout.ctaText)+'</text>':''
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+SLIDE_W+'" height="'+SLIDE_H+'" viewBox="0 0 '+SLIDE_W+' '+SLIDE_H+'">'
    +'<defs><linearGradient id="premiumTextScrim" x1="0" y1="0" x2="0" y2="1">'
    +'<stop offset="0" stop-color="'+b.deep+'" stop-opacity=".94"/>'
    +'<stop offset=".5" stop-color="'+b.deep+'" stop-opacity=".82"/>'
    +'<stop offset=".74" stop-color="'+b.deep+'" stop-opacity=".28"/>'
    +'<stop offset=".88" stop-color="'+b.deep+'" stop-opacity="0"/>'
    +'</linearGradient></defs>'
    +'<rect width="'+SLIDE_W+'" height="'+SLIDE_H+'" fill="url(#premiumTextScrim)"/>'
    +'<rect x="'+SLIDE_MARGIN+'" y="'+(cover?252:88)+'" width="72" height="8" rx="4" fill="'+b.accent+'"/>'
    +headLines+descLines+ctaGroup
    +'<rect x="0" y="'+FOOTER_TOP+'" width="'+SLIDE_W+'" height="'+(SLIDE_H-FOOTER_TOP)+'" fill="'+b.deep+'" opacity=".97"/>'
    +'<rect x="0" y="'+FOOTER_TOP+'" width="'+SLIDE_W+'" height="5" fill="'+b.accent+'"/>'
    +'<text x="'+SLIDE_MARGIN+'" y="'+(FOOTER_TOP+103)+'" fill="#ffffff" font-size="31" font-weight="700" font-family="Arial,DejaVu Sans,sans-serif">'+xmlEscape(b.site)+'</text>'
    +'<text x="'+(SLIDE_W-SLIDE_MARGIN)+'" y="'+(FOOTER_TOP+103)+'" text-anchor="end" fill="'+b.accent+'" font-size="27" font-weight="700" font-family="Arial,DejaVu Sans,sans-serif">'+xmlEscape(layout.footerNote)+'</text>'
    +'</svg>'
}
export async function composePremiumSlideText(background:Buffer,brand:PremiumBrand,texts:PremiumSlideTexts,cover:boolean){
  const overlay=rasterizeSocialSvg(premiumSlideOverlaySvg(brand,texts,cover),SLIDE_W,SLIDE_H)
  return sharp(background).composite([{input:overlay,top:0,left:0}]).png().toBuffer()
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
      'Premium editorial PHOTOGRAPHIC BACKGROUND for a Brazilian Instagram carousel advertisement for '+b.name+', cinematic photographic realism, full-bleed photo, energetic commercial art direction, dimensional warm lighting, visible photographic subject, strong depth. This is the clean photographic plate only: every word of typography is typeset later by software, never by the image model.',
      'Brand palette: '+b.palette+'. Scene: '+slide.scene+'.',
      (index>0?'Interior slide: keep the main photographic subject in the middle band of the frame.':'Cover: dramatic, compelling human scene with the main subject in the middle band of the frame.'),
      'Compose with a calmer, darker, uncluttered area across the top 40% of the frame and a clean, darker strip along the bottom 15%, so the white software-rendered headline, supporting copy, CTA banner and footer stay legible over them. '+(showLogo?'Keep the top-left corner especially quiet and empty: the official logo is applied there later by software.':'No brand wordmark anywhere in the photo.'),
      'ABSOLUTELY NO text of any kind in the image: no letters, words, numbers, typography, headlines, logos, wordmarks, brand names, signage, labels, captions, watermarks, prices, posters, banners, billboards, or readable screen or paper content. Do not invent metrics, percentages, product screenshots or claims. Photograph only.',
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
    const composed=await composePremiumSlideText(canvas,brand,{headline:fitted.headline,description:fitted.description,cta:slide.cta,footerNote:slide.last?'SALVE PARA CONSULTAR':'ARRASTE PARA O LADO'},showLogo)
    const png=showLogo?await applyOfficialBrandLogo(composed,brand):composed
    const reviewImage=await sharp(png).resize(864,1080).jpeg({quality:85}).toBuffer()
    const review=await jsonFetch('/chat/completions',key,{model:VISUAL_REVIEW_MODEL,messages:[{role:'user',content:[{type:'text',text:'Avalie a arte FINAL sem recorte. Priorize fotografia realista, CTA, texto legível, identidade e mensagem correta. Marca esperada: '+b.name+'. '+(showLogo?'O logotipo oficial foi aplicado separadamente; confira se não sobrepõe texto essencial. ':'Slide interno sem logotipo por padrão. ')+'Textos de referência: '+JSON.stringify(required)+'. Marque critical=true SOMENTE para defeito grave: marca ou site incorreto, mensagem principal ou CTA ausente/ilegível, fotografia ausente (arte vetorial genérica), qualquer texto obrigatório cortado, truncado, incompleto ou fora da área segura, alegação enganosa inventada ou conteúdo impróprio. Diferenças estéticas, repetição inofensiva do CTA, pequenas variações tipográficas, texto incidental neutro no fundo e pequenos desvios sem prejuízo do sentido NÃO são críticos; registre como observações. Use nota inteira 0–100, com meta de 65. Confirme textComplete=true SOMENTE quando TODOS os textos de referência estão completos, inteiros e legíveis; na dúvida false. Qualquer corte ou palavra faltante reprova, sem exceção. Retorne somente JSON {"critical":boolean,"textComplete":boolean,"score":numero_inteiro_de_0_a_100,"issues":["..."]}.'},{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+reviewImage.toString('base64')}}]}],response_format:{type:'json_object'},max_completion_tokens:300})
    const verdict=JSON.parse(String(review.choices?.[0]?.message?.content||'{}'))
    const issues=Array.isArray(verdict.issues)?verdict.issues.map((x:unknown)=>String(x).slice(0,130)).slice(0,5):[]
    if(verdict.textComplete!==true)verdict.critical=true
    const decision=assessPremiumVisual(verdict)
    const sample={png,score:Number(verdict.score),attempts:attempt,model:config.model}
    console.info('[premium-social-slide]',JSON.stringify({brand,index,attempt,textComposition:'code',estimatedCostUsd:cost,score:verdict.score,approved:decision.preferred,usable:decision.usable,critical:verdict.critical,textComplete:verdict.textComplete===true,target:PREMIUM_VISUAL_TARGET,issues}))
    if(decision.preferred)return sample
    if(decision.usable&&(!usableFallback||sample.score>usableFallback.score))usableFallback=sample
    onRejected?.({...sample,issues})
    feedback=issues.join('; ').slice(0,250)||'Improve the photographic background composition'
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
