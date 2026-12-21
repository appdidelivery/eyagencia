import {NextRequest,NextResponse} from 'next/server'
import {runClientBrandPublishing} from '../../social-agent/clientBrands'

export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=300

export async function GET(request:NextRequest){
  if(!process.env.CRON_SECRET||
    request.headers.get('authorization')!=='Bearer '+process.env.CRON_SECRET)
    return NextResponse.json({ok:false,error:'Não autorizado.'},{status:401})
  try{
    const result=await runClientBrandPublishing()
    console.info('[sophia-client-social]',JSON.stringify(result))
    return NextResponse.json({ok:true,...result},{headers:{'Cache-Control':'no-store'}})
  }catch{
    return NextResponse.json({ok:false,error:'Falha da rotina; consulte os logs.'},{status:500})
  }
}
