export type BlogImage = {
  title: string
  slug?: string
  imageUrl?: string | null
  imageSource?: string | null
  imageAlt?: string | null
}

// Sanity CDN image transforms: serve a right-sized WebP instead of the
// original multi-megabyte PNG. Measured 21/12/2026 on the 12 most recent
// EY covers: 3.17 MB average original -> ~35 KB at w=800 WebP.
export function sanityImageUrl(
  url: string | null | undefined,
  {w, h, fit = 'max', fm = 'webp', q = 80}: {w?: number; h?: number; fit?: string; fm?: string; q?: number} = {},
): string | undefined {
  if (!url) return undefined
  if (!/^https:\/\/cdn\.sanity\.io\/images\//.test(url)) return url
  const params = new URLSearchParams()
  if (w) params.set('w', String(w))
  if (h) params.set('h', String(h))
  params.set('fit', fit)
  params.set('fm', fm)
  params.set('q', String(q))
  params.set('auto', 'format')
  return url.split('?')[0] + '?' + params.toString()
}

function rawCoverUrl(post: BlogImage): string | undefined {
  if ((post.imageSource === 'eyagencia/free-svg-v1' || post.imageSource === 'eyagencia/free-svg-v2')) {
    const params = new URLSearchParams({
      title: post.title,
      slug: post.slug || post.title,
    })
    return '/api/blog-cover?' + params.toString() + '&v=3'
  }
  return post.imageUrl || undefined
}

export function blogCoverUrl(post: BlogImage, width = 800): string | undefined {
  const raw = rawCoverUrl(post)
  if (!raw || raw.startsWith('/')) return raw
  return sanityImageUrl(raw, {w: width})
}

export function blogCoverSrcSet(post: BlogImage): string | undefined {
  const raw = rawCoverUrl(post)
  if (!raw || raw.startsWith('/')) return undefined
  return [400, 800, 1200].map((w) => `${sanityImageUrl(raw, {w})} ${w}w`).join(', ')
}

// Open Graph: real 1200x630 crop in JPG (widest crawler support), not the
// 1536x1024 original declared as 1200x630.
export function blogOgImageUrl(post: BlogImage): string | undefined {
  const raw = rawCoverUrl(post)
  if (!raw || raw.startsWith('/')) return raw
  return sanityImageUrl(raw, {w: 1200, h: 630, fit: 'crop', fm: 'jpg', q: 82})
}

const GENERIC_ALT = /^(imagem de capa do artigo|capa do artigo)\b/i
export function blogCoverAlt(post: BlogImage): string {
  const alt = String(post.imageAlt || '').trim()
  if (alt && !GENERIC_ALT.test(alt)) return alt
  return `Capa do artigo ${post.title} — fotografia editorial da EyAgencia sobre o tema`
}
