// Shared editorial creative studio. Only first-party approved visual references are inspected.
// Image text, logos and claims are always rendered later by the deterministic compositor.
import sharp from 'sharp'
import {assessPremiumVisual,PREMIUM_VISUAL_TARGET} from './premium-visual-policy.mjs'
import {visualBriefForBrand} from './premium-social-scene.mjs'

export const PREMIUM_IMAGE_MODEL='openai/gpt-image-2'
export const ECONOMY_IMAGE_MODEL='openai/gpt-image-2'
const OPTIONAL_IMAGE_MODELS=new Set(['openai/gpt-image-2.5-flare','openai/gpt-image-2.6-flare'])
export const VISUAL_REVIEW_MODEL='google/gemini-3.1-flash-lite'
const GATEWAY='https://ai-gateway.vercel.sh/v1'
const MAX_UNIT_USD=0.055
const MAX_ATTEMPTS=2
const SANITY_CDN=/^https:\/\/cdn\.sanity\.io\/images\//

export function approvedCreativeReferences(references=[]){
  return (Array.isArray(references)?references:[])
    .filter(x=>x&&x.approved===true&&typeof x.url==='string'&&SANITY_CDN.test(x.url))
    .slice(0,3).map(x=>({title:String(x.title||'').slice(0,80),
      visualNotes:String(x.visualNotes||'').slice(0,360),url:x.url}))
}

// Blog-cover scene direction by topic (21/12/2026 audit: 10 of 12 EY covers
// repeated the same woman-at-two-monitors-with-clothing-catalog scene, so
// LGPD, chatbot and experiment posts were indistinguishable). Each topic
// family gets a concrete, different physical action; protagonist and
// viewpoint rotate by slug seed so consecutive posts do not repeat.
const BLOG_COVER_SCENES=[
 [/rollback|versao anterior|restaurar/,'an operator restoring a previous ecommerce catalog version on a workstation, backup drive beside the keyboard'],
 [/lgpd|privacidade|dados pessoais|consentimento|anpd/,'a support specialist with a headset reviewing an abstract chat conversation and a consent toggle on screen, customer data protected, boxes of orders behind'],
 [/chatbot|atendimento|crm|conversa/,'a support team member with a headset following abstract chat bubbles and a quality check seal on a monitor'],
 [/experimento|teste controlado|teste a\/b|hipotese|piloto/,'a manager comparing two abstract versions of a product page side by side on screens, notes and shipping boxes on the desk'],
 [/indicador|metrica|medicao|analytics|dashboard|coorte/,'a manager pointing at an abstract chart dashboard with bars and lines, colleagues blurred in the background'],
 [/auditoria|qualidade|revisao|supervisao|compliance|conformidade/,'an auditor reviewing product content and source documents at a desk with a checklist on paper, screen showing abstract product cards'],
 [/custo|orcamento|planilha|precificacao|despesa/,'a shop owner reviewing a cost spreadsheet and printed invoices beside a calculator and product boxes'],
 [/busca|seo|geo|descoberta/,'a shopper searching a store catalog on a phone while the merchant checks search results on a laptop, shelves behind'],
 [/catalogo|cadastro|produto|ncm|estoque/,'a warehouse worker photographing and registering products with a phone, labeled boxes and shelves around'],
 [/automacao|integracao|fluxo/,'an operations specialist connecting order, stock and shipping steps across screens, parcels moving on a bench'],
]
const BLOG_COVER_PROTAGONISTS=[
 'a Brazilian woman in her thirties, seen in three-quarter view',
 'a Brazilian man in his forties, seen over the shoulder',
 'two Brazilian colleagues collaborating, seen from a higher angle',
 'a Brazilian woman in her fifties, seen from the side at a standing desk',
 'a young Brazilian man, seen in a wider environmental shot',
]
function blogCoverSeed(value){
  let n=2166136261
  for(const ch of String(value||''))n=Math.imul(n^ch.charCodeAt(0),16777619)
  return n>>>0
}
export function blogCoverScene(topic='',concept='',seedValue=''){
  const txt=(String(topic)+' '+String(concept)).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  const found=BLOG_COVER_SCENES.find(([re])=>re.test(txt))
  const scene=found?found[1]:'a merchant performing the concrete task described in the article at a real ecommerce workplace'
  const protagonist=BLOG_COVER_PROTAGONISTS[blogCoverSeed(seedValue||topic)%BLOG_COVER_PROTAGONISTS.length]
  return {scene,protagonist}
}
export function blogCoverAltText(topic='',concept='',seedValue=''){
  const {scene}=blogCoverScene(topic,concept,seedValue)
  const scenePt={
    'a support specialist with a headset reviewing an abstract chat conversation and a consent toggle on screen, customer data protected, boxes of orders behind':'Especialista de atendimento com headset revisando conversa e consentimento de dados na tela, com caixas de pedidos ao fundo',
    'a support team member with a headset following abstract chat bubbles and a quality check seal on a monitor':'Atendente com headset acompanhando conversa e selo de qualidade do chatbot no monitor',
    'a manager comparing two abstract versions of a product page side by side on screens, notes and shipping boxes on the desk':'Gestor comparando duas versões de página de produto lado a lado em telas, com anotações e caixas de envio',
    'a manager pointing at an abstract chart dashboard with bars and lines, colleagues blurred in the background':'Gestora apontando painel de indicadores com gráficos abstratos, equipe desfocada ao fundo',
    'an auditor reviewing product content and source documents at a desk with a checklist on paper, screen showing abstract product cards':'Auditor revisando conteúdo e documentos-fonte com checklist em papel e cards de produto na tela',
    'a shop owner reviewing a cost spreadsheet and printed invoices beside a calculator and product boxes':'Lojista revisando planilha de custos e notas impressas ao lado de calculadora e caixas de produtos',
    'a shopper searching a store catalog on a phone while the merchant checks search results on a laptop, shelves behind':'Cliente buscando no catálogo pelo celular enquanto o lojista confere resultados de busca no notebook',
    'a warehouse worker photographing and registering products with a phone, labeled boxes and shelves around':'Profissional fotografando e cadastrando produtos com o celular entre caixas e prateleiras',
    'an operator restoring a previous ecommerce catalog version on a workstation, backup drive beside the keyboard':'Operador restaurando versão anterior do catálogo de e-commerce em estação de trabalho',
    'an operations specialist connecting order, stock and shipping steps across screens, parcels moving on a bench':'Especialista de operações conectando pedidos, estoque e envio em telas, com encomendas na bancada',
  }[scene]||'Profissional executando a tarefa do artigo em ambiente real de e-commerce'
  return scenePt+' — capa do artigo '+String(topic).slice(0,110)
}

