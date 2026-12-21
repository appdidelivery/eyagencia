import {NextRequest, NextResponse} from 'next/server'
import {writeClient} from '../../../../sanity/lib/writeClient'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

// TEMPORARY one-time migration (21/12/2026, approved cover pattern).
// Protected by BLOG_MIGRATION_SECRET; remove this route and the env var
// right after the migration runs. Accepts alt updates for audited posts
// and composed cover uploads (WebP) for the posts marked "trocar".
type Item = {slug: string; alt: string; filename?: string; imageBase64?: string}

export async function POST(request: NextRequest) {
  const secret = process.env.BLOG_MIGRATION_SECRET
  if (!secret || request.headers.get('x-blog-migration-secret') !== secret) {
    return NextResponse.json({ok: false, error: 'Não autorizado.'}, {status: 401})
  }
  const body = (await request.json().catch(() => null)) as {items?: Item[]} | null
  const items = Array.isArray(body?.items) ? body.items.slice(0, 30) : []
  if (!items.length) return NextResponse.json({ok: false, error: 'Sem itens.'}, {status: 400})
  const results: Array<{slug: string; status: string; assetId?: string}> = []
  for (const item of items) {
    try {
      const post = await writeClient.fetch<{_id: string; _rev: string; mainImage?: Record<string, unknown>} | null>(
        '*[_type == "post" && slug.current == $slug][0]{_id,_rev,mainImage}',
        {slug: item.slug},
      )
      if (!post) { results.push({slug: item.slug, status: 'not-found'}); continue }
      if (item.imageBase64 && item.filename) {
        const buffer = Buffer.from(item.imageBase64, 'base64')
        if (buffer.length < 8000 || buffer.subarray(0, 4).toString('ascii') !== 'RIFF') {
          results.push({slug: item.slug, status: 'invalid-image'}); continue
        }
        const asset = await writeClient.assets.upload('image', buffer, {
          filename: item.filename,
          contentType: 'image/webp',
        })
        await writeClient.patch(post._id).ifRevisionId(post._rev).set({
          mainImage: {
            _type: 'image',
            asset: {_type: 'reference', _ref: asset._id},
            alt: item.alt,
            generationSource: 'muse/blog-cover-v1',
            generatedAt: new Date().toISOString(),
            prompt: 'Capa composta no padrão aprovado em 21/12/2026: foto fotorrealista específica do tema, painel da marca, título e CTA compostos sem texto gerado por IA.',
          },
          imageStatus: 'manual',
        }).commit()
        results.push({slug: item.slug, status: 'cover-replaced', assetId: asset._id})
      } else {
        await writeClient.patch(post._id).ifRevisionId(post._rev)
          .set({'mainImage.alt': item.alt}).commit()
        results.push({slug: item.slug, status: 'alt-updated'})
      }
    } catch (error) {
      console.error('[blog-cover-migration]', item.slug, error instanceof Error ? error.message : 'unknown')
      results.push({slug: item.slug, status: 'failed'})
    }
  }
  return NextResponse.json({ok: results.every((r) => r.status !== 'failed'), results})
}
