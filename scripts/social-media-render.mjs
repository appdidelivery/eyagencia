import {premiumComposition,ART_DIRECTION_VERSION} from './premium-social-scene.mjs'
import {generateEditorialPhoto} from './creative-studio.mjs'
import {officialBrandLogoSvg} from './official-brand-logo.mjs'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {Resvg} from '@resvg/resvg-js'

// Use the same bundled font for the visible art, baseline and glyph mask.
// Never depend on Fontconfig or fonts installed on the serverless host.
export function rasterizeSocialSvg(svg,width,height){
  const root=join(process.cwd(),'node_modules','@expo-google-fonts','noto-sans')
  const fontFiles=[join(root,'400Regular','NotoSans_400Regular.ttf'),join(root,'700Bold','NotoSans_700Bold.ttf')]
  if(!fontFiles.every(file=>existsSync(file)))throw Error('Social visual bundled font unavailable')
  const explicit=svg.replace(/font-family="(?:Arial,DejaVu Sans,sans-serif|Arial,sans-serif)"/g,'font-family="Noto Sans"')
  const image=new Resvg(explicit,{font:{fontFiles,loadSystemFonts:false,defaultFontFamily:'Noto Sans'},textRendering:2}).render()
  if(image.width!==width||image.height!==height)throw Error('Social visual dimensions failed QA')
  return Buffer.from(image.asPng())
}
const VERSION='premium-gpt-image-v4'
const API='v2026-07-01'
function settings(){
  const project=process.env.NEXT_PUBLIC_SANITY_PROJECT_ID
  const dataset=process.env.NEXT_PUBLIC_SANITY_DATASET
  const token=process.env.SANITY_API_WRITE_TOKEN
  if(!project||!dataset||!token)throw Error('Sanity configuration incomplete')
  return {project,dataset,token,root:`https://${project}.api.sanity.io/${API}`}
}
function xml(value) {
  return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
}
function str(value,limit=210) {
  const v=String(value||'').replace(/\s+/g,' ').trim()
  return v.length>limit ? v.slice(0,limit).replace(/\s+\S*$/,'').trim()+'…' : v
}
function wrap(value,width=24,max=6){
  const words=str(value,240).split(/\s+/).filter(Boolean), result=[]
  let line=''
  for(const word of words){
    const next=line?line+' '+word:word
    if(line&&next.length>width){result.push(line);line=word}else line=next
  }
  if(line)result.push(line)
  if(result.length>max){
    const clipped=result.slice(0,max)
    clipped[max-1]=clipped[max-1].replace(/[.,:;\s]+$/,'')+'…'
    return clipped
  }
  return result
}
function hash(input) {
  let n=2166136261
  for(let i=0;i<input.length;i++)n=Math.imul(n^input.charCodeAt(i),16777619)
  return n>>>0
}
function visualTheme(name) {
  const t=name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  if(/lgpd|privacidade|dados|governanca/.test(t))return {bg:'#0c2630',alt:'#1b5c54',accent:'#77ddbb',label:'DADOS E GOVERNANÇA'}
  if(/seo|busca|geo|aeo/.test(t))return {bg:'#0a2f35',alt:'#275c58',accent:'#bce9dd',label:'SEO E DESCOBERTA'}
  if(/indicador|metrica|avaliar|conversao|performance/.test(t))return {bg:'#0e2937',alt:'#295b6d',accent:'#f2ab83',label:'ANÁLISE E RESULTADOS'}
  return {bg:'#0b2b2b',alt:'#28615b',accent:'#a2e8d4',label:'ESTRATÉGIA DIGITAL'}
}
function titleSvg(lines,x,y,size,color,lineHeight,lastAccent='') {
  return lines.map((line,i)=>`<text x="${x}" y="${y+i*lineHeight}" fill="${lastAccent&&i===lines.length-1?lastAccent:color}" font-size="${size}" font-weight="800" font-family="Arial,DejaVu Sans,sans-serif">${xml(line)}</text>`).join('')
}
export function makeSocialSvg(pkg,frame,format,index,count,usePhoto=false,layer='full') {
  const story=format==='story',width=1080,height=story?1920:1350
  const theme=visualTheme(pkg.title||'')
  const seed=hash(pkg.sourceSlug||pkg.title||'eyagencia')
  const variant=(seed+index)%4
  const section=String(frame.kind||'insight').toLowerCase()
  const cover=['cover','hook'].includes(section)
  const cta=section==='cta'
  const headline=str(frame.title||pkg.title||'Radar de Conteúdo',115)
  const content=str(frame.text||'',180)
  const title=wrap(headline,story?20:21,cover?5:4)
  const preferredSize=title.length>=5?64:title.length>=4?70:cover?84:78
  const longest=Math.max(1,...title.map(line=>Array.from(line).length))
  const size=Math.min(preferredSize,Math.floor(850/(longest*.65)))
  const y0=story?610:420
  const lineHeight=size+24
  const detailStart=y0+title.length*lineHeight+54
  const detailSize=story?40:37
  const footer=story?1710:1210
  const remaining=footer-detailStart-100
  const detailLines=Math.max(1,Math.min(4,Math.floor(remaining/(detailSize+20))))
  const detail=wrap(content,story?34:34,detailLines)
  const artX=story?665:710,artY=story?1260:870
  const decorative=[
    `<circle cx="${artX+110}" cy="${artY}" r="195" stroke="${theme.accent}" stroke-width="15" fill="none" opacity=".57"/><circle cx="${artX+110}" cy="${artY}" r="125" stroke="#f1cfae" stroke-width="5" fill="none" opacity=".66"/>`,
    `<path d="M${artX-105} ${artY+150} L${artX+180} ${artY-160} L${artX+310} ${artY-30}" stroke="${theme.accent}" stroke-width="24" stroke-linecap="round" fill="none" opacity=".53"/>`,
    `<rect x="${artX-75}" y="${artY-155}" width="355" height="300" rx="54" transform="rotate(-11 ${artX+100} ${artY})" fill="none" stroke="${theme.accent}" stroke-width="12" opacity=".55"/>`,
    `<path d="M${artX-80} ${artY+80} L${artX+45} ${artY-40} L${artX+115} ${artY+20} L${artX+280} ${artY-145}" fill="none" stroke="${theme.accent}" stroke-width="16" stroke-linejoin="round" stroke-linecap="round"/>`,
  ][variant]
  const accent=variant===0?'#f2ab83':variant===1?'#78e1d2':variant===2?'#bce9dd':theme.accent
  const titleColor=cover? '#ffffff':'#f7fffb'
  const supporting=cta
    ?`<text x="105" y="${Math.min(detailStart,footer-135)}" fill="#f9dfd0" font-size="${story?38:34}" font-family="Arial,sans-serif">Artigo completo no blog da EyAgencia</text>`
    :titleSvg(detail,105,detailStart,detailSize,'#e4f2f0',detailSize+20)
  const titleMarkup=titleSvg(title,105,y0,size,titleColor,lineHeight,cover?accent:'')
  if(layer==='headline-mask')return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${titleSvg(title,105,y0,size,'#ffffff',lineHeight)}</svg>`
  const photoOverlay=usePhoto
    ?`<defs><linearGradient id="premiumPhotoTint">
        <stop stop-color="#031e22" stop-opacity=".97"/>
        <stop offset=".62" stop-color="#052c31" stop-opacity=".88"/>
        <stop offset="1" stop-color="#062b2d" stop-opacity=".16"/>
      </linearGradient></defs>
      <rect width="${width}" height="${height}" fill="url(#premiumPhotoTint)"/>
      <path d="M0 ${height-140} Q570 ${height-260} 1080 ${height-150}" stroke="${accent}" stroke-width="7" fill="none" opacity=".42"/>`
    :`<rect width="${width}" height="${height}" fill="url(#bg)"/>
      <svg x="0" y="${story?395:185}" width="1080" height="1080" viewBox="0 0 1080 1080">
        ${premiumComposition({slug:'eyagencia',topic:headline,date:String(index)+'|'+pkg.sourceSlug,mode:'blog',motif:section})}
      </svg>
      <rect width="${width}" height="${height}" fill="url(#bg)" opacity=".06"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="${theme.bg}"/><stop offset="1" stop-color="${theme.alt}"/>
      </linearGradient>
    </defs>
    ${photoOverlay}
    <defs><linearGradient id="headlineScrim" x1="0" y1="0" x2="1" y2="0">
      <stop stop-color="#061f25" stop-opacity=".93"/>
      <stop offset=".76" stop-color="#061f25" stop-opacity=".85"/>
      <stop offset="1" stop-color="#061f25" stop-opacity=".24"/>
    </linearGradient></defs>
    <rect x="0" y="${y0-size-24}" width="${width}" height="${title.length*lineHeight+size+24}" fill="url(#headlineScrim)"/>
    <path d="M76 0 V${height}" stroke="${accent}" stroke-width="8" opacity=".72"/>
    <rect x="105" y="${story?332:132}" width="470" height="64" rx="17" fill="${accent}"/>
    <text x="131" y="${story?374:175}" fill="#062b32" font-size="26" font-weight="800" font-family="Arial,sans-serif">${xml(theme.label)}</text>
    ${story||index===0?officialBrandLogoSvg('eyagencia',{x:105,y:story?402:205,width:310,height:story?103:102}):`<text x="105" y="${story?500:291}" fill="${accent}" font-size="31" font-weight="700" font-family="Arial,sans-serif">INTELIGÊNCIA DIGITAL</text>`}
    <path d="M104 ${story?528:322} H644" stroke="${theme.accent}" stroke-width="6" stroke-linecap="round"/>
    ${layer==='background'?'':titleMarkup}
    ${supporting}
    <path d="M105 ${footer} H965" stroke="${accent}" stroke-width="5" opacity=".8"/>
    <text x="105" y="${footer+59}" fill="#f1fffb" font-size="28" font-weight="700" font-family="Arial,sans-serif">${xml(format==='story'?'STORY':'CARROSSEL')} · ${String(index+1).padStart(2,'0')} / ${String(count).padStart(2,'0')}</text>
    <text x="957" y="${footer+59}" text-anchor="end" fill="#f1fffb" font-size="25" font-family="Arial,sans-serif">eyagencia.com.br</text>
  </svg>`
}
async function getPackages(cfg){
  const since=new Date(Date.now()-21*86400000).toISOString()
  const groq='*[_type=="socialPackage" && defined(sourcePublishedAt) && sourcePublishedAt >= $since && state != "published" && !defined(instagramCarouselPostId) && !(publishStatus in ["publishing","published","verification_required"]) && (coalesce(mediaVersion,"") != "premium-gpt-image-v4" || coalesce(mediaStatus,"") != "rendered" || count(carouselMedia) != 8 || count(storyMedia) != 4)] | order(sourcePublishedAt desc)[0...20]{_id,_rev,title,sourceSlug,sourcePostId,carousel,stories,mediaStatus,carouselMedia,storyMedia,"heroImageUrl":*[_type=="post" && _id == ^.sourcePostId][0].mainImage.asset->url}'
  const url=new URL(cfg.root+'/data/query/'+encodeURIComponent(cfg.dataset))
  url.searchParams.set('query',groq)
  url.searchParams.set('$since',JSON.stringify(since))
  const response=await fetch(url,{headers:{Authorization:'Bearer '+cfg.token},cache:'no-store',signal:AbortSignal.timeout(30000)})
  if(!response.ok)throw Error('Social media read failed HTTP '+response.status)
  return (await response.json()).result||[]
}
async function upload(cfg,png,filename){
  const url=cfg.root+'/assets/images/'+encodeURIComponent(cfg.dataset)+'?filename='+encodeURIComponent(filename)
  const response=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+cfg.token,'Content-Type':'image/png'},body:png,signal:AbortSignal.timeout(45000)})
  if(!response.ok)throw Error('Social media upload HTTP '+response.status)
  const item=(await response.json()).document
  if(!item?._id||!item?.url)throw Error('Sanity upload returned no asset')
  return item
}
async function save(cfg,mutations){
  const response=await fetch(cfg.root+'/data/mutate/'+encodeURIComponent(cfg.dataset)+'?visibility=sync',{
    method:'POST',headers:{Authorization:'Bearer '+cfg.token,'Content-Type':'application/json'},
    body:JSON.stringify({mutations}),signal:AbortSignal.timeout(25000)
  })
  if(!response.ok)throw Error('Social media write HTTP '+response.status)
  return response.json()
}
async function approvedBlogPhoto(url) {
  if(typeof url!=='string'||!/^https:\/\/cdn\.sanity\.io\/images\//.test(url))return null
  try {
    const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(12000)})
    if(!response.ok||!/^image\/(png|jpeg|webp)(;|$)/i.test(String(response.headers.get('content-type')||'')))
      throw new Error('photo_http_or_type')
    const bytes=Buffer.from(await response.arrayBuffer())
    if(bytes.length<8000||bytes.length>12*1024*1024)throw new Error('photo_size')
    return bytes
  }catch(error){
    console.warn('[social-art] source photo unavailable; GPT cover required',
      error instanceof Error?error.message:'unknown')
    return null
  }
}
function luminance(r,g,b){
  const linear=v=>{const n=v/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4}
  return .2126*linear(r)+.7152*linear(g)+.0722*linear(b)
}
export async function verifySocialVisual(png,kind,mask,background){
  const sharp=(await import('sharp')).default
  const expectedHeight=kind==='story'?1920:1350
  const meta=await sharp(png).metadata()
  if(meta.width!==1080||meta.height!==expectedHeight)throw Error('Social visual dimensions failed QA')
  // Evaluate opaque glyph interiors on the actual final image, not RGB-white
  // pixels on a transparent overlay. Accented headlines are valid as well.
  const [fg,bg,alpha]=await Promise.all([
    sharp(png).removeAlpha().raw().toBuffer(),
    sharp(background).removeAlpha().raw().toBuffer(),
    sharp(mask).ensureAlpha().raw().toBuffer(),
  ])
  if(fg.length!==1080*expectedHeight*3||bg.length!==fg.length||
     alpha.length!==1080*expectedHeight*4)throw Error('Social visual QA buffers invalid')
  let glyphs=0, readable=0, clipped=0
  for(let p=0;p<1080*expectedHeight;p++){
    if(alpha[p*4+3]<230)continue
    glyphs++
    const x=p%1080
    if(x<95||x>975)clipped++
    const i=p*3
    const a=luminance(fg[i],fg[i+1],fg[i+2]), b=luminance(bg[i],bg[i+1],bg[i+2])
    if((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5)readable++
  }
  if(glyphs<1000||clipped>0||readable/glyphs<.95)
    throw Error('Social visual failed headline contrast/glyph QA: '+JSON.stringify({glyphs,clipped,readable}))
}
export async function renderPendingSocialMedia({maxPackages=1,premiumRenderer}={}){
  if(typeof premiumRenderer!=='function')throw Error('Premium carousel renderer is required')
  const cfg=settings()
  const sharp= (await import('sharp')).default
  const packages=(await getPackages(cfg)).slice(0,Math.min(4,Math.max(1,maxPackages)))
  const results=[]
  for(const pkg of packages){
    const carousel=pkg.carousel||[],stories=pkg.stories||[]
    if(carousel.length!==8||stories.length!==4){
      results.push({id:pkg._id,status:'invalid-frames'})
      continue
    }
    try {
      // Article hero is a licensed first-party Sanity asset. Use only on
      // the carousel cover, never on every frame or on unrelated topics.
      let hero=await approvedBlogPhoto(pkg.heroImageUrl)
      if(!hero&&process.env.SOCIAL_AGENT_IMAGES_ENABLED==='true'){
        // No source image: create a premium cover instead of substituting
        // a generic vector when photograph-first mode is enabled.
        const cover=await generateEditorialPhoto({
          brandSlug:'eyagencia',topic:String(pkg.title||'E-commerce'),
          concept:'Foto de capa editorial com objeto principal a direita e grande espaco para tipografia',
          date:String(pkg.sourceSlug||'')+'-cover',mode:'blog',
        })
        hero=cover.buffer
      }
      if(!hero)throw Error('Capa fotografica indisponivel; pacote preservado')
      // One additional, visually reviewed editorial photograph varies the
      // interior of original EYAGENCIA blog carousels. Never used in reposts.
      let innerPhoto=null
      if(process.env.SOCIAL_AGENT_IMAGES_ENABLED==='true'){
        try{
          const shot=await generateEditorialPhoto({
            brandSlug:'eyagencia',topic:String(pkg.title||'E-commerce'),
            concept:'Fotografia de detalhe editorial para slide central, nao repetir a capa',
            date:String(pkg.sourceSlug||'')+'-interior',mode:'blog',
          })
          innerPhoto=shot.buffer
          console.info('[social-studio] eyagencia_inner_approved',JSON.stringify({
            score:shot.score,attempts:shot.attempts,maxImageCostUsd:shot.maximumEstimatedImageCostUsd,
          }))
        }catch(error){
          console.warn('[social-studio] optional inner photo unavailable',
            error instanceof Error?error.message.slice(0,110):'unknown')
        }
      }
      // Prevent concurrent mutable edits and preserve existing art if someone has already rendered.
      const imageRecords=[]
      // Validate the deterministic Stories before requesting any premium carousel slides.
      const frames=[...stories.map((frame,index)=>({frame,index,kind:'story',total:stories.length})),
        ...carousel.map((frame,index)=>({frame,index,kind:'carousel',total:carousel.length}))]
      // Keep concurrency low to respect the Sanity upload API and avoid bursts of RAM use.
      for(const group of [frames.filter(f=>f.kind==='story'),frames.filter(f=>f.kind==='carousel')]){
      for(let i=0;i<group.length;i+=3){
        const batch=group.slice(i,i+3)
        const media=await Promise.all(batch.map(async ({frame,index,kind,total})=>{
          let png
          if(kind==='carousel'){
            const headline=str(frame.title||pkg.title,110)
            const description=str(frame.text||'',150)
            const shot=await premiumRenderer('eyagencia',{
              headline,description,cta: index===total-1?'LEIA O ARTIGO COMPLETO':'APLIQUE NO SEU E-COMMERCE',
              scene:'Photorealistic Brazilian ecommerce business scene about '+str(pkg.title,100)+'; visual focus '+headline+'; distinct editorial composition '+(index+1),
              last:index===total-1,
            },index)
            png=shot.png
          }else{
          const picture=index%2===0?hero:(innerPhoto||hero)
          const withPhoto=Boolean(picture)
          const svg=makeSocialSvg(pkg,frame,kind,index,total,withPhoto)
          const size=kind==='story'?[1080,1920]:[1080,1350]
          const overlay=rasterizeSocialSvg(svg,size[0],size[1])
          // Reuse the exact resized photo for both comparisons.
          const base=withPhoto?await sharp(picture).rotate().resize(size[0],size[1],{fit:'cover',position:'attention'}).png().toBuffer():null
          const compose=async layer=>base
            ?sharp(base).composite([{input:layer,top:0,left:0}]).png({compressionLevel:8}).toBuffer()
            :layer
          png=await compose(overlay)
          const backgroundLayer=rasterizeSocialSvg(makeSocialSvg(pkg,frame,kind,index,total,withPhoto,'background'),size[0],size[1])
          const mask=rasterizeSocialSvg(makeSocialSvg(pkg,frame,kind,index,total,withPhoto,'headline-mask'),size[0],size[1])
          await verifySocialVisual(png,kind,mask,await compose(backgroundLayer))
          }
          const name='eyagencia-social-'+String(pkg.sourceSlug||'blog').replace(/[^a-z0-9-]/g,'').slice(0,50)+'-'+kind+'-'+String(index+1)+'.png'
          const asset=await upload(cfg,png,name)
          return {
            _key:kind+'-'+index,
            _type:'socialMediaAsset',
            kind,
            index:index+1,
            image:{_type:'image',asset:{_type:'reference',_ref:asset._id},alt:(frame.title||'EyAgencia')+' ('+(index+1)+'/'+total+')'},
            imageUrl:asset.url
          }
        }))
        imageRecords.push(...media)
      }
      }
      const carouselMedia=imageRecords.filter(x=>x.kind==='carousel').sort((a,b)=>a.index-b.index)
      const storyMedia=imageRecords.filter(x=>x.kind==='story').sort((a,b)=>a.index-b.index)
      await save(cfg,[{patch:{id:pkg._id,ifRevisionID:pkg._rev,set:{
        carouselMedia,storyMedia,mediaStatus:'rendered',mediaVersion:VERSION,
        mediaRenderedAt:new Date().toISOString(),state:'rendered',
      },unset:['mediaError']}}])
      results.push({id:pkg._id,status:'rendered',carousel:carouselMedia.length,stories:storyMedia.length})
    }catch(error){
      const message=error instanceof Error?error.message:'Render failure'
      results.push({id:pkg._id,status:'failed',reason:message.slice(0,160)})
      console.error('[social-render] failed',pkg._id,message.slice(0,160))
    }
  }
  return {version:VERSION,processed:results.length,results}
}
