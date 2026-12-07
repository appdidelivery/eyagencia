import {NextResponse} from 'next/server'
import {getCrmUser} from '@/app/lib/crm-google-session'
import {isBrand} from '@/app/lib/social-google-binding'
import {publishGoogleBusiness} from '@/app/api/social-agent/googleBusinessCrosspost'
export const dynamic='force-dynamic'
export const runtime='nodejs'
export const maxDuration=300
const origin='https://www.eyagencia.com.br'
export async function POST(request:Request){
 const user=await getCrmUser()
 if(!user||request.headers.get('origin')!==origin||process.env.VERCEL_ENV!=='production')return NextResponse.json({error:'not_authorized'},{status:403})
 const f=await request.formData(),brand=f.get('brand')
 if(!isBrand(brand)||f.get('confirm')!=='yes')return NextResponse.json({error:'invalid'},{status:400})
 let status='connection_failed'
 try{
  const result=await publishGoogleBusiness(brand,true)
  const row=result.results?.[0]
  status=row?.status==='blocked'?(row.reason||'connection_failed'):(row?.status||'no_content')
 }catch{}
 return NextResponse.redirect(origin+'/admin/social/google?status='+encodeURIComponent(status),303)
}
