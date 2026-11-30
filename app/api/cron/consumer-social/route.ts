import {NextRequest, NextResponse} from 'next/server'
import {runConsumerSocialPublishing} from '../../social-agent/engine'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300
export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== 'Bearer ' + process.env.CRON_SECRET)
    return NextResponse.json({ok:false,error:'Não autorizado.'},{status:401})
  try {
    return NextResponse.json({ok:true,...await runConsumerSocialPublishing()},{headers:{'Cache-Control':'no-store'}})
  } catch {
    return NextResponse.json({ok:false,error:'Erro de processamento.'},{status:500})
  }
}
