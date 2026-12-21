import {createHash, timingSafeEqual} from 'node:crypto'
import {writeClient} from '../../../sanity/lib/writeClient'

// TEMPORARY batch audio migration (21/12/2026) — áudios de todos os posts.
// Protected by BLOG_MIGRATION_SECRET; disable this route and rotate the
// secret immediately after the migration runs.
const MANIFEST: Record<string, {filename: string; size: number; sha256: string; sourceUrl: string}> =
  {
  "ia-ecommerce-analise-qualidade-atendimento-conformidade-regulatoria": {
    "filename": "ey-agencia-ia-ecommerce-analise-qualidade-atendimento-conformidade-regulatoria-audio-post-web.mp3",
    "size": 3530559,
    "sha256": "28182a52b954eb63d2b717ab7258781d2b03b635102a01a08b49bb783aab5185",
    "sourceUrl": "https://muse.ai/files/684776991380629/1742608570770783/lewlrh063kgtjk7qo7ibizy4/ey-agencia-ia-ecommerce-analise-qualidade-atendimento-conformidade-regulatoria-audio-post-web.mp3"
  },
  "ia-ecommerce-politica-dados-atendimento-anpd-lgpd-conformidade": {
    "filename": "ey-agencia-ia-ecommerce-politica-dados-atendimento-anpd-lgpd-conformidade-audio-post-web.mp3",
    "size": 3862191,
    "sha256": "f8fccd1a376cc90080eb47f13e321c9a2f32a70abfdb0c05b426679d419bcb63",
    "sourceUrl": "https://muse.ai/files/684776991380629/1030586166216126/02fhmapaj74zuecju52fcc9r/ey-agencia-ia-ecommerce-politica-dados-atendimento-anpd-lgpd-conformidade-audio-post-web.mp3"
  },
  "ia-ecommerce-teste-controlado-funcionalidades-conformidade": {
    "filename": "ey-agencia-ia-ecommerce-teste-controlado-funcionalidades-conformidade-audio-post-web.mp3",
    "size": 3270351,
    "sha256": "a212564145461f070a0a46c87bfd3069dc6414dff7073ffa358ae914bb1256da",
    "sourceUrl": "https://muse.ai/files/684776991380629/2911729175944505/dc5uptt235ovv4mpojhyyaco/ey-agencia-ia-ecommerce-teste-controlado-funcionalidades-conformidade-audio-post-web.mp3"
  },
  "ia-ecommerce-indicadores-busca-inteligente-dados-oficiais": {
    "filename": "ey-agencia-ia-ecommerce-indicadores-busca-inteligente-dados-oficiais-audio-post-web.mp3",
    "size": 4234719,
    "sha256": "e039b165fc1e853f35f760fd44dd2117654143be06204c38b321201a47a0943f",
    "sourceUrl": "https://muse.ai/files/684776991380629/1244533154566825/i8g0579nq4bf5fss0qoisd52/ey-agencia-ia-ecommerce-indicadores-busca-inteligente-dados-oficiais-audio-post-web.mp3"
  },
  "ia-ecommerce-indicadores-operacionais-guia-metodologico-dados-oficiais": {
    "filename": "ey-agencia-ia-ecommerce-indicadores-operacionais-guia-metodologico-dados-oficiais-audio-post-web.mp3",
    "size": 4389807,
    "sha256": "127170b98d0b2976df3fdacef0c1ba3e169a7dd981502b0fc50cc1dc2db7e6ff",
    "sourceUrl": "https://muse.ai/files/684776991380629/2639634913203547/p1x5xs1tqam7assrtgkxphqh/ey-agencia-ia-ecommerce-indicadores-operacionais-guia-metodologico-dados-oficiais-audio-post-web.mp3"
  },
  "ia-ecommerce-custos-ocultos-automacao-conformidade-regulatoria": {
    "filename": "ey-agencia-ia-ecommerce-custos-ocultos-automacao-conformidade-regulatoria-audio-post-web.mp3",
    "size": 4081071,
    "sha256": "ab00e548b0ed3bf69e032da4879855d521e862234212eba6f0d8273688ceb95b",
    "sourceUrl": "https://muse.ai/files/684776991380629/2405365656908850/8i0mzuvey8m805o8kvsw05o8/ey-agencia-ia-ecommerce-custos-ocultos-automacao-conformidade-regulatoria-audio-post-web.mp3"
  },
  "ia-ecommerce-metricas-quality-chatbots-fundamentadas-dados-anpd-mdic": {
    "filename": "ey-agencia-ia-ecommerce-metricas-quality-chatbots-fundamentadas-dados-anpd-mdic-audio-post-web.mp3",
    "size": 3913167,
    "sha256": "f825208db9a1700a3b7ed1a931172e22990f86dc68f0871a824d238585973808",
    "sourceUrl": "https://muse.ai/files/684776991380629/2224364638506413/t8sxf191cnvw0oi33j10lyvw/ey-agencia-ia-ecommerce-metricas-quality-chatbots-fundamentadas-dados-anpd-mdic-audio-post-web.mp3"
  },
  "auditoria-ia-ecommerce-compliance-anpd-mdic-eeaat": {
    "filename": "ey-agencia-auditoria-ia-ecommerce-compliance-anpd-mdic-eeaat-audio-post-web.mp3",
    "size": 4669887,
    "sha256": "d0daa96c4afc300c28731b404240cbaa3699d12eaebd0a5ba6e4d4c05965956f",
    "sourceUrl": "https://muse.ai/files/684776991380629/1539936547983796/7vxqthe2hj8w3n6jdr3r6wyc/ey-agencia-auditoria-ia-ecommerce-compliance-anpd-mdic-eeaat-audio-post-web.mp3"
  },
  "ia-busca-interna-relevancia-dados-mdic-compliance-lgpd": {
    "filename": "ey-agencia-ia-busca-interna-relevancia-dados-mdic-compliance-lgpd-audio-post-web.mp3",
    "size": 3684927,
    "sha256": "77027c2087e8d496abd0f101349492bb48201ccd889f7e520e16ac95f65c6a6a",
    "sourceUrl": "https://muse.ai/files/684776991380629/2234964530756567/74wu3dlkvr1twmv8zx6fge9k/ey-agencia-ia-busca-interna-relevancia-dados-mdic-compliance-lgpd-audio-post-web.mp3"
  },
  "ia-ecommerce-estruturando-experimentos-anpd-mdic": {
    "filename": "ey-agencia-ia-ecommerce-estruturando-experimentos-anpd-mdic-audio-post-web.mp3",
    "size": 4442367,
    "sha256": "9ef4e1dbab07f4f89b33ad527232ccc666b8de2dede7448179dd267658b4061c",
    "sourceUrl": "https://muse.ai/files/684776991380629/1147018631466658/wx5b8sjjlwh5k5ri73zl36fe/ey-agencia-ia-ecommerce-estruturando-experimentos-anpd-mdic-audio-post-web.mp3"
  },
  "ia-ecommerce-supervisao-editorial-compliance-regulatorio": {
    "filename": "ey-agencia-ia-ecommerce-supervisao-editorial-compliance-regulatorio-audio-post-web.mp3",
    "size": 2867871,
    "sha256": "48889f00eebd94dc1270ac5f4236ef4fa1fb6645b8ad7dc9e72779d6a5d83919",
    "sourceUrl": "https://muse.ai/files/684776991380629/1698820695370450/zfphp4zy0zj148ea9dpkb662/ey-agencia-ia-ecommerce-supervisao-editorial-compliance-regulatorio-audio-post-web.mp3"
  },
  "planilha-custos-ia-loja-virtual": {
    "filename": "ey-agencia-planilha-custos-ia-loja-virtual-audio-post-web.mp3",
    "size": 1762527,
    "sha256": "a22edbde34ee851d5fe6e7c4e7ebe05531cf4e89d40aa696a0be1b9bbcbf1ef4",
    "sourceUrl": "https://muse.ai/files/684776991380629/4677775892460271/j2o241bkcyfvqgmz3x3dalzx/ey-agencia-planilha-custos-ia-loja-virtual-audio-post-web.mp3"
  }
}

