import {NextResponse} from 'next/server'
import {writeClient} from '../../../../sanity/lib/writeClient'

export const dynamic = 'force-dynamic'

const SLUG = 'como-preparar-seu-e-commerce-para-o-update-muvera-2026'
const MARKER = 'muveraUpdate20261219'

function block(key: string, text: string, style = 'normal') {
  return {
    _type: 'block',
    _key: key,
    style,
    markDefs: [],
    children: [{_type: 'span', _key: key + 'Text', text, marks: []}],
  }
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== 'Bearer ' + secret) {
    return NextResponse.json({ok: false, error: 'unauthorized'}, {status: 401})
  }
  const post = await writeClient.fetch(
    '*[_type == "post" && slug.current == $slug && !(_id in path("drafts.**"))][0]{_id, title, body}',
    {slug: SLUG},
  )
  if (!post?._id) return NextResponse.json({ok: false, error: 'post_not_found'}, {status: 404})
  const body = Array.isArray(post.body) ? post.body : []
  if (body.some((item: {_key?: string}) => item?._key === MARKER)) {
    return NextResponse.json({ok: true, status: 'already_updated', id: post._id})
  }
  const intro = [
    block(MARKER, 'Atualização de 19/12/2026: o que o MUVERA realmente sinaliza', 'h2'),
    block(
      'muveraUpdateIntro1',
      'O MUVERA (Multi-Vector Retrieval via Fixed Dimensional Encodings) é um método publicado pelo Google Research para tornar a busca semântica multi-vetorial rápida em larga escala. Até 19/12/2026, o Google não confirmou que o MUVERA roda na Busca, e ele não é um core update. O que ele sinaliza, junto com o core update de dezembro de 2026 e o update de janeiro de 2027 focado em atualidade e perguntas longas e complexas, é a direção: relevância por significado e intenção, não por repetição de palavra-chave.',
    ),
    block(
      'muveraUpdateIntro2',
      'Para um e-commerce, preparar-se significa: cada página responde uma intenção completa, com seções que resolvem subperguntas; produtos e categorias com entidades, atributos e dados estruturados consistentes; autoria, experiência e fontes verificáveis (E-E-A-T); e conteúdo revisado com data visível. Quem faz isso fica bem posicionado para busca tradicional, AI Overviews e respostas generativas, com ou sem MUVERA em produção. Veja também nossa página de Conteúdo, SEO e GEO em /ia-ecommerce/seo-geo e peça o diagnóstico gratuito em /diagnostico-gratuito.',
    ),
  ]
  await writeClient
    .patch(post._id)
    .set({
      title: 'MUVERA e o futuro da busca semântica: como preparar seu e-commerce',
      seoTitle: 'MUVERA e busca semântica no e-commerce (atualizado em 19/12/2026) | EyAgencia',
      seoDescription:
        'O que o MUVERA, método multi-vetorial do Google Research, sinaliza para SEO e GEO de e-commerce: intenção, E-E-A-T, dados estruturados e conteúdo atualizado para 2027.',
      excerpt:
        'MUVERA não é um core update confirmado. Entenda o que a busca semântica multi-vetorial sinaliza e como preparar seu e-commerce com GEO, E-E-A-T e conteúdo atualizado.',
      body: [...intro, ...body],
    })
    .commit()
  return NextResponse.json({ok: true, status: 'updated', id: post._id})
}
