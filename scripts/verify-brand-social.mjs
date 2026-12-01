import {makeBrandSocialSvg,makeBrandMotivationSvg,supportedBrandSlug} from './brand-social-visual.mjs'
import {ART_DIRECTION_VERSION,BRAND_ART_DIRECTION,premiumComposition} from './premium-social-scene.mjs'
import sharp from 'sharp'
import {renderBrandArt} from './render-brand-art.mjs'
const subjects=[
 {slug:'velo-delivery',topic:'Como organizar o cardápio digital para delivery',motif:'CARDÁPIO DIGITAL'},
 {slug:'velo-delivery',topic:'Como acompanhar o estoque do restaurante',motif:'ESTOQUE &amp; OPERAÇÃO'},
 {slug:'eyagencia',topic:'SEO e busca inteligente para e-commerce',motif:'BUSCA &amp; SEO'},
 {slug:'eyagencia',topic:'LGPD e privacidade de dados no atendimento',motif:'DADOS &amp; PRIVACIDADE'},
]
const previews=[]
for(const {slug,topic,motif} of subjects){
 if(!supportedBrandSlug(slug))throw Error('Missing brand: '+slug)
 const svg=makeBrandSocialSvg({slug,topic,date:'2026-10-27',cover:true})
 if(!svg.includes(motif))throw Error('Wrong subject treatment: '+topic)
 if(slug==='velo-delivery'&&!svg.includes('data-official-velo-logo'))
   throw Error('Official Velo logo missing from cover')
 const buffer=await renderBrandArt(svg)
 const meta=await sharp(buffer).metadata()
 if(meta.width!==1080||meta.height!==1080||buffer.length<5000)throw Error('Bad output: '+topic)
 previews.push({slug,topic,kb:Math.round(buffer.length/1024)})
}
if(makeBrandSocialSvg({slug:'velo-delivery',topic:subjects[0].topic})===makeBrandSocialSvg({slug:'velo-delivery',topic:subjects[1].topic}))throw Error('Reused cover')
console.log('[brand-social-visual] glyph and layout gate passed',JSON.stringify(previews))

const noLogoOnInside=makeBrandSocialSvg({
 slug:'velo-delivery',topic:'Dica prática: organize os pedidos',date:'2026-11-09-slide-2',cover:false,
})
if(noLogoOnInside.includes('data-official-velo-logo'))throw Error('Velo logo repeated on inner slides')
const coverMotivation=makeBrandMotivationSvg({
 slug:'velo-delivery',topic:'Bom dia. Gestão e boas entregas.',date:'2026-11-09',cover:true,
})
const innerMotivation=makeBrandMotivationSvg({
 slug:'velo-delivery',topic:'Organize sua equipe com cuidado.',date:'2026-11-09-2',cover:false,
})
if(!coverMotivation.includes('data-official-velo-logo')||
    innerMotivation.includes('data-official-velo-logo'))
  throw Error('Motivational logo placement incorrect')
await renderBrandArt(coverMotivation)
await renderBrandArt(innerMotivation)
const photography=await sharp({create:{width:1200,height:1200,channels:3,
 background:{r:18,g:43,b:72}}}).png().toBuffer()
const photoCover=await renderBrandArt(makeBrandSocialSvg({
 slug:'velo-delivery',topic:'Produção organizada e pedidos no horário',
 date:'2026-11-09',cover:true,photographic:true,
}),{backgroundBuffer:photography})
if((await sharp(photoCover).metadata()).width!==1080)throw Error('Photographic composition invalid')
console.log('[brand-social-art-v2] cover-only official logo, photography composite and glyph QA passed')


if(ART_DIRECTION_VERSION!=='premium-social-v3') throw Error('Art direction version mismatch')
if(!BRAND_ART_DIRECTION['velo-delivery'] || !BRAND_ART_DIRECTION.eyagencia)
  throw Error('Both branded creative playbooks required')
for(const slug of ['velo-delivery','eyagencia']){
  const svg=makeBrandSocialSvg({slug,topic:'Como construir confiança e relacionamento',date:'2026-11-16',cover:true})
  if(!svg.includes('premiumBg') || !svg.includes('premiumShadow'))
    throw Error('Premium editorial scene missing '+slug)
  const motivation=makeBrandMotivationSvg({slug,topic:'Comece com disciplina e propósito.',cover:true,date:'2026-11-16'})
  if(!motivation.includes('premiumBg') || motivation.includes('id="sky"'))
    throw Error('Generic sunrise layout still active '+slug)
  const photo=makeBrandSocialSvg({slug,topic:'Organize os pedidos e o atendimento',date:'2026-11-16',cover:true,photographic:true})
  if(!photo.includes('premiumBlend') || photo.includes('<rect x="62" y="255"'))
    throw Error('Photographic overlay should be editorial and keep the focal scene '+slug)
}
const uniqueScenes=new Set(Array.from({length:5},(_,i)=>premiumComposition({
  slug:'eyagencia',topic:'SEO para pequenos negócios',date:'2026-11-'+String(i+12),mode:'blog',
})))
if(uniqueScenes.size<3) throw Error('Insufficient creative variation')
console.log('[art-direction-v3] brand playbooks, photo treatments and layout variety passed')

const {buildVeloBlogFrames,makeVeloBlogSvg}=await import('./velo-blog-editorial.mjs')
const {renderBrandStoryArt}=await import('./render-brand-art.mjs')
const article={
 title:'SEO local para restaurantes com canal próprio',
 excerpt:'Informações completas ajudam os clientes a localizar o restaurante com facilidade.',
 sections:[
  {title:'Por que o SEO local é essencial?',text:'Revise o nome, endereço e telefone do restaurante nos canais digitais. Confira os horários antes de cada feriado para evitar dúvidas.'},
  {title:'Como o canal próprio impulsionas as buscas locais',text:'Mantenha o cardápio acessível pelo celular e atualizado para os clientes. Responda às perguntas sobre as opções e as formas de entrega.'},
  {title:'Métricas e próximos testes',text:'Acompanhe as dúvidas recebidas no atendimento e registre melhorias. Revise as informações públicas sempre que houver mudança na operação.'}
 ]}
const editorial=buildVeloBlogFrames(article)
if(editorial.length!==8||new Set(editorial.slice(1,7).map(x=>x.body)).size!==6||
   editorial.some(x=>/impulsionas|…|\.\.\./i.test(x.heading+' '+x.body)))
 throw Error('Velo editorial text must be complete and unique')
const svgs=editorial.map((frame,i)=>makeVeloBlogSvg(frame,i,{photo:i===0}))
for(const [i,svg] of svgs.entries()){
  if(svg.includes('data-official-velo-logo')!==(i===0||i===7))
    throw Error('Velo editorial logo placement')
  if(svg.includes('id="cover"')!==(i===0))throw Error('Velo photo must appear only on the cover')
  await renderBrandArt(svg,i===0?{backgroundBuffer:photography}:{})
}
const story=await renderBrandStoryArt(makeVeloBlogSvg(editorial[0],0,{story:true}))
if((await sharp(story).metadata()).height!==1920)throw Error('Velo editorial story invalid')
console.info('[velo-blog-editorial] distinct complete copy, eight layouts, cover only photo and vertical story passed')
