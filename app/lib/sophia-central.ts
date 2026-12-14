import 'server-only'
import {writeClient} from '@/sanity/lib/writeClient'
export const brands=[
 {slug:'eyagencia',name:'EYAGENCIA',audience:'Gestores de e-commerce',pillars:'IA, SEO/GEO, marketing, conversão, cases verificados',social:'3 posts de feed/semana: seg. 10h (autoral), qua. 11h20 (curadoria), dom. 11h45 (carrossel do blog). Blog diário 09h30/19h30. Stories independentes pausados.',shorts:2,episodes:1,commercial:'Aquisição comercial e consultoria',suffix:'EYAGENCIA'},
 {slug:'velo-delivery',name:'Velo Delivery',audience:'Gestores de restaurantes e delivery',pillars:'Gestão, vendas, fidelização, tecnologia, cases verificados',social:'2 posts de feed/semana: ter. e dom. 13h (blog/carrossel ou Reel aprovado no domingo). Curadoria extra e Stories independentes pausados.',shorts:2,episodes:1,commercial:'Conversão de lojistas e parceiros',suffix:'VELO_DELIVERY'},
 {slug:'porcao-de-fe',name:'Porção de Fé',audience:'Adultos 45+',pillars:'Oração, devocional, família, história bíblica, quiz e humor respeitoso',social:'07h diariamente: fila de imagem aprovada',shorts:7,episodes:2,commercial:'Devocional gratuito, VIP e afiliados',suffix:'PORCAO_DE_FE'},
 {slug:'curtindo-brasil',name:'CurtindoBrasil',audience:'Viajantes econômicos e famílias',pillars:'Destinos, economia, roteiros, curiosidades, humor e ofertas verificadas',social:'08h e 19h diariamente: fila de imagem aprovada',shorts:3,episodes:1,commercial:'FREE, VIP, ofertas e futuros guias',suffix:'CURTINDO_BRASIL'},
] as const
export type Entry={_id:string;_type:string;title?:string;brand?:string;status?:string;date?:string;media?:string;caption?:string;ig?:boolean;fb?:boolean;story?:boolean;kind?:string;approved?:boolean;url?:string;privacy?:string;videoId?:string;score?:number;notes?:string;errors?:number}
export type BrandEntry={_id:string;name?:string;slug?:string;audience?:string;brandGuide?:string;topics?:string[];enabled?:boolean}
export type Inventory={entries:Entry[];profiles:BrandEntry[];counts:{publications:number;packages:number;queue:number;video:number;assets:number;blog:number;podcasts:number;youtube:number}}
export function safeMedia(value?:string){
 try{const u=new URL(value||'');return u.protocol==='https:'&&u.hostname==='cdn.sanity.io'&&(/^\/(images|files)\//.test(u.pathname))?u.toString():null}catch{return null}
}
export function safeLink(value?:string){
 try{const u=new URL(value||'');return u.protocol==='https:'&&!u.username&&!u.password?u.toString():null}catch{return null}
}
const filter='!(_id in path("drafts.**")) && !(_id in path("versions.**"))'
const fields=' _id,_type,"title":coalesce(title,topic),"brand":coalesce(brandName,brand),"status":coalesce(status,state),"date":coalesce(finishedAt,publishedAt,createdAt,_updatedAt),"media":coalesce(videoUrl,video.asset->url,imageUrl,carouselMedia[0].imageUrl,audioAssetId->url),"caption":caption[0...400],"ig":defined(instagramPostId)||defined(instagramCarouselPostId),"fb":defined(facebookPostId)||defined(facebookCarouselPostId),"story":defined(storyPostId)||count(coalesce(instagramStoryPosts,[]))>0,kind,approved,"privacy":privacyStatus,"videoId":id,score,"errors":count(coalesce(errors,[])) '
const query='{"entries": *['+filter+' && _type in ["socialPublication","socialPackage","consumerSocialQueue","sophiaVideo","sophiaPodcastPilot","sophiaYoutubePublication","aiContentJob","sophiaEditorialAsset"]] | order(coalesce(finishedAt,publishedAt,createdAt,_updatedAt) desc)[0...150]{'+fields+', "assetMedia":file.asset->url, "url":commercialUrl,notes}, "profiles": *['+filter+' && _type=="socialBrand"][0...30]{_id,name,"slug":slug.current,audience,brandGuide,topics,enabled}, "counts": {"publications":count(*['+filter+' && _type=="socialPublication"]),"packages":count(*['+filter+' && _type=="socialPackage"]),"queue":count(*['+filter+' && _type=="consumerSocialQueue"]),"video":count(*['+filter+' && _type=="sophiaVideo"]),"assets":count(*['+filter+' && _type=="sophiaEditorialAsset"]),"blog":count(*['+filter+' && _type=="aiContentJob"]),"podcasts":count(*['+filter+' && _type=="sophiaPodcastPilot"]),"youtube":count(*['+filter+' && _type=="sophiaYoutubePublication"])}}'
export async function inventory():Promise<Inventory|null>{
 if(process.env.VERCEL_ENV!=='production'||!process.env.SANITY_API_WRITE_TOKEN)return null
 try{
 const result=await writeClient.fetch<Inventory & {entries:(Entry & {assetMedia?:string})[]}>(query,{}, {perspective:'published',cache:'no-store'})
 return {...result,entries:result.entries.map(e=>({...e,media:e.media||e.assetMedia}))}
 }catch{return null}
}
export function brandFor(e:Entry){
 if(e._type==='sophiaVideo')return 'velo-delivery'
 if(e._type==='socialPackage'||e._type==='aiContentJob')return 'eyagencia'
 const normalized=(e.brand||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 for(const b of brands){const key=b.slug.replace(/-/g,'');if(normalized===key||(!normalized&&e._id.includes(b.slug)))return b.slug}
 return 'unclassified'
}
export function config(suffix:string){
 const global=process.env.SOCIAL_AGENT_ENABLED==='true'&&process.env.SOCIAL_AGENT_AUTOPUBLISH_ENABLED==='true'
 const ig=Boolean(process.env['SOCIAL_META_INSTAGRAM_ID_'+suffix]),fb=Boolean(process.env['SOCIAL_META_PAGE_ID_'+suffix])
 const token=Boolean(process.env['SOCIAL_META_PAGE_TOKEN_'+suffix]||(['PORCAO_DE_FE','CURTINDO_BRASIL'].includes(suffix)&&process.env.SOCIAL_META_PAGE_TOKEN_EYAGENCIA))
 return {ig,fb,token,global,queue:process.env['SOCIAL_QUEUE_ENABLED_'+suffix]==='true'}
}