export function creativeBrief({brandSlug,topic,concept='',date='',mode='social',references=[],attempt=1,feedback=''}) {
  const refs=approvedCreativeReferences(references)
  const brand=brandSlug==='velo-delivery'?'VELO DELIVERY':'EYAGENCIA'
  const visualNotes=refs.map(x=>x.title+': '+x.visualNotes).filter(Boolean).join(' | ')
  // Art directions distilled from the client's own manual premium covers.
  const visualBenchmark=brandSlug==='velo-delivery'
    ?'Photorealistic working restaurant kitchen and hands preparing actual orders; sophisticated navy and graphite, tasteful cyan/violet light, restrained orange accents, cinematic textures, prominent product or team scene; absolutely no gigantic badges or neon icons.'
    :'Sophisticated ecommerce editorial still-life or human collaboration, deep teal/green, restrained peach and coral accents, luminous realistic objects, studio light and ample uncluttered space, not generic digital brains or flat abstract geometry.'
  return [
    'One PREMIUM high-end editorial commercial PHOTOGRAPH for '+brand+'. '+(mode==='blog-cover'?'Compose a horizontal 3:2 editorial hero, subject safely inside the central 16:9 crop.':'Compose for a portrait or square crop, keeping the focal subject inside the central safe area.'),
    mode==='blog-cover'?'Real ecommerce workplace. Concrete scene for this topic: '+blogCoverScene(topic,concept,date).scene+', with '+blogCoverScene(topic,concept,date).protagonist+'. Do NOT repeat the generic woman-in-profile at two monitors with a clothing catalog; no scales, legal symbols, decorative still life or generic metaphors.':visualBriefForBrand(brandSlug,topic,mode),
    mode==='blog-cover'?'Deep teal, restrained coral, authentic editorial photography; topic first, aesthetic second.':visualBenchmark,
    'Specific article/post topic: '+String(topic).slice(0,180)+'.',
    'Creative concept: '+String(concept).slice(0,330)+'.',
    mode==='blog-cover'?'Show the actual subject and action named above; distinct scenes, protagonists and viewpoints for distinct articles, never the same desk-and-monitors composition twice in a row.':'',
    visualNotes?'Creative references approved by the brand art director (STYLE only, do not copy existing artwork): '+visualNotes+'.':'',
    'A believable physical scene, premium authentic photographic lighting and coherent materials.',
    mode==='blog-cover'?'A distinct physical focal subject, naturally framed with balanced visual space; leave a quiet upper-left area for the small official logo applied after generation; no title overlay. Photographic realism only, absolutely no illustration, vector or CGI.':'One distinct focal subject placed in the RIGHT THIRD of the frame; LEFT 60% quiet and DARK for large overlaid typography.',
    'No words, letters, text, logos, labels, UI screen text, watermarks, fake metrics or numbers.',
    'Avoid flat gradients, huge geometric shapes, generic stock-style icons, repetitive compositions.',
    'Composition seed: '+String(date).slice(0,30)+'; concept variation '+attempt+'.',
    attempt>1?'Correct these problems in a NEW scene: '+String(feedback).slice(0,420):'',
  ].filter(Boolean).join(' ')
}
export function verifiedUnitImagePrice(entry){
  const prices=[entry?.pricing?.image,entry?.pricing?.per_image,entry?.pricing?.output_image]
    .filter(x=>x!==undefined&&x!==null).map(Number).filter(Number.isFinite)
  if(entry?.type!=='image'||entry?.pricing?.varies_by_provider===true||prices.length===0)return null
  // Default requested size 1024x1024; dimension-specific tariffs may be higher.
  const tiers=entry?.pricing?.image_dimension_quality_pricing||[]
  const sizePrice=Array.isArray(tiers)?tiers.find(x=>x.size==='1024x1024')?.cost:null
  const cost=Math.max(...prices,...(sizePrice!==null&&sizePrice!==undefined?[Number(sizePrice)]:[]))
  return Number.isFinite(cost)&&cost>=0?cost:null
}
// OpenAI publishes the following GPT Image 2 output estimates for these fixed
// sizes and qualities. The live catalog is checked for token rate changes.
// https://developers.openai.com/api/docs/guides/image-generation#historical-output-costs
// Estimates are not provider-enforced caps; the Gateway team budget is separate.
const GPT2_OUTPUT_USD={
  '1024x1024':{low:0.006,medium:0.053},
  '1024x1536':{low:0.005,medium:0.041},
  '1536x1024':{low:0.005,medium:0.041},
}
export function imageRequestConfig(env=process.env){
  const model=env.SOCIAL_AGENT_IMAGE_MODEL||PREMIUM_IMAGE_MODEL
  if(model!==PREMIUM_IMAGE_MODEL&&!OPTIONAL_IMAGE_MODELS.has(model))
    throw Error('Modelo de imagem nao aprovado')
  const quality=env.SOCIAL_AGENT_IMAGE_QUALITY||(env.SOCIAL_AGENT_IMAGE_TIER==='economy'?'low':'medium')
  const size=env.SOCIAL_AGENT_IMAGE_SIZE||'1024x1536'
  if(!Object.hasOwn(GPT2_OUTPUT_USD,size)||!['low','medium'].includes(quality))
    throw Error('Resolucao ou qualidade de imagem sem estimativa aprovada')
  const configured=Number(env.SOCIAL_AGENT_IMAGE_MAX_USD??MAX_UNIT_USD)
  if(!Number.isFinite(configured)||configured<=0||configured>MAX_UNIT_USD)
    throw Error('Teto de imagem invalido ou acima do aprovado')
  return {model,quality,size,maxUsd:configured}
}
export function estimatedGptImageCost(entry,config,prompt){
  if(entry?.id!==config.model||entry?.type!=='image'||entry?.pricing?.varies_by_provider===true)return null
  const input=Number(entry?.pricing?.input),output=Number(entry?.pricing?.output)
  if(!Number.isFinite(input)||input<=0||!Number.isFinite(output)||output<=0)return null
  // UTF-8 bytes are a deliberately conservative text-token proxy; no image inputs.
  const textCost=(Buffer.byteLength(prompt,'utf8')+64)*input
  if(config.model===PREMIUM_IMAGE_MODEL){
    if(input>0.000005||output>0.00003)return null
    const estimate=GPT2_OUTPUT_USD[config.size]?.[config.quality]
    return typeof estimate==='number'?estimate+textCost:null
  }
  // Flare token counts differ; require a verified size AND quality-specific
  // quote in the live catalog. Do not reuse GPT Image 2 output estimates.
  const rows=entry.pricing.image_dimension_quality_pricing
  const quote=Array.isArray(rows)?rows.find(x=>x.size===config.size&&x.quality===config.quality):null
  const price=Number(quote?.cost)
  return quote&&Number.isFinite(price)&&price>0?price+textCost:null
}
export function gptImageRequest(config,prompt){
  return {model:config.model,prompt,n:1,size:config.size,quality:config.quality,output_format:'png'}
}
async function models(){
  const res=await fetch(GATEWAY+'/models',{cache:'no-store',signal:AbortSignal.timeout(12000)})
  if(!res.ok)throw Error('Catalogo de precos de imagem indisponivel')
  const list=await res.json()
  return Array.isArray(list?.data)?list.data:[]
}
async function visualReview(apiKey,buffer,topic,brandSlug,references,mode,concept=''){
  const preview=await sharp(buffer).rotate().resize(mode==='blog-cover'?780:520,520,{fit:'cover'}).jpeg({quality:72}).toBuffer()
  const parts=[
    {type:'text',text:[
      'Você é diretor de arte publicitário. Avalie a FOTO 1 (nova proposta) para a marca '+brandSlug,
      'e tema '+String(topic).slice(0,180)+'. Resumo: '+String(concept).slice(0,260)+'. Se existir FOTO 2, ela é referência de ESTILO, não arte para copiar.',
      'Critérios: cena realista, coerência temática, refinamento fotográfico; reprove ilustração, vetor e CGI.',
      mode==='blog-cover'?'Enquadramento editorial horizontal equilibrado. A ação concreta descrita no título e resumo precisa ser reconhecível; balanças, símbolos jurídicos, objetos decorativos ou metáforas genéricas sem a atividade específica são falha crítica. Sem texto, marcas ou interfaces falsas.':'Protagonista à DIREITA, 60% à esquerda escuro e livre para título; sem texto, números, marcas, logos, watermarks ou interfaces falsas.',
      mode==='blog-cover'?'Meta 65. Marque critical=true somente para ausência de fotografia realista, cena sem relação com o tema, marca falsa, texto enganoso, deformação grave ou conteúdo impróprio. Composição, estilo, iluminação e texto incidental neutro são observações. Retorne SOMENTE JSON {"critical":boolean,"score":numero_de_0_a_100,"issues":["observação"]}.':'Reprove colagens de objetos deformados e visual genérico. Retorne SOMENTE JSON {"approved":boolean,"score":numero_de_0_a_100,"issues":["problema concreto"]}. Aprovar somente com nota >= 70 e sem violação de posicionamento, texto indevido ou falsa marca.',
    ].join(' ')},
    {type:'image_url',image_url:{url:'data:image/jpeg;base64,'+preview.toString('base64')}},
  ]
  const ref=approvedCreativeReferences(references)[0]
  if(ref)parts.push({type:'image_url',image_url:{url:ref.url}})
  const res=await fetch(GATEWAY+'/chat/completions',{
    method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
    body:JSON.stringify({model:VISUAL_REVIEW_MODEL,messages:[{role:'user',content:parts}],
      response_format:{type:'json_object'},max_completion_tokens:330}),
    cache:'no-store',signal:AbortSignal.timeout(40000),
  })
  if(!res.ok)throw Error('Revisao visual indisponivel HTTP '+res.status)
  const data=await res.json()
  let parsed
  try{parsed=JSON.parse(String(data?.choices?.[0]?.message?.content||''))}catch{throw Error('Avaliacao visual sem JSON')}
  const score=Number(parsed?.score)
  const issues=Array.isArray(parsed?.issues)?parsed.issues.map(x=>String(x).slice(0,100)).slice(0,4):[]
  if(mode==='blog-cover'){
    const decision=assessPremiumVisual(parsed)
    return {approved:decision.preferred,usable:decision.usable,score,issues}
  }
  if(!Number.isFinite(score)||score<0||score>100||typeof parsed?.approved!=='boolean')
    throw Error('Avaliacao visual invalida')
  return {approved:parsed.approved&&score>=70,score,issues}
}
async function technicalPhotoReview(buffer){
  if(!Buffer.isBuffer(buffer)||buffer.length<8000||buffer.length>12*1024*1024)
    throw Error('Fotografia fora do tamanho permitido')
  const meta=await sharp(buffer).metadata()
  if((meta.width||0)<700||(meta.height||0)<700)throw Error('Foto de baixa resolucao')
  const stats=await sharp(buffer).resize(128,128,{fit:'fill'}).stats()
  if(stats.channels.slice(0,3).every(x=>x.stdev<10))throw Error('Fotografia sem detalhes')
}
export async function generateEditorialPhoto({brandSlug,topic,concept='',date='',mode='social',references=[]}){
  if((mode==='blog-cover'?process.env.CONTENT_AGENT_IMAGE_ENABLED:process.env.SOCIAL_AGENT_IMAGES_ENABLED)!=='true')throw Error('Geracao de imagens desabilitada')
  const apiKey=process.env.AI_GATEWAY_API_KEY||process.env.VERCEL_OIDC_TOKEN
  if(!apiKey)throw Error('Gateway de imagens sem autenticacao')
  const config=imageRequestConfig(mode==='blog-cover'?{SOCIAL_AGENT_IMAGE_MODEL:PREMIUM_IMAGE_MODEL,SOCIAL_AGENT_IMAGE_SIZE:'1536x1024',SOCIAL_AGENT_IMAGE_QUALITY:'medium',SOCIAL_AGENT_IMAGE_MAX_USD:process.env.SOCIAL_AGENT_IMAGE_MAX_USD}:process.env)
  const imageModel=config.model
  const catalog=await models()
  const entry=catalog.find(x=>x.id===imageModel)
  const review=catalog.find(x=>x.id===VISUAL_REVIEW_MODEL)
  if(review?.type!=='language'||!review.modalities?.input?.includes('image'))
    throw Error('Modelo de revisao visual indisponivel')
  let feedback='',lastScore=0,estimatedTotal=0,usableFallback=null
  for(let attempt=1;attempt<=MAX_ATTEMPTS;attempt++){
    try{
    const prompt=creativeBrief({brandSlug,topic,concept,date,mode,references,attempt,feedback})
    const unitPrice=estimatedGptImageCost(entry,config,prompt)
    if(unitPrice===null||unitPrice>config.maxUsd)
      throw Error('Tarifa de imagem sem estimativa valida ou acima do teto aprovado')
    estimatedTotal+=unitPrice
    const response=await fetch(GATEWAY+'/images/generations',{
      method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
      body:JSON.stringify(gptImageRequest(config,prompt)),
      cache:'no-store',signal:AbortSignal.timeout(110000),
    })
    if(!response.ok)throw Error('Geracao GPT Image HTTP '+response.status+([401,402,403].includes(response.status)?' — confira acesso e saldo do Gateway':''))
    const data=await response.json()
    console.info('[social-studio] gpt-image usage',JSON.stringify({model:imageModel,quality:config.quality,size:config.size,estimatedCostUsd:unitPrice,inputTokens:data?.usage?.input_tokens??null,outputTokens:data?.usage?.output_tokens??null}))
    const base64=data?.data?.[0]?.b64_json
    if(typeof base64!=='string')throw Error('Imagem nao devolvida pelo modelo')
    const buffer=Buffer.from(base64,'base64')
    await technicalPhotoReview(buffer)
    const verdict=await visualReview(apiKey,buffer,topic,brandSlug,references,mode,concept)
    lastScore=verdict.score
    const sample={buffer,model:imageModel,prompt,score:verdict.score,attempts:attempt,maximumEstimatedImageCostUsd:Number(estimatedTotal.toFixed(3))}
    if(verdict.approved)return sample
    if(mode==='blog-cover'&&verdict.usable&&(!usableFallback||sample.score>usableFallback.score))usableFallback=sample
    feedback=verdict.issues.join('; ')||'insufficient photographic composition'
    }catch(error){if(!usableFallback)throw error;break}
  }
  if(usableFallback){
    console.info('[blog-cover] aesthetic advisory accepted',JSON.stringify({brandSlug,score:usableFallback.score,target:PREMIUM_VISUAL_TARGET}))
    return {...usableFallback,maximumEstimatedImageCostUsd:Number(estimatedTotal.toFixed(3))}
  }
  throw Error('Revisao visual reprovou as '+MAX_ATTEMPTS+' propostas; ultima nota '+lastScore)
}
