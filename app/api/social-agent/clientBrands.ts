import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import sharp from 'sharp'
import {writeClient} from '../../../sanity/lib/writeClient'
import {renderBrandArt} from '../../../scripts/render-brand-art.mjs'
import {CLIENT_BRANDS,clientEditorial,makeClientBrandSlideSvg} from '../../../scripts/client-brand-social.mjs'
import {publishInstagramCarousel,publishFacebookCarousel} from './engine'

type Result={brand:string;status:string;detail?:string}
type Config={name:string;logo:string;[key:string]:unknown}
type SocialBrand={
  _id:string; name:string; enabled:boolean;
  instagramEnabled?:boolean; facebookEnabled?:boolean
}

const GRAPH='https://graph.facebook.com/v26.0/'
const TARGETS=[
  {slug:'mamedes-papeis',aliases:['mamedes-papeis','mamedes','mamedes-papeis-loja'],suffix:'MAMEDES_PAPEIS'},
  {slug:'soller-embalagens',aliases:['soller-embalagens','soller'],suffix:'SOLLER_EMBALAGENS'},
] as const

function dayInBrazil(now:Date){
  const parts=new Intl.DateTimeFormat('en-US',{
    timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',
  }).formatToParts(now)
  const value=(key:string)=>parts.find(x=>x.type===key)?.value||''
  return {day:value('year')+'-'+value('month')+'-'+value('day'),monday:value('weekday')==='Mon'}
}

async function ensureBrand(target:typeof TARGETS[number]):Promise<SocialBrand>{
  const existing=await writeClient.fetch<SocialBrand|null>(
    '*[_type=="socialBrand" && slug.current in $slugs][0]{_id,name,enabled,instagramEnabled,facebookEnabled}',
    {slugs:[...target.aliases]})
  if(existing)return existing
  const identity=CLIENT_BRANDS[target.slug] as Config
  const id='social-brand-'+target.slug
  await writeClient.createIfNotExists({
    _id:id,_type:'socialBrand',
    name:identity.name,slug:{_type:'slug',current:target.slug},
    enabled:true,instagramEnabled:true,facebookEnabled:true,
    brandGuide:'Material editorial institucional. Utilizar o logotipo original da marca sem redesenhar. Conteúdo alternado entre motivação e curiosidades sobre embalagens, sem ofertas, preços, percentuais, promessas ou fatos inventados.',
    audience:'Empreendedores, comerciantes e profissionais de alimentação e embalagens.',
    topics:['Motivação de segunda-feira','Curiosidades de embalagens','Boas práticas de organização'],
    verifiedFacts:[],days:['1'],createdAt:new Date().toISOString(),
  })
  return {_id:id,name:identity.name,enabled:true,instagramEnabled:true,facebookEnabled:true}
}

async function verifiedMetaAccounts(pageId:string,instagramId:string,token:string){
  const response=await fetch(GRAPH+pageId+'?fields=id,instagram_business_account{id}',{
    headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000),
  })
  const info=await response.json().catch(()=>({})) as {
    id?:string;instagram_business_account?:{id?:string}
  }
  return response.ok&&info.id===pageId&&info.instagram_business_account?.id===instagramId
}

async function uploadSlides(slug:string,day:string){
  const plan=clientEditorial(slug,day)
  const identity=CLIENT_BRANDS[slug] as Config
  const original=readFileSync(join(process.cwd(),'public',identity.logo))
  const logo=await sharp(original).resize(420,120,{fit:'contain'}).png().toBuffer()
  const urls:string[]=[],assetIds:string[]=[]
  for(let i=0;i<plan.slides.length;i++){
    const slide=plan.slides[i]
    const svg=makeClientBrandSlideSvg({
      slug,day,kind:plan.kind,slide:i+1,headline:slide.headline,detail:slide.detail,
    })
    let png=await renderBrandArt(svg)
    if(i===0||i===7)png=await sharp(png).composite([
      {input:logo,left:107,top:68},
    ]).png().toBuffer()
    const asset=await writeClient.assets.upload('image',png,{
      filename:'sophia-'+slug+'-'+day+'-slide-'+(i+1)+'.png',
      contentType:'image/png',
    })
    const url=new URL(asset.url)
    if(url.protocol!=='https:'||url.hostname!=='cdn.sanity.io')
      throw Error('client_media_host_untrusted')
    url.searchParams.set('fm','jpg')
    url.searchParams.set('w','1080')
    url.searchParams.set('h','1080')
    url.searchParams.set('fit','crop')
    urls.push(url.toString());assetIds.push(asset._id)
  }
  return {plan,urls,assetIds}
}

