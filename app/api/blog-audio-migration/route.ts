// One-time batch blog audio migration executed and verified on 21/12/2026.
// Endpoint intentionally disabled; safe to delete this file.
export async function POST() {
  return Response.json({ok: false, error: 'Migração já executada.'}, {status: 410})
}