function sameSecret(received: string | null, expected: string | undefined) {
  if (!received || !expected) return false
  const receivedBuffer = Buffer.from(received)
  const expectedBuffer = Buffer.from(expected)
  if (receivedBuffer.length !== expectedBuffer.length) return false
  return timingSafeEqual(receivedBuffer, expectedBuffer)
}

export async function POST(req: Request) {
  const secret = process.env.BLOG_MIGRATION_SECRET
  if (!sameSecret(req.headers.get('x-blog-migration-secret'), secret)) {
    return Response.json({ok: false}, {status: 401})
  }

  try {
    const body = (await req.json().catch(() => null)) as {slug?: string} | null
    const slug = body?.slug || ''
    const entry = MANIFEST[slug]
    if (!entry) {
      return Response.json({ok: false, error: 'Slug fora do manifesto desta migração.'}, {status: 400})
    }

    const download = await fetch(entry.sourceUrl, {signal: AbortSignal.timeout(60000)})
    if (!download.ok) throw new Error('Download do áudio HTTP ' + download.status)
    const buffer = Buffer.from(await download.arrayBuffer())
    if (buffer.length !== entry.size) {
      return Response.json({ok: false, error: 'Tamanho do áudio divergente.'}, {status: 400})
    }
    const actualSha256 = createHash('sha256').update(buffer).digest('hex')
    if (actualSha256 !== entry.sha256 || buffer.subarray(0, 3).toString('ascii') !== 'ID3') {
      return Response.json({ok: false, error: 'Áudio inválido.'}, {status: 400})
    }

    const post = await writeClient.fetch<{_id: string; _rev: string; audioUrl?: string} | null>(
      '*[_type == "post" && !(_id in path("drafts.**")) && slug.current == $slug][0]{_id,_rev,audioUrl}',
      {slug},
    )
    if (!post?._id) return Response.json({ok: false, error: 'Post não encontrado.'}, {status: 404})
    if (post.audioUrl) return Response.json({ok: false, error: 'audioUrl já preenchido.'}, {status: 409})

    const asset = await writeClient.assets.upload('file', buffer, {
      filename: entry.filename,
      contentType: 'audio/mpeg',
    })
    if (!asset?._id || !asset?.url) throw new Error('Sanity file asset ausente')

    await writeClient.patch(post._id).ifRevisionId(post._rev).set({audioUrl: asset.url}).commit()

    return Response.json({ok: true, slug, assetId: asset._id, audioUrl: asset.url})
  } catch (error) {
    console.error('[blog-audio-migration]', error instanceof Error ? error.message : 'unknown')
    return Response.json({ok: false}, {status: 500})
  }
}