async function processClient(target:typeof TARGETS[number],day:string):Promise<Result>{
  const brand=await ensureBrand(target)
  if(!brand.enabled)return {brand:brand.name,status:'disabled'}
  if(brand.instagramEnabled!==true||brand.facebookEnabled!==true)
    return {brand:brand.name,status:'channels-disabled'}
  const pageId=process.env['SOCIAL_META_PAGE_ID_'+target.suffix]
  const instagramId=process.env['SOCIAL_META_INSTAGRAM_ID_'+target.suffix]
  const token=process.env['SOCIAL_META_PAGE_TOKEN_'+target.suffix]
  if(!pageId||!instagramId||!token||!/^\d+$/.test(pageId)||!/^\d+$/.test(instagramId))
    return {brand:brand.name,status:'credentials-missing'}
  if(!await verifiedMetaAccounts(pageId,instagramId,token))
    return {brand:brand.name,status:'meta-identity-unverified'}

  const id='social-client-'+target.slug+'-'+day
  if(await writeClient.fetch<boolean>('defined(*[_id==$id][0]._id)',{id}))
    return {brand:brand.name,status:'already-processed'}

  const plan=clientEditorial(target.slug,day)
  try {
    await writeClient.create({
      _id:id,_type:'socialPublication',brandId:brand._id,brandName:brand.name,
      day,topic:plan.topic,status:'reserved',attempts:1,createdAt:new Date().toISOString(),
    })
  } catch {return {brand:brand.name,status:'already-reserved'}}

  try {
    await writeClient.patch(id).set({status:'generating'}).commit()
    const media=await uploadSlides(target.slug,day)
    await writeClient.patch(id).set({
      caption:plan.caption,imageUrl:media.urls[0],imageAssetId:media.assetIds[0],
      format:'carousel',slideCount:8,carouselImages:media.urls,carouselAssetIds:media.assetIds,
    }).commit()
    // Bloqueio anti-duplicação antes de qualquer chamada de publicação na Meta.
    await writeClient.patch(id).set({
      status:'publishing',publishStartedAt:new Date().toISOString(),
    }).commit()
    const errors:string[]=[]
    let instagramPostId:string|null=null
    let facebookPostId:string|null=null
    try {
      instagramPostId=await publishInstagramCarousel(instagramId,token,media.urls,plan.caption)
      await writeClient.patch(id).set({instagramPostId}).commit()
    } catch(e){errors.push('Instagram: '+(e instanceof Error?e.message.slice(0,140):'falha'))}
    try {
      facebookPostId=await publishFacebookCarousel(pageId,token,media.urls,plan.caption)
      await writeClient.patch(id).set({facebookPostId}).commit()
    } catch(e){errors.push('Facebook: '+(e instanceof Error?e.message.slice(0,140):'falha'))}
    const status=!(instagramPostId||facebookPostId)?'failed':errors.length?'partial':'published'
    await writeClient.patch(id).set({
      status,errors,finishedAt:new Date().toISOString(),
    }).commit()
    return {brand:brand.name,status,detail:errors.join(' | ').slice(0,220)||undefined}
  } catch(e) {
    const reason=e instanceof Error?e.message.slice(0,180):'erro'
    await writeClient.patch(id).set({
      status:'blocked',errors:[reason],finishedAt:new Date().toISOString(),
    }).commit().catch(()=>{})
    return {brand:brand.name,status:'blocked',detail:reason}
  }
}

export async function runClientBrandPublishing(now=new Date()){
  if(process.env.VERCEL_ENV!=='production'||
    process.env.SOCIAL_AGENT_ENABLED!=='true'||
    process.env.SOCIAL_AGENT_AUTOPUBLISH_ENABLED!=='true'||
    !process.env.SANITY_API_WRITE_TOKEN)
    return {enabled:false,results:[] as Result[]}
  const {day,monday}=dayInBrazil(now)
  if(!monday)return {enabled:true,day,results:[] as Result[]}
  const results:Result[]=[]
  // Sequencial para não exceder o orçamento de execução renderizando duas marcas em paralelo.
  for(const target of TARGETS){
    try{results.push(await processClient(target,day))}
    catch(e){results.push({
      brand:CLIENT_BRANDS[target.slug].name,status:'blocked',
      detail:e instanceof Error?e.message.slice(0,140):'erro',
    })}
  }
  return {enabled:true,day,results}
}
