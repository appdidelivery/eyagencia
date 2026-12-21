import {NextResponse} from 'next/server'

// One-time blog cover migration executed and verified on 21/12/2026.
// Endpoint intentionally disabled; safe to delete this folder.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST() {
  return NextResponse.json({ok: false, error: 'Migração já executada.'}, {status: 410})
}
