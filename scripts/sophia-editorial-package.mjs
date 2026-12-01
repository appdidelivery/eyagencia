// Editorial package for future Sophia audiovisual jobs; no network or publication here.
export const EDITORIAL_VERSION='2026-12-01'
export const BRANDS=Object.freeze({
 'porcao-de-fe':{audience:'adultos 45+',pillars:['oracao','devocional','familia','historia-biblica','quiz','humor-respeitoso'],language:'pt-BR'},
 'curtindo-brasil':{audience:'viajantes econômicos e famílias',pillars:['destinos','economia','roteiros','curiosidades','humor','ofertas-verificadas'],language:'pt-BR'},
 'eyagencia':{audience:'gestores de e-commerce',pillars:['seo','geo','ia','marketing','conversao','casos-verificados'],language:'pt-BR'},
 'velo-delivery':{audience:'gestores de restaurantes e delivery',pillars:['gestao','vendas','fidelizacao','tecnologia','casos-verificados'],language:'pt-BR'}
})
const nonempty=v=>typeof v==='string'&&v.trim().length>0
const validLink=v=>{try{return new URL(v).protocol==='https:'}catch{return false}}
const list=v=>Array.isArray(v)?v:[]
export function reviewEditorial(p={}){
 const issues=[],b=BRANDS[p.brand]
 if(!b||!b.pillars.includes(p.pillar))issues.push('brand-or-pillar-invalid')
 if(!['short','podcast','video','static','carousel'].includes(p.format))issues.push('format-invalid')
 for(const k of ['intent','primaryKeyword','hook','title','description','cta','transcript','thumbnailHeadline','editorialByline'])if(!nonempty(p[k]))issues.push('missing-'+k)
 if(nonempty(p.title)&&[...p.title].length>100)issues.push('title-too-long')
 if(nonempty(p.description)&&Buffer.byteLength(p.description,'utf8')>5000)issues.push('description-too-long')
 const tags=list(p.tags)
 if(tags.length<3||tags.length>15||tags.some(t=>!nonempty(t))||new Set(tags.map(t=>String(t).toLowerCase().trim())).size!==tags.length||tags.join(',').length+tags.length*2>500)issues.push('tags-invalid')
 const hashtags=list(p.hashtags)
 if(hashtags.length<1||hashtags.length>5||hashtags.some(t=>typeof t!=='string'||!/^#[\p{L}\p{N}_]+$/u.test(t)))issues.push('hashtags-invalid')
 if(!list(p.sources).length||p.sources.some(s=>!nonempty(s?.reference)||s.checked!==true||s.url&&!validLink(s.url)))issues.push('sources-unverified')
 if(p.brand==='porcao-de-fe'&&!list(p.sources).some(s=>s?.kind==='scripture'&&nonempty(s.reference)))issues.push('scripture-reference-required')
 if(p.brand==='curtindo-brasil'&&p.pillar==='ofertas-verificadas'&&(!nonempty(p.offerCheckedAt)||!validLink(p.offerUrl)||p.offerAvailable!==true))issues.push('offer-not-verified')
 for(const k of ['factualReview','originalityReview','rightsReview','accessibilityReview','thumbnailReview','aiDisclosureReview','brandReview','budgetApproved'])if(p.qa?.[k]!==true)issues.push('missing-review-'+k)
 if(p.aiGenerated===true&&p.aiDisclosureReviewed!==true)issues.push('ai-disclosure-pending')
 if(!nonempty(p.thumbnailAssetId))issues.push('thumbnail-missing')
 if(p.format!=='static'&&p.format!=='carousel'&&!nonempty(p.captionAssetId))issues.push('captions-missing')
 return {version:EDITORIAL_VERSION,ready:issues.length===0,issues}
}
export function prepareYouTubeEditorial(p){
 const check=reviewEditorial(p)
 if(!check.ready)throw Error('editorial-blocked:'+check.issues.join(','))
 const description=[p.description.trim(),'Fontes: '+p.sources.map(s=>s.reference+(s.url?' — '+s.url:'')).join('; '),p.cta.trim(),...(p.aiGenerated?['Narração ou elementos produzidos com inteligência artificial.']:[]),p.hashtags.join(' ')].filter(Boolean).join('\n\n')
 if(Buffer.byteLength(description,'utf8')>5000)throw Error('description-too-long')
 return {snippet:{title:p.title.trim(),description,tags:p.tags,categoryId:'22',defaultLanguage:'pt-BR'},status:{selfDeclaredMadeForKids:false,containsSyntheticMedia:p.aiGenerated===true}}
}
// The already-uploaded episode must never be uploaded again to optimize metadata.
export const PILOT_EDITORIAL=Object.freeze({
 title:'Como lidar com as preocupações? Um ensinamento de Jesus | Porção de Fé #001',
 description:'Como viver um dia de cada vez sem perder a paz com as preocupações de amanhã? Uma breve reflexão inspirada em Mateus 6:25–34 sobre confiança em Deus e responsabilidade no dia a dia.\n\nReferência bíblica: Mateus 6:25–34. Reflexão editorial do Porção de Fé, com narração por inteligência artificial.\n\nInscreva-se no canal e compartilhe com alguém que precisa de uma mensagem de esperança.\n\n#PorçãoDeFé #ReflexãoBíblica #Fé',
 tags:['Porção de Fé','Mateus 6','Mateus 6 25 34','reflexão bíblica','confiança em Deus','preocupações','mensagem de esperança','devocional cristão','palavra de Deus','fé no dia a dia'],
 thumbnailHeadline:'VIVA UM DIA DE CADA VEZ'
})
