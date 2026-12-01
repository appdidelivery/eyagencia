import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewEditorial,prepareYouTubeEditorial,PILOT_EDITORIAL} from '../scripts/sophia-editorial-package.mjs'
const valid={brand:'porcao-de-fe',pillar:'devocional',format:'podcast',intent:'reflexão sobre preocupações',primaryKeyword:'confiança em Deus',hook:'Como lidar com as preocupações?',title:'Confiança em Deus',description:'Uma reflexão sobre Mateus 6.',cta:'Inscreva-se no canal.',transcript:'Uma reflexão sobre Mateus 6:25–34.',thumbnailHeadline:'Viva um dia de cada vez',editorialByline:'Equipe Porção de Fé',tags:['fé','Mateus 6','reflexão bíblica'],hashtags:['#PorçãoDeFé'],sources:[{kind:'scripture',reference:'Mateus 6:25–34',checked:true}],qa:{factualReview:true,originalityReview:true,rightsReview:true,accessibilityReview:true,thumbnailReview:true,aiDisclosureReview:true,brandReview:true,budgetApproved:true},aiGenerated:true,aiDisclosureReviewed:true,thumbnailAssetId:'image-approved',captionAssetId:'file-approved'}
test('complete brand-specific editorial package builds YouTube metadata',()=>{
 assert.equal(reviewEditorial(valid).ready,true)
 const body=prepareYouTubeEditorial(valid)
 assert.deepEqual(body.snippet.tags,valid.tags)
 assert.match(body.snippet.description,/Mateus 6:25–34/)
 assert.match(body.snippet.description,/inteligência artificial/)
 assert.equal(body.snippet.defaultLanguage,'pt-BR')
})
test('missing thumbnail, tags, citations, captions and review block publication preparation',()=>{
 const p={...valid,thumbnailAssetId:'',captionAssetId:'',tags:[],hashtags:[],sources:[],qa:{}}
 const r=reviewEditorial(p)
 assert.equal(r.ready,false)
 for(const k of ['thumbnail-missing','captions-missing','tags-invalid','hashtags-invalid','sources-unverified','scripture-reference-required','missing-review-factualReview'])assert.ok(r.issues.includes(k))
 assert.throws(()=>prepareYouTubeEditorial(p),/editorial-blocked/)
})
test('travel deals require checked availability and a valid link',()=>{
 const p={...valid,brand:'curtindo-brasil',pillar:'ofertas-verificadas',sources:[{reference:'Operadora',checked:true}]}
 assert.ok(reviewEditorial(p).issues.includes('offer-not-verified'))
})
test('pilot has optimized draft without triggering a second upload',()=>{
 assert.ok(PILOT_EDITORIAL.title.length<=100);assert.match(PILOT_EDITORIAL.description,/Mateus 6:25–34/)
 assert.ok(PILOT_EDITORIAL.tags.length>=3)
})
