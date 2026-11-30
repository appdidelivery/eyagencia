import {NextRequest, NextResponse} from 'next/server'
import {writeClient} from '../../../../sanity/lib/writeClient'
import {POST as createDraft} from '../../content-agent/run/route'
import {attemptAutonomousPublish} from '../../content-agent/publication'
import {syncBlogSocialPackages} from '../../social-agent/blogPackage'
import {isTopicEligible, PUBLISHED_TOPIC_COOLDOWN_DAYS, REJECTED_TOPIC_COOLDOWN_DAYS} from './topicCooldown'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Rotating editorial topics grounded in the existing ANPD/MDIC research scope.
// A topic cannot be repeated within 30 days and a calendar day has one lock.
const TOPICS = [
  ['IA no e-commerce: SEO e GEO e qualidade editorial', 'métricas de qualidade editorial SEO GEO'],
  ['IA no e-commerce: orçamento e custos de infraestrutura', 'planilha de custos de IA para lojas virtuais'],
  ['IA no e-commerce: CRM e segmentação de clientes', 'revisão de segmentação de CRM com IA'],
  ['IA no e-commerce: auditoria de catálogo em marketplaces', 'auditoria de catálogo marketplace'],
  ['IA no e-commerce: métricas de tráfego pago e experimentos', 'avaliação de experimentos de tráfego pago'],
  ['IA no e-commerce: atendimento e revisão humana', 'IA no atendimento de e-commerce'],
  ['IA no e-commerce: métricas e testes de conversão', 'como medir IA no e-commerce'],
  ['IA no e-commerce: governança e proteção de dados', 'governança de IA no e-commerce'],
  ['IA no e-commerce: qualidade de descrições de produtos', 'IA para cadastro de produtos'],
  ['IA no e-commerce: busca interna e relevância', 'IA em busca para e-commerce'],
  ['IA no e-commerce: catalogação e classificação', 'IA para catálogo de lojas virtuais'],
  ['IA no e-commerce: indicadores operacionais sem promessas', 'indicadores IA e-commerce'],
  ['IA no e-commerce: riscos e supervisão editorial', 'revisão humana de IA e-commerce'],
  ['IA no e-commerce: como desenhar experimentos', 'testes de IA no varejo digital'],
  ['IA no e-commerce: experiência de compra e segurança', 'IA e experiência no e-commerce'],
  ['IA no e-commerce: custos ocultos da automação', 'custos de IA no e-commerce'],
  ['IA no e-commerce: auditoria de fontes e E-E-A-T', 'auditoria SEO GEO para IA'],
  ['IA no e-commerce: política de dados de atendimento', 'LGPD e atendimento com IA'],
  ['IA no e-commerce: como avaliar recomendações', 'avaliação de recomendações IA'],
  ['IA no e-commerce: métricas de qualidade em chatbots', 'qualidade de chatbots em lojas virtuais'],
  ['IA no e-commerce: como revisar respostas incorretas', 'revisão de respostas de IA'],
  ['IA no e-commerce: padronização do catálogo', 'padronização de catálogos com IA'],
  ['IA no e-commerce: indicadores de busca de produtos', 'indicadores de busca inteligente'],
  ['IA no e-commerce: governança de recomendações', 'governança de recomendações IA'],
  ['IA no e-commerce: prevenção de conteúdo inventado', 'reduzir alucinação em e-commerce'],
  ['IA no e-commerce: teste controlado de funcionalidades', 'experimentos controlados com IA'],
  ['IA no e-commerce: análise de qualidade no atendimento', 'qualidade do atendimento com IA'],
  ['IA no e-commerce: avaliação de fornecedores', 'escolher fornecedores de IA'],
  ['IA no e-commerce: riscos de compartilhar dados', 'riscos de dados em IA'],
  ['IA no e-commerce: avaliação de respostas automatizadas', 'auditoria de respostas com IA'],
  ['IA no e-commerce: experimentos de jornada de compra', 'experimentos de jornada com IA'],
  ['IA no e-commerce: documentação de processos', 'documentação de fluxos de IA'],
  ['IA no e-commerce: métricas de revisão editorial', 'auditoria editorial de IA'],
  ['IA no e-commerce: verificação de informações de produto', 'checagem de informações de produtos'],
  ['IA no e-commerce: processos de correção e rollback', 'planos de rollback para IA'],
  ['IA no e-commerce: treinamento de equipes sem dados sensíveis', 'treinamento de equipes para IA'],
  ['IA no e-commerce: quando não automatizar decisões', 'limites de automação com IA'],
] as const

