import {makeSocialSvg,verifySocialVisual,rasterizeSocialSvg} from './social-media-render.mjs'
import sharp from 'sharp'

const pkg={title:'IA no e-commerce: métricas e testes de conversão',sourceSlug:'ia-metricas'}
const checks=[
  {name:'carousel',frame:{kind:'insight',title:'Como medir resultados de uma operação?',text:'Defina critérios, indicadores, responsáveis e acompanhe cada etapa com consistência.'},size:[1080,1350]},
  {name:'story',frame:{kind:'hook',title:'O que você precisa medir na sua operação?',text:'Confira os insights do artigo completo.'},size:[1080,1920]}
]
for(const test of checks){
  const xml=makeSocialSvg(pkg,test.frame,test.name,0,4)
  const png=rasterizeSocialSvg(xml,test.size[0],test.size[1])
  const metadata=await sharp(png).metadata()
  if(png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||
     metadata.width!==test.size[0]||metadata.height!==test.size[1])throw new Error('Invalid '+test.name+' output')
  console.info('[social-media-selftest]',test.name,metadata.width+'x'+metadata.height,png.length+' bytes')
}

const covers=Array.from({length:4},(_,i)=>
 makeSocialSvg(pkg,{kind:'insight',title:'Reveja a experiência de compra',
 text:'Explique a oferta, simplifique escolhas e cuide do atendimento.'},'carousel',i,8))
if(new Set(covers).size!==4)throw Error('Repeated carousel composition')
const photoLayer=makeSocialSvg(pkg,{kind:'cover',title:'Marketing com foco no cliente'},
 'carousel',0,8,true)
if(!photoLayer.includes('data-official-eyagencia-logo'))throw Error('EYAGENCIA official cover logo missing')
if(makeSocialSvg(pkg,{kind:'insight',title:'Dados'},'carousel',1,8).includes('data-official-eyagencia-logo'))throw Error('Logo repeated inside carousel')
const layerPng=rasterizeSocialSvg(photoLayer,1080,1350)
const samplePhoto=await sharp({create:{width:1080,height:1350,channels:3,
 background:{r:39,g:60,b:65}}}).png().toBuffer()
const composed=await sharp(samplePhoto).composite([{input:layerPng}]).png().toBuffer()
if((await sharp(composed).metadata()).height!==1350)throw Error('Photo overlay failed')
console.info('[social-art-v2] four variants and photo/text separation passed without network or Meta')


const premiumEy=makeSocialSvg(pkg,{kind:'cover',title:'Como transformar dados em decisões reais?'},'carousel',0,8,false)
if(!premiumEy.includes('premiumBg') || premiumEy.includes('width="705" height="775"'))
  throw Error('EYAGENCIA blog is still using generic opaque text cards')
if(!premiumEy.includes('premiumShadow'))throw Error('Editorial focal object missing')
const premiumPhoto=makeSocialSvg(pkg,{kind:'cover',title:'Uma estratégia para cada desafio'},'carousel',0,8,true)
if(!premiumPhoto.includes('premiumPhotoTint') || premiumPhoto.includes('fill="#06222a" opacity=".76"'))
  throw Error('Photographic cover still has oversized text overlay card')
console.info('[art-direction-v3] EYAGENCIA carousel art and photo treatment passed')

/* Regression: the old white-pixel test rejected short, fully accented covers.
   Compare the actual image and exact no-headline background on a bright photo. */
for(const kind of ['carousel','story']){
  const height=kind==='story'?1920:1350
  const frame={kind:'cover',title:'Dados reais',text:'Confira o artigo completo.'}
  const base=await sharp({create:{width:1080,height,channels:3,background:'#ffffff'}}).png().toBuffer()
  const render=async layer=>rasterizeSocialSvg(makeSocialSvg(pkg,frame,kind,0,8,true,layer),1080,height)
  const compose=async layer=>sharp(base).composite([{input:await render(layer)}]).png().toBuffer()
  const mask=await render('headline-mask')
  const background=await compose('background')
  const final=await compose('full')
  await verifySocialVisual(final,kind,mask,background)
  let rejected=false
  try {await verifySocialVisual(background,kind,mask,background)}
  catch(error){rejected=String(error.message).includes('contrast/glyph QA')}
  if(!rejected)throw Error('Missing headline was not rejected')
}
console.info('[social-contrast-regression] short accent covers on bright photos pass; absent headlines fail')
