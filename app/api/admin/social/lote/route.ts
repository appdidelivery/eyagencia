import {NextResponse} from 'next/server'
import {getCrmUser,validCrmOrigin} from '@/app/lib/crm-google-session'
import {writeClient} from '@/sanity/lib/writeClient'
import {batch,batchDate} from '@/app/lib/sophia-lote-20261202'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const response=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}})
export async function POST(request:Request){
 if(!await getCrmUser()||!validCrmOrigin(request))return response({ok:false,error:'Não autorizado'},403)
 if(process.env.VERCEL_ENV!=='production'||!process.env.SANITY_API_WRITE_TOKEN)return response({ok:false,error:'CMS indisponível'},503)
 const f=await request.formData(),brand=f.get('brand'),b=batch.find(x=>x.slug===brand)
 if(!b||f.get('batch')!==batchDate||f.get('confirm')!=='yes')return response({ok:false,error:'Confirmação necessária'},400)
 const rows=[{kind:'podcast',title:b.title,notes:b.ref+'\n\n'+b.turns.join('\n\n')+'\n\n'+b.checks},{kind:'short',title:b.headline,notes:b.short+'\n\n'+b.visual+'\n\n'+b.caption+'\n\n'+b.checks},{kind:'roteiro',title:'Pacote YouTube — '+b.title,notes:[b.description,b.tags.join(', '),b.hashtags,b.headline,b.cta,b.checks].join('\n\n')}]
 try{
 for(const row of rows)await writeClient.createIfNotExists({_id:'sophia-lote-'+batchDate+'-'+b.slug+'-'+row.kind,_type:'sophiaEditorialAsset',brand:b.slug,status:'review',...row})
 return NextResponse.redirect(new URL('/admin/social?marca='+b.slug+'&tipo=sophiaEditorialAsset#acervo','https://www.eyagencia.com.br'),303)
 }catch{return response({ok:false,error:'Registro incompleto; a operação pode ser repetida sem sobrescrever materiais existentes.'},503)}
}
