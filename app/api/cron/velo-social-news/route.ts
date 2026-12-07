import {NextRequest,NextResponse} from 'next/server'
import {runIndustryNewsRadar} from '../../social-agent/newsRadar'

export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=300

export async function GET(request:NextRequest){
  if(!process.env.CRON_SECRET || request.headers.get('authorization')!=='Bearer '+process.env.CRON_SECRET)
    return NextResponse.json({ok:false,error:'Não autorizado.'},{status:401})
  try{
    const result=await runIndustryNewsRadar('velo-delivery')
    console.info('[velo-news-radar-cron]',JSON.stringify(result))
    return NextResponse.json({ok:true,...result},{headers:{'Cache-Control':'no-store'}})
  }catch(error){
    console.error('[velo-news-radar-cron] failed',error instanceof Error?error.message.slice(0,100):'unknown')
    return NextResponse.json({ok:false,error:'Falha na curadoria Velo.'},{status:500})
  }
}