export async function GET(request: NextRequest) {
  // Vercel injects Authorization: Bearer <CRON_SECRET> into scheduled requests.
  // Never accept a query-string secret or a public unprotected trigger.
  if (!process.env.CRON_SECRET ||
      request.headers.get('authorization') !== 'Bearer ' + process.env.CRON_SECRET) {
    return NextResponse.json({ok: false, error: 'Não autorizado.'}, {status: 401})
  }
  if (process.env.VERCEL_ENV === 'production' &&
      process.env.CONTENT_AGENT_SOCIAL_PACKAGES_ENABLED === 'true' &&
      process.env.SANITY_API_WRITE_TOKEN) {
    try { await syncBlogSocialPackages(3) }
    catch (error) { console.error('[blog-to-social]',error instanceof Error ? error.message : 'unknown') }
  }
  if (process.env.VERCEL_ENV !== 'production' ||
      process.env.CONTENT_AGENT_AUTO_DRAFTS_ENABLED !== 'true' ||
      process.env.CONTENT_AGENT_AI_ENABLED !== 'true') {
    console.warn('[content-agent-cron] disabled', JSON.stringify({
      production: process.env.VERCEL_ENV === 'production',
      draftsEnabled: process.env.CONTENT_AGENT_AUTO_DRAFTS_ENABLED === 'true',
      aiEnabled: process.env.CONTENT_AGENT_AI_ENABLED === 'true',
    }))
    return NextResponse.json({ok: true, skipped: 'Autonomia desativada.'})
  }
  if (!process.env.CONTENT_AGENT_SECRET || !process.env.SANITY_API_WRITE_TOKEN) {
    console.error('[content-agent-cron] missing_credentials', JSON.stringify({
      agentSecret: Boolean(process.env.CONTENT_AGENT_SECRET),
      sanityWriteToken: Boolean(process.env.SANITY_API_WRITE_TOKEN),
    }))
    return NextResponse.json({ok: false, error: 'Credenciais de execução ausentes.'}, {status: 503})
  }

  const now = new Date()
  const day = now.toISOString().slice(0, 10)
  const lockId = 'content-agent-daily-' + day
  const existing = await writeClient.fetch<{
    status?: string; createdAt?: string; topic?: string
    publicationStatus?: string; qaPassed?: boolean; qaScore?: number
  } | null>(
    '*[_id == $id][0]{status,createdAt,topic,publicationStatus,qaPassed,qaScore}',
    {id: lockId},
  )
  const olderThanTwoHours = existing?.createdAt &&
    Date.parse(existing.createdAt) < now.getTime() - 2 * 60 * 60 * 1000
  // Temporary catch-up debt: count actual published dates, never backdate articles.
  const backlogStart = '2026-11-23T00:00:00.000Z'
  const backlogEnd = Date.parse('2026-12-15T00:00:00.000Z')
  const expected = Math.max(0, Math.floor((Date.parse(day+'T00:00:00.000Z')-Date.parse(backlogStart))/86400000)+1)
  const publishedSince = now.getTime()<backlogEnd && existing?.status==='published' ? await writeClient.fetch<number>(
    'count(*[_type == "post" && !(_id in path("drafts.**")) && publishedAt >= $start && publishedAt <= $end])',
    {start:backlogStart,end:now.toISOString()},
  ) : expected
  const catchup = now.getTime()<backlogEnd && publishedSince<expected
  const retryWindow = now.getUTCHours() >= 13
  // One additional attempt per day, only for a failed or stale timed-out job.
  // The separate recovery lock prevents repeated generation or duplicate posts.
  const recovery = Boolean(retryWindow && existing &&
    ((existing.status === 'published' && catchup) || existing.status === 'error' ||
      (existing.status === 'running' && olderThanTwoHours) ||
      // Any unpublished editorial result deserves one evening recovery attempt.
      // The first draft remains preserved; a different topic is freshly checked
      // against all the same QA and evidence gates, without duplicate posting.
      (existing.status === 'completed' && existing.publicationStatus === 'blocked_or_pending')))
  if (existing && !recovery) {
    console.info('[content-agent-cron] skipped', JSON.stringify({
      day, reason: 'day_already_processed', status: existing.status,
      publicationStatus: existing.publicationStatus || null,
    }))
    return NextResponse.json({ok: true, skipped: 'Dia já processado.', day})
  }
  const activeLockId = recovery ? lockId + '-recovery' : lockId

  // An editorial rejection must NOT reserve a topic for 30 days: with two
  // daily attempts, the 32-topic pool otherwise runs dry in just 16 days.
  // Published topics retain their 30-day exclusivity. Failed attempts cool
  // down for seven days and still undergo full editorial QA when retried.
  const publishedCutoff = new Date(now.getTime() - PUBLISHED_TOPIC_COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const attemptCutoff = new Date(now.getTime() - REJECTED_TOPIC_COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const start = Math.floor(now.getTime() / 86400000) % TOPICS.length
  const priorityTopics = TOPICS.filter(t=>/SEO e GEO e qualidade editorial|orçamento e custos de infraestrutura/.test(t[0]))
  const rotated = [...TOPICS.slice(start),...TOPICS.slice(0,start)]
  const ordered = recovery ? [...priorityTopics,...rotated.filter(t=>!priorityTopics.includes(t))] : rotated
  let selected: (typeof TOPICS)[number] | undefined
  let unavailable = 0
  for (let i = 0; i < TOPICS.length; i++) {
    const topic = ordered[i]
    const recoverySameTopic = Boolean(recovery && topic[0] === existing?.topic)
    if (recoverySameTopic) continue
    const [recentlyPublished, recentlyAttempted] = await Promise.all([
      writeClient.fetch<number>(
        'count(*[_type == "aiContentJob" && topic == $topic && createdAt > $cutoff && status in ["auto_published", "published_after_revision"]])',
        {topic: topic[0], cutoff: publishedCutoff},
      ),
      writeClient.fetch<number>(
        'count(*[_type == "aiContentJob" && topic == $topic && createdAt > $cutoff])',
        {topic: topic[0], cutoff: attemptCutoff},
      ),
    ])
    if (isTopicEligible({recentlyPublished, recentlyAttempted, recoverySameTopic})) {selected = topic; break}
    unavailable++
  }
  if (!selected) {
    console.warn('[content-agent-cron] no_eligible_topic', JSON.stringify({
      day, recovery, topicPool: TOPICS.length, unavailable,
      publishedCooldownDays: PUBLISHED_TOPIC_COOLDOWN_DAYS, rejectedCooldownDays: REJECTED_TOPIC_COOLDOWN_DAYS,
    }))
    return NextResponse.json({
      ok: true, skipped: 'Nenhuma pauta elegível no ciclo atual.', day,
      reason: 'topic_cooldown', topicPool: TOPICS.length,
    }, {headers: {'Cache-Control': 'no-store'}})
  }

  try {
    await writeClient.create({
      _id: activeLockId, _type: 'contentAgentDailyLock', day,
      status: 'running', createdAt: now.toISOString(), topic: selected[0],
    })
  } catch {
    console.info('[content-agent-cron] duplicate_execution', JSON.stringify({day, recovery}))
    return NextResponse.json({ok: true, skipped: 'Execução já reservada por outra chamada.', day})
  }

  try {
    const internalRequest = new NextRequest(new URL('/api/content-agent/run', request.url), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authorization: 'Bearer ' + process.env.CONTENT_AGENT_SECRET,
      },
      body: JSON.stringify({
        topic: selected[0],
        targetKeyword: selected[1],
        audience: 'gestores de lojas virtuais, agências e times de marketing digital',
      }),
    })
    const response = await createDraft(internalRequest)
    const payload = await response.json().catch(() => ({}))
    const created = response.ok && payload?.ok === true && payload?.mode === 'draft-only'
    const failureStage = !created && typeof payload?.stage === 'string' && /^[a-z0-9_-]{1,45}$/i.test(payload.stage)
      ? payload.stage : !created ? 'generation' : null
    const failureText = !created ? String(payload?.error || payload?.message || '') : ''
    const failureCategory = created ? null
      : /(?:gateway|upstream).*?(?:401|403)|autentica[cç][aã]o/i.test(failureText) ? 'authentication'
      : /\b429\b|rate.limit/i.test(failureText) ? 'rate_limit'
      : /custo|pre[cç]o|cat[aá]logo|modelo n[aã]o listado/i.test(failureText) ? 'model_or_budget'
      : /json|resposta vazia|response.*empty/i.test(failureText) ? 'model_output'
      : 'generation_error'
    const reportedSlug = typeof payload?.slug === 'string' &&
      /^[a-z0-9-]{1,100}$/.test(payload.slug) ? payload.slug : null
    if (!created) console.error('[content-agent-cron] generation_failed', JSON.stringify({
      day, topic: selected[0], recovery, slug: reportedSlug,
      httpStatus: response.status, failureStage, failureCategory,
    }))
    let published = false
    let publicUrl: string | null = null
    let publicationReasons: string[] = []
    if (created && process.env.CONTENT_AGENT_AUTO_PUBLISH_ENABLED === 'true') {
      try {
        const outcome = await attemptAutonomousPublish(String(payload.jobId), String(payload.postDraftId))
        published = outcome.published
        if (outcome.published) publicUrl = outcome.url
        else publicationReasons = outcome.reasons
      } catch (error) {
        publicationReasons = ['Erro na publicação automática; rascunho preservado.']
        console.error('[content-agent] Publish error:', error instanceof Error ? error.message : 'unexpected')
      }
    }
    await writeClient.patch(activeLockId).set({
      status: published ? 'published' : created ? 'completed' : 'error',
      finishedAt: new Date().toISOString(),
      jobId: created ? payload.jobId : null,
      postDraftId: created ? payload.postDraftId : null,
      qaScore: created ? Number(payload.qa?.score || 0) : null,
      qaPassed: created ? payload.qa?.passed === true : false,
      httpStatus: response.status,
      failureStage,
      failureCategory,
      publicationStatus: published ? 'published' : created ? 'blocked_or_pending' : 'not_generated',
      publicationReasons,
      publicUrl,
      publishedAt: published ? new Date().toISOString() : null,
    }).commit()
    console.info('[content-agent-cron] execution_result', JSON.stringify({
      day, topic: selected[0], recovery,
      result: published ? 'article_published' : created ? 'draft_created' : 'generation_failed',
      published, slug: reportedSlug,
      qaPassed: created ? payload.qa?.passed === true : false,
      qaScore: created ? Number(payload.qa?.score || 0) : null,
      publicationReasons: publicationReasons.slice(0, 4),
    }))
    return NextResponse.json({
      ok: created, day,
      result: published ? 'article_published' : created ? 'draft_created' : 'generation_failed',
      published,
      publicUrl,
      publicationReasons: publicationReasons.slice(0, 4),
      qaScore: created ? payload.qa?.score : null,
      qaPassed: created ? payload.qa?.passed : false,
      failureStage,
      failureCategory,
      httpStatus: response.status,
      // Never reveal an internal auth token or raw model response.
    }, {status: created ? 200 : 502})
  } catch (error) {
    console.error('[content-agent-cron] execution_interrupted', JSON.stringify({
      day, recovery, errorType: error instanceof Error ? error.name : 'unknown',
    }))
    await writeClient.patch(activeLockId).set({status: 'error', finishedAt: new Date().toISOString()}).commit().catch(() => {})
    return NextResponse.json({ok: false, error: 'A execução foi interrompida; sem nova tentativa automática hoje.'}, {status: 500})
  }
}
