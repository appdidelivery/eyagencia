export const PUBLICATION_QA_MINIMUM = 65

// QA models sometimes answer with {type} instead of {dimension} and omit the
// blocking flag entirely (27/12/2026: a QA 88 article was blocked solely by
// the inventory check because two pure style notes arrived in that shape).
// Normalize the schema WITHOUT weakening the gate: the dimension is recovered
// from `type` when absent, and `blocking` is only defaulted to false when the
// issue is low severity AND its dimension is one of the categories the QA
// contract itself defines as non-blocking observations. Medium/high severity,
// factual or source dimensions, unknown dimensions and malformed entries are
// returned untouched and therefore remain blocking.
const ADVISORY_DIMENSIONS = ['style','seo','structure','clarity','repetition','format','metadata','geo']
export function normalizeEditorialIssues(issues: unknown): unknown {
  if (!Array.isArray(issues)) return issues
  return issues.map(issue => {
    if (!issue || typeof issue !== 'object' || Array.isArray(issue)) return issue
    const item = {...(issue as Record<string, unknown>)}
    if (item.dimension === undefined && typeof item.type === 'string') {
      item.dimension = item.type
    }
    if (item.blocking === undefined &&
        String(item.severity) === 'low' &&
        ADVISORY_DIMENSIONS.includes(String(item.dimension))) {
      item.blocking = false
    }
    return item
  })
}

export function hasBlockingEditorialIssues(issues: unknown): boolean {
  if (!Array.isArray(issues)) return true
  return issues.some(issue => {
    if (!issue || typeof issue !== 'object' || Array.isArray(issue)) return true
    const item = issue as Record<string, unknown>
    // Explicitly noncritical editorial polish is advisory; factual/source,
    // risk, unknown or explicitly blocking findings remain blocking.
    return !(['low','medium'].includes(String(item.severity)) &&
      ['style','seo','structure','clarity','repetition','format','metadata','geo'].includes(String(item.dimension)) &&
      item.blocking === false)
  })
}

export function editorialQaApproved(qa: Record<string, unknown>): boolean {
  return typeof qa.passed === 'boolean' && typeof qa.score === 'number' &&
    Number.isFinite(qa.score) && qa.score >= PUBLICATION_QA_MINIMUM && qa.score <= 100 &&
    qa.publicationRisk === 'low' && !hasBlockingEditorialIssues(normalizeEditorialIssues(qa.issues))
}

// Reuse only existing article text; never synthesize a factual claim or
// silently truncate a sentence into a misleading statement. Re-run all QA
// on the repaired article before considering publication.
export function repairSeoMetadata<T extends Record<string, unknown>>(article: T): T {
  const clean = (v: unknown) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''
  const fits = (text: string, min: number, max: number) => text.length >= min && text.length <= max
  const seoTitle = clean(article.seoTitle)
  const seoDescription = clean(article.seoDescription)
  const title = clean(article.title)
  const excerpt = clean(article.excerpt)
  const sentences = excerpt.split(/(?<=[.!?])\s+/u)
  const bodySentences = (Array.isArray(article.sections) ? article.sections : []).flatMap(section => {
    const paragraphs = (section as {paragraphs?:unknown})?.paragraphs
    return Array.isArray(paragraphs) ? paragraphs.flatMap(p=>clean(p).split(/(?<=[.!?])\\s+/u)) : []
  })
  const candidate = [excerpt, ...sentences, ...bodySentences].find(value => fits(value,110,165))
  return {
    ...article,
    seoTitle: fits(seoTitle,40,70) ? seoTitle : fits(title,40,70) ? title : seoTitle,
    seoDescription: fits(seoDescription,110,165) ? seoDescription : candidate || seoDescription,
  }
}


/** Keep article and verdict together; never use a score to override a blocker. */
export function preferEditorialCandidate(
  currentQa: Record<string, unknown>, currentIssues: string[],
  nextQa: Record<string, unknown>, nextIssues: string[],
): boolean {
  const rank = (qa: Record<string, unknown>, issues: string[]) => {
    const risk = qa.publicationRisk === 'low' ? 0 : qa.publicationRisk === 'medium' ? 1 : 2
    const blocking = Array.isArray(qa.issues)
      ? qa.issues.filter(issue => hasBlockingEditorialIssues([issue])).length
      : Number.MAX_SAFE_INTEGER
    const score = typeof qa.score === 'number' && Number.isFinite(qa.score) && qa.score >= 0 && qa.score <= 100
      ? qa.score : -1
    return [editorialQaApproved(qa) && issues.length === 0 ? 0 : 1,
      risk, issues.length, blocking, -score]
  }
  const a = rank(currentQa, currentIssues)
  const b = rank(nextQa, nextIssues)
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return b[i] < a[i]
  }
  return false
}

// Only exact known deterministic formatting findings can be advisory.
export function isAdvisoryStructureIssue(issue:string):boolean {
  return ['Título SEO fora da faixa de 40 a 70 caracteres.','Descrição SEO fora da faixa de 110 a 165 caracteres.','FAQ contém perguntas duplicadas.','Seções do artigo possuem títulos duplicados.'].includes(issue)
}
