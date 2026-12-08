import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import sharp from 'sharp'

const brands={
 eyagencia:{path:['public','eyagencia-logo-verde.png'],marker:'data-official-eyagencia-logo',plate:'#ffffff'},
 'velo-delivery':{path:['public','brand','velo-delivery-official.png'],marker:'data-official-velo-logo',plate:'#07132b'},
}
const cache=new Map()
function brandConfig(slug){
 const key=slug==='ey-agencia'?'eyagencia':slug
 if(!Object.hasOwn(brands,key))throw Error('Official brand logo unavailable')
 return {key,...brands[key]}
}
export function officialBrandLogoBytes(slug){
 const {key,path}=brandConfig(slug)
 if(!cache.has(key)){
  const data=readFileSync(join(process.cwd(),...path))
  if(data.length<1000||data.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Invalid official brand logo: '+key)
  cache.set(key,data)
 }
 return cache.get(key)
}
// Use the original PNG without recoloring, stretching or AI-generated wordmarks.
// The backing plate provides contrast even for photographic backgrounds.
export function officialBrandLogoSvg(slug,{x=84,y=46,width=436,height=120}={}){
 const {marker,plate}=brandConfig(slug)
 const pad=Math.round(height*.09)
 return '<g '+marker+'="true"><rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" rx="14" fill="'+plate+'"/><image x="'+(x+pad)+'" y="'+(y+pad)+'" width="'+(width-pad*2)+'" height="'+(height-pad*2)+'" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,'+officialBrandLogoBytes(slug).toString('base64')+'"/></g>'
}
export async function applyOfficialBrandLogo(buffer,slug,{format='portrait'}={}){
 const {plate}=brandConfig(slug)
 const original=officialBrandLogoBytes(slug)
 const normalized=await sharp(buffer).rotate().png().toBuffer()
 const meta=await sharp(normalized).metadata()
 if(!meta.width||!meta.height||meta.width<500||meta.height<500)throw Error('Logo composition requires a valid image')
 const blog=format==='blog-cover'
 const width=Math.round(meta.width*(blog?.23:.34))
 const height=Math.round(width*.32)
 const pad=Math.round(height*.09)
 const logo=await sharp(original).resize(width-pad*2,height-pad*2,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer()
 const backing=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><rect width="'+width+'" height="'+height+'" rx="'+Math.round(height*.12)+'" fill="'+plate+'"/></svg>')
 const left=Math.round(meta.width*.055),top=Math.round(meta.height*(blog?.10:.045))
 return sharp(normalized).composite([{input:backing,top,left},{input:logo,top:top+pad,left:left+pad}]).png().toBuffer()
}
