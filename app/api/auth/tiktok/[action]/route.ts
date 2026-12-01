import {NextResponse} from 'next/server'
import {beginTikTokSandbox,finishTikTokSandbox} from '@/app/lib/sophia-tiktok-sandbox'
export const dynamic='force-dynamic'
export const runtime='nodejs'
type Context={params:Promise<{action:string}>}
export async function POST(request:Request,{params}:Context){
 if((await params).action!=='connect')return new NextResponse(null,{status:404})
 return beginTikTokSandbox(request)
}
export async function GET(request:Request,{params}:Context){
 if((await params).action!=='callback')return new NextResponse(null,{status:404})
 return finishTikTokSandbox(request)
}
