import {NextRequest, NextResponse} from 'next/server'
import {runConsumerSocialPublishing} from '../../social-agent/engine'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300
export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== 'Bearer ' + process.env.CRON_SECRET)
    return NextResponse.json({ok:false,error:'Não autorizado.'},{status:401})
  try {
    const result = await runConsumerSocialPublishing()
    console.info('[consumer-social]',JSON.stringify(result))
    return NextResponse.json({ok:true,...result},{headers:{'Cache-Control':'no-store'}})
  } catch (error) {
    console.error('[consumer-social]',JSON.stringify({error:error instanceof Error ? error.message : 'unknown'}))
    return NextResponse.json({ok:false,error:'Erro de processamento.'},{status:500})
  }
}
