import {officialLogoSvg} from './official-velo-logo.mjs'
const navy='#07182f', orange='#ff8b25', cyan='#44e0ff', white='#f8fbff'
const clean=s=>String(s||'').replace(/\s+/g,' ').trim().replace(/\bimpulsionas\b/gi,'impulsiona')
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
const key=s=>clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,'')
function sentences(s){
  return (clean(s).match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g)||[]).map(clean)
    .filter(t=>t.length>=35&&t.length<=210&&/[.!?]$/.test(t)&&!/(?:\.\.\.|…)/.test(t))
}
export function buildVeloBlogFrames(post){
  const title=clean(post.title)
  if(title.length<15||title.length>145||/(?:\.\.\.|…)/.test(title))throw Error('Velo blog: title unsuitable')
  const items=[],seen=new Set()
  const add=(heading,body)=>{
    const h=clean(heading),b=clean(body),k=key(b)
    if(!h||h.length>105||!b||!k||seen.has(k)||/(?:\.\.\.|…)/.test(h))return
    seen.add(k);items.push({heading:h,body:b})
  }
  const sections=(post.sections||[]).map(s=>({heading:clean(s.title),sentences:sentences(s.text)}))
  const intro=sentences(post.excerpt)
  if(intro[0])add('Por que isso importa?',intro[0])
  for(const section of sections)if(section.sentences[0])add(section.heading,section.sentences[0])
  for(const section of sections)for(const sentence of section.sentences.slice(1))add(section.heading,sentence)
  for(const sentence of intro.slice(1))add('O contexto',sentence)
  if(items.length<6)throw Error('Velo blog: insufficient distinct complete sentences')
  return [{heading:title,body:''},...items.slice(0,6),{heading:'Continue a leitura',body:'Confira o artigo completo no blog da Velo Delivery.'}]
}
// Fit complete words into a fixed safe area, shrinking the whole block, never
// truncating the copy or letting the title cross the divider.
function wrap(text,chars){
  const out=[];let line=''
  for(const word of clean(text).split(' ').filter(Boolean)){
    if(word.length>chars)return null
    if(line&&(line+' '+word).length>chars){out.push(line);line=word}
    else line=line?line+' '+word:word
  }
  if(line)out.push(line);return out
}
function block(text,{x=100,y,width,height,max=66,min=30,color=white,bold=false}){
  if(!text)return ''
  for(let size=max;size>=min;size-=2){
    const rows=wrap(text,Math.floor(width/(size*.78))),step=Math.ceil(size*1.22)
    if(!rows||rows.length*step>height)continue
    return rows.map((line,i)=>'<text x="'+x+'" y="'+(y+size+i*step)+'" font-family="Noto Sans" font-size="'+size+'" font-weight="'+(bold?700:400)+'" fill="'+color+'">'+esc(line)+'</text>').join('')
  }
  throw Error('Velo blog: text does not fit safe area')
}
const text=(x,y,size,value,color=white,weight=700)=>'<text x="'+x+'" y="'+y+'" font-family="Noto Sans" font-size="'+size+'" font-weight="'+weight+'" fill="'+color+'">'+esc(value)+'</text>'
export function makeVeloBlogSvg(frame,index,{photo=false,story=false}={}){
  const height=story?1920:1080,cover=index===0,closing=index===7
  const base='<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="'+height+'" viewBox="0 0 1080 '+height+'">'
  if(story)return base+'<rect width="1080" height="1920" fill="'+navy+'"/>'+
    officialLogoSvg({x:100,y:280,width:490,height:132})+
    text(100,565,34,'VELO INSIGHTS',cyan)+
    '<path d="M100 620 H460" stroke="'+orange+'" stroke-width="8"/>'+
    block(frame.heading,{y:755,width:880,height:500,max:76,min:40,bold:true})+
    text(100,1370,40,'Confira o carrossel no perfil.',white)+
    text(100,1510,35,'velodelivery.com.br',cyan)+'</svg>'
  const backgrounds=[
    '<circle cx="1000" cy="120" r="125" fill="none" stroke="'+cyan+'" stroke-width="5" opacity=".35"/>',
    '<path d="M840 74 H980 V218" stroke="'+orange+'" stroke-width="8" fill="none"/>',
    '<path d="M865 85 H980 M865 115 H980 M865 145 H980" stroke="'+cyan+'" stroke-width="7" opacity=".65"/>',
    '<path d="M870 100 L923 155 L990 75" stroke="'+orange+'" stroke-width="8" fill="none"/>',
    '<rect x="898" y="76" width="80" height="80" rx="12" stroke="'+cyan+'" stroke-width="5" fill="none" transform="rotate(15 938 116)"/>',
    '<path d="M865 150 H980 M925 90 V205" stroke="'+orange+'" stroke-width="5" opacity=".65"/>'
  ]
  const bg=cover&&photo?'<defs><linearGradient id="cover"><stop stop-color="'+navy+'" stop-opacity=".98"/><stop offset=".67" stop-color="'+navy+'" stop-opacity=".90"/><stop offset="1" stop-color="'+navy+'" stop-opacity=".26"/></linearGradient></defs><rect width="1080" height="1080" fill="url(#cover)"/>':'<rect width="1080" height="1080" fill="'+navy+'"/>'
  return base+bg+
    (cover||closing?officialLogoSvg({x:100,y:55,width:450,height:122}):text(100,125,32,'VELO INSIGHTS  /  '+String(index).padStart(2,'0'),cyan))+
    (!cover&&!closing?backgrounds[index-1]:'')+
    '<path d="M100 245 H360" stroke="'+orange+'" stroke-width="7" stroke-linecap="round"/>'+
    block(frame.heading,{y:305,width:cover?740:880,height:cover?520:340,max:cover?86:68,min:34,bold:true})+
    block(frame.body,{y:665,width:880,height:235,max:46,min:30,color:'#e4edfa'})+
    (closing?'<rect x="100" y="917" width="880" height="62" rx="12" fill="'+orange+'"/>'+text(130,959,28,'LEIA NO BLOG DA VELO',navy):text(100,982,27,'velodelivery.com.br',cyan))+
    text(915,1038,24,String(index+1).padStart(2,'0')+' / 08',white)+'</svg>'
}
