import {defineField,defineType} from 'sanity'
export const sophiaEditorialAssetType=defineType({
 name:'sophiaEditorialAsset',title:'Sophia · Acervo e planejamento',type:'document',
 description:'Registro editorial manual. Não ativa crons, cobrança, envio ou checkout.',
 initialValue:{status:'planned'},
 fields:[
 defineField({name:'title',title:'Título',type:'string',validation:R=>R.required().max(180)}),
 defineField({name:'brand',title:'Marca',type:'string',options:{list:[{title:'EYAGENCIA',value:'eyagencia'},{title:'Velo Delivery',value:'velo-delivery'},{title:'Porção de Fé',value:'porcao-de-fe'},{title:'CurtindoBrasil',value:'curtindo-brasil'}]},validation:R=>R.required()}),
 defineField({name:'kind',title:'Formato',type:'string',options:{list:['podcast','short','video','ebook','infoproduto','arte','roteiro','outro']},validation:R=>R.required()}),
 defineField({name:'status',title:'Etapa editorial declarada (não confirma publicação)',type:'string',options:{list:[{title:'Planejado',value:'planned'},{title:'Em produção',value:'in_progress'},{title:'Revisão',value:'review'},{title:'Aprovado editorialmente',value:'approved'},{title:'Arquivado',value:'archived'}]},validation:R=>R.required()}),
 defineField({name:'plannedAt',title:'Data planejada (não agenda envio)',type:'datetime'}),
 defineField({name:'file',title:'Arquivo final autorizado',type:'file',description:'O CDN pode ser público; não inclua segredos nem dados pessoais.'}),
 defineField({name:'commercialUrl',title:'Link comercial oficial (opcional)',type:'url',validation:R=>R.uri({scheme:['https']})}),
 defineField({name:'notes',title:'Persona, jornada, pauta, roteiro, CTA, fontes e requisitos',type:'text',rows:10}),
 ],preview:{select:{title:'title',subtitle:'kind'}}
})
