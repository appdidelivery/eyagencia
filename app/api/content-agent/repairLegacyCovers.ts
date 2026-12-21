import {writeClient} from '../../../sanity/lib/writeClient'
import {generateFeaturedImage} from './image'

type LegacyArticle = {
  _id:string; _rev:string; title:string; excerpt?:string; seoDescription?:string
  slug?:{current?:string}; mainImage?:{generationSource?:string;alt?:string}
}
export async function repairLegacyBlogCovers(limit=1) {
  if(process.env.CONTENT_AGENT_IMAGE_ENABLED!=='true')return []
  // Reserve a cover before calling the paid model. Cool down attempted covers
  // for 72 hours so one article cannot starve the rest of the queue.
  const policy='semantic-cover-v2'
  const targetTitles=[
    'Planos de Rollback e Correção em IA para E-commerce: Guia Metodológico para Compliance Operacional',
    'Como medir a qualidade editorial de conteúdos de IA no e-commerce',
  ]
  const attemptedAt=new Date().toISOString()
  const cutoff=new Date(Date.parse(attemptedAt)-72*60*60*1000).toISOString()
  const old=await writeClient.fetch<LegacyArticle[]>(
    '*[_type == "post" && !(_id in path("drafts.**")) && (mainImage.generationSource in ["eyagencia/free-svg-v1","eyagencia/free-svg-v2","eyagencia/free-svg-v3","bfl/flux-3-image-klein"] || (title in $targetTitles && (!defined(coverRepairPolicyVersion) || coverRepairPolicyVersion != $policy))) && (!defined(coverRepairAttemptedAt) || coverRepairAttemptedAt < $cutoff || (title in $targetTitles && (!defined(coverRepairAttemptVersion) || coverRepairAttemptVersion != $policy)))] | order((title in $targetTitles) desc, defined(coverRepairAttemptedAt) asc, coverRepairAttemptedAt asc, publishedAt desc)[0...5]{_id,_rev,title,excerpt,seoDescription,slug,mainImage}',
    {cutoff,policy,targetTitles},
  )
  const results:Array<{postId:string;result:string}>=[]
  for(const article of (old||[]).slice(0,Math.min(Math.max(limit,1),1))){
    try{
      const reserved=await writeClient.patch(article._id).ifRevisionId(article._rev)
        .set({coverRepairAttemptedAt:attemptedAt,coverRepairAttemptVersion:policy}).commit()
      const shot=await generateFeaturedImage({...article,slug:article.slug?.current})
      if(!shot.ok)throw Error(shot.error)
      const asset=await writeClient.assets.upload('image',shot.buffer,{
        filename:'ey-agencia-'+String(article.slug?.current||article._id).replace(/[^a-z0-9-]/g,'').slice(0,70)+'-capa-blog.webp',
        contentType:shot.contentType,
      })
      await writeClient.patch(article._id).ifRevisionId(reserved._rev).set({
        mainImage:{_type:'image',asset:{_type:'reference',_ref:asset._id},alt:shot.alt,
          generationSource:shot.model,generatedAt:new Date().toISOString(),prompt:shot.prompt},
        imageStatus:'generated',coverRepairPolicyVersion:policy,
      }).commit()
      results.push({postId:article._id,result:'repaired'})
    }catch(error){
      console.error('[blog-cover-repair]',article._id,error instanceof Error?error.message:'unknown')
      results.push({postId:article._id,result:'failed'})
    }
  }
  return results
}
