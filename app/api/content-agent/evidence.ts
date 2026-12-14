import {readSnapshot,writeSnapshot} from '../../lib/crm-blob.ts'
// Independent, source-bounded research used by the preview content agent.
// Only these reviewed, first-party URLs are fetched; request input never
// determines a URL (prevents SSRF). A reachable page is not proof a claim is true.

type CatalogEntry = {id: string; title: string; publisher: string; url: string; area: string}

export type EvidenceSource = CatalogEntry & {
  excerpt: string
  retrievedAt: string
}

export type EvidenceBundle = {
  topic: string
  retrievedAt: string
  sources: EvidenceSource[]
  missing: string[]
  mode: 'official-sources' | 'out-of-scope'
}

const CATALOG: CatalogEntry[] = [
  {
    id: 'anpd-ia',
    title: 'ANPD — Por que Inteligência Artificial?',
    publisher: 'ANPD',
    url: 'https://www.gov.br/anpd/pt-br/sandbox/por-que-inteligencia-artificial',
    area: 'ia-e-dados',
  },
  {
    id: 'anpd-pl',
    title: 'ANPD — análise preliminar do PL 2.338/2023',
    publisher: 'ANPD',
    url: 'https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-publica-analise-preliminar-do-projeto-de-lei-no-2338-2023-que-dispoe-sobre-o-uso-da-inteligencia-artificial',
    area: 'regulacao',
  },
  {
    id: 'mdic-ecommerce',
    title: 'MDIC — Programa E-commerce.BR 2025',
    publisher: 'MDIC',
    url: 'https://www.gov.br/mdic/pt-br/assuntos/sdic/comercio-e-servicos/e-commercebr/e-commercebr-2025',
    area: 'comercio',
  },
  {
    id: 'mdic-observatorio',
    title: 'MDIC — Observatório do Comércio Eletrônico Nacional',
    publisher: 'MDIC',
    url: 'https://www.gov.br/mdic/pt-br/assuntos/sdic/observatorio/projetos',
    area: 'comercio',
  },
  {
    id: 'mdic-dados',
    title: 'MDIC — Perguntas frequentes sobre dados do comércio eletrônico',
    publisher: 'MDIC',
    url: 'https://www.gov.br/mdic/pt-br/assuntos/sdic/observatorio/perguntas-frequentes/perguntas-frequentes-sobre-o-dashboard-de-comercio-eletronico',
    area: 'comercio',
  },
  {
    id: 'anpd-sandbox',
    title: 'ANPD — Metodologia de testagem do Sandbox Regulatório de IA',
    publisher: 'ANPD',
    url: 'https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-publica-metodologia-de-testagem-do-sandbox-regulatorio-em-inteligencia-artificial-e-protecao-de-dados',
    area: 'regulacao',
  },
]

export function normalizeEvidence(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export function isOfficialSourceUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname === 'www.gov.br' && CATALOG.some(
      (entry) => entry.url === parsed.origin + parsed.pathname.replace(/\/$/, ''),
    )
  } catch {
    return false
  }
}

function readableText(html: string): string {
  // Use main article area where possible to reduce navigation noise. Strip
  // scripts/styles and tags; cap what may be supplied to the LLM.
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)
  const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)
  const segment = (main || article)?.[1] || html
  return segment
    .replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    // Preserve adjacent text broken up by inline HTML spans (common in gov.br).
    .replace(/<\/?(?:span|strong|b|i|em|u|small)\b[^>]*>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:nbsp|#160);/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#(?:39|x27);/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14000)
}

const CACHE_PATH='ey-crm/content-agent/official-evidence-v1.json'
const MAX_AGE_MS=24*60*60*1000
function evidenceConfig(){
 const token=process.env.BLOB_READ_WRITE_TOKEN,storeId=token?.split('_')[3]
 return process.env.VERCEL_ENV==='production'&&token&&storeId&&/^[A-Za-z0-9]+$/.test(storeId)?{token,storeId}:null
}
export function freshOfficialEvidence(items:unknown[],now=Date.now()):EvidenceSource[]{
 const result:EvidenceSource[]=[]
 for(const value of items){
  if(!value||typeof value!=='object')continue
  const item=value as Partial<EvidenceSource>,entry=CATALOG.find(x=>x.id===item.id&&x.url===item.url)
  const timestamp=Date.parse(item.retrievedAt||'')
  if(!entry||!Number.isFinite(timestamp)||timestamp>now||now-timestamp>MAX_AGE_MS||typeof item.excerpt!=='string'||item.excerpt.length<250||item.excerpt.length>14000)continue
  if(!result.some(x=>x.id===entry.id))result.push({...entry,excerpt:item.excerpt,retrievedAt:item.retrievedAt!})
 }
 return result
}
async function retrieveSource(entry: CatalogEntry): Promise<EvidenceSource | null> {
  try {
    const response = await fetch(entry.url, {
      // Cache official pages up to 30 minutes to reduce transient throttling.
      next: {revalidate: 1800},
      signal: AbortSignal.timeout(9000),
      headers: {Accept: 'text/html'},
      redirect: 'follow',
    })
    if (!response.ok) return null
    const finalUrl = new URL(response.url)
    if (finalUrl.hostname !== 'www.gov.br') return null
    const type = response.headers.get('content-type') || ''
    if (!type.includes('text/html')) return null
    const length = Number(response.headers.get('content-length') || '0')
    if (length > 1800000) return null
    const html = (await response.text()).slice(0, 1800000)
    const excerpt = readableText(html)
    if (excerpt.length < 250) return null
    return {...entry, excerpt, retrievedAt: new Date().toISOString()}
  } catch {
    return null
  }
}

// Read-only: no paid APIs and no AI calls. The fixed collection is deliberately
// scoped to the editorial AI/e-commerce pilot; other topics fail closed.
export async function fetchEditorialEvidence(topic: string): Promise<EvidenceBundle> {
  const now = new Date().toISOString()
  const inScope = /(?:e[\s-]?commerce|com[eé]rcio eletr[oô]nico|intelig[eê]ncia artificial|\bia\b|lgpd|marketing digital)/i.test(topic)
  if (!inScope) return {topic, retrievedAt: now, sources: [], missing: [], mode: 'out-of-scope'}
  const sources: EvidenceSource[] = []
  const missing: string[] = []
  const cfg=evidenceConfig()
  const snapshot=cfg?await readSnapshot<EvidenceSource>(CACHE_PATH,cfg).catch(()=>null):null
  const cached=freshOfficialEvidence(snapshot?.rows||[],Date.parse(now))
  const live:EvidenceSource[]=[]
  // Avoid concurrent bursts to gov.br, which intermittently rate-limits requests.
  // In each wave read one AI/governance source and one commerce source. Stop
  // early when both areas have verified pages, but retry with alternatives
  // when an official endpoint fails.
  const waves: string[][] = [
    ['anpd-ia', 'mdic-dados'],
    ['anpd-sandbox', 'mdic-ecommerce'],
    ['anpd-pl', 'mdic-observatorio'],
  ]
  for (const ids of waves) {
    const entries = ids.map((id) => CATALOG.find((entry) => entry.id === id)!)
    const fetched = await Promise.all(entries.map(retrieveSource))
    fetched.forEach((source, index) => {
      if(source){sources.push(source);live.push(source)}
      else {
        const prior=cached.find(x=>x.id===entries[index].id)
        if(prior){sources.push(prior);console.info('[content-agent] official_evidence_cache_hit',{id:prior.id,retrievedAt:prior.retrievedAt})}
        else missing.push(entries[index].id)
      }
    })
    if (sources.some((source) => source.area === 'comercio') &&
        sources.some((source) => source.area !== 'comercio') &&
        sources.length >= 2) break
  }
  if(cfg&&live.length){
    const merged=[...live,...cached.filter(x=>!live.some(y=>y.id===x.id))]
    await writeSnapshot(merged,cfg,CACHE_PATH,snapshot?.version).catch(()=>console.warn('[content-agent] official_evidence_cache_write_failed'))
  }
  return {topic,retrievedAt:now,sources,missing,mode:'official-sources'}
}

export function evidenceCoverage(bundle: EvidenceBundle) {
  const commerce = bundle.sources.some((source) => source.area === 'comercio')
  const artificialIntelligence = bundle.sources.some(
    (source) => source.area === 'ia-e-dados' || source.area === 'regulacao',
  )
  return {
    commerce,
    artificialIntelligence,
    ready: bundle.sources.length >= 2 && commerce && artificialIntelligence,
  }
}

export function inspectFactEvidence(factCheck: Record<string, any>, bundle: EvidenceBundle): string[] {
  const problems: string[] = []
  const coverage = evidenceCoverage(bundle)
  if (!coverage.ready) {
    problems.push('Fontes insuficientes: são exigidas referências de comércio eletrônico e IA/proteção de dados.')
  }
  if (!Array.isArray(factCheck.approvedFacts) || !factCheck.approvedFacts.length) {
    problems.push('Nenhum fato aprovado com evidência rastreável.')
    return problems
  }
  for (const [index, fact] of factCheck.approvedFacts.entries()) {
    const confidence = Number(fact?.confidence)
    const source = bundle.sources.find((entry) => entry.url === fact?.sourceUrl)
    const quote = typeof fact?.evidenceQuote === 'string' ? normalizeEvidence(fact.evidenceQuote) : ''
    if (!Number.isFinite(confidence) || confidence < 90) {
      problems.push('Fato ' + (index + 1) + ': confiança inferior a 90%.')
    }
    if (!source) {
      problems.push('Fato ' + (index + 1) + ': URL não corresponde a uma fonte consultada.')
    } else if (quote.length < 25 || !normalizeEvidence(source.excerpt).includes(quote)) {
      problems.push('Fato ' + (index + 1) + ': citação deve ser trecho LITERAL e CONTÍNUO da fonte consultada.')
    }
  }
  return problems
}

export function keepFactsWithVerbatimEvidence(
  factCheck: Record<string, any>,
  bundle: EvidenceBundle,
): Array<Record<string, any>> {
  if (!Array.isArray(factCheck.approvedFacts)) return []
  return factCheck.approvedFacts.filter((fact: Record<string, any>) => {
    const source = bundle.sources.find((entry) => entry.url === fact?.sourceUrl)
    const quote = normalizeEvidence(fact?.evidenceQuote)
    return source &&
      Number.isFinite(Number(fact?.confidence)) &&
      Number(fact.confidence) >= 90 &&
      quote.length >= 25 &&
      normalizeEvidence(source.excerpt).includes(quote)
  })
}

export function sanitizeArticleSources(
  article: Record<string, any>,
  bundle: EvidenceBundle,
): Array<{title: string; url: string}> {
  if (!Array.isArray(article.sources)) return []
  const valid = new Set(bundle.sources.map((source) => source.url))
  const added = new Set<string>()
  return article.sources
    .filter((item: any) => {
      const url = item?.url
      if (!valid.has(url) || added.has(url)) return false
      added.add(url)
      return true
    })
    .map((item: any) => ({title: bundle.sources.find((src) => src.url === item.url)!.title, url: item.url}))
}

// Recovery is deliberately source-first: the model never invents a quote or a
// claim. Each claim says only what the official document literally contains.
// These anchors can rescue an otherwise empty free-model fact-check, but they
// still pass the normal strict evidence and publication QA gates.
export function buildSourceAnchoredFacts(bundle: EvidenceBundle): Array<Record<string, any>> {
  if (!evidenceCoverage(bundle).ready) return []
  const groups = [
    {kind: 'comercio', matches: (area: string) => area === 'comercio',
      signal: /com[eé]rcio eletr[oô]nico|notas? fiscais?|dashboard|servi[cç]os digitais|vendas? online|dados do com[eé]rcio/i},
    {kind: 'ia', matches: (area: string) => area === 'ia-e-dados' || area === 'regulacao',
      signal: /intelig[eê]ncia artificial|prote[cç][aã]o de dados|dados pessoais|sandbox regulat[oó]rio|aprendizado de m[aá]quina/i},
  ]
  const result: Array<Record<string, any>> = []
  for (const group of groups) {
    for (const source of bundle.sources.filter((item) => group.matches(item.area))) {
      const sentences = source.excerpt.replace(/\s+/g, ' ').match(/[^.!?]+(?:[.!?]|$)/g) || []
      const excerpt = sentences.map((sentence) => sentence.trim()).find((sentence) =>
        sentence.length >= 85 && sentence.length <= 1200 &&
        group.signal.test(sentence) &&
        !/^(?:menu|in[ií]cio|buscar|compartilhar|acessar|ouvir|conte[uú]do)/i.test(sentence),
      )
      if (!excerpt) continue
      const fragment = excerpt.slice(0, 180)
      const lastSpace = fragment.lastIndexOf(' ')
      const quote = (fragment.length < excerpt.length && lastSpace > 85
        ? fragment.slice(0, lastSpace) : fragment).trim()
      if (normalizeEvidence(quote).length < 65 ||
          !normalizeEvidence(source.excerpt).includes(normalizeEvidence(quote))) continue
      result.push({
        claim: 'A página oficial do ' + source.publisher + ' registra literalmente: “' + quote + '”.',
        confidence: 95,
        sourceUrl: source.url,
        evidenceQuote: quote,
      })
      break
    }
  }
  return inspectFactEvidence({approvedFacts: result}, bundle).length === 0 ? result : []
}

export function testEditorialEvidence(): Array<{name: string; passed: boolean}> {
  const testBundle: EvidenceBundle = {
    topic: 'IA',
    retrievedAt: '2026-10-21T00:00:00Z',
    mode: 'official-sources',
    missing: [],
    sources: [
      { ...CATALOG[0], retrievedAt: '2026-10-21T00:00:00Z', excerpt: 'A proteção de dados pessoais exige finalidades claras, proporcionais e transparentes para sistemas de inteligência artificial.' },
      { ...CATALOG[2], retrievedAt: '2026-10-21T00:00:00Z', excerpt: 'O projeto piloto de comércio eletrônico oferece oportunidades de capacitação e digitalização para negócios brasileiros.' },
    ],
  }
  return [
    {name: 'URL externa ou arbitrária nunca entra na lista oficial', passed: !isOfficialSourceUrl('https://evil.example.com/anpd')},
    {name: 'URL oficial conhecida é reconhecida', passed: isOfficialSourceUrl(CATALOG[0].url)},
    {name: 'Bloqueia fonte inventada', passed: inspectFactEvidence({approvedFacts: [{confidence: 99, sourceUrl: 'https://fake.example', evidenceQuote: 'A proteção de dados pessoais exige finalidades claras'}]}, testBundle).length > 0},
    {name: 'Aceita citação textual ligada à fonte lida', passed: inspectFactEvidence({approvedFacts: [{confidence: 95, sourceUrl: CATALOG[0].url, evidenceQuote: 'A proteção de dados pessoais exige finalidades claras, proporcionais e transparentes'}]}, testBundle).length === 0},
    {name: 'Não inclui links não consultados nas referências', passed: sanitizeArticleSources({sources: [{url: CATALOG[0].url}, {url: 'https://fake.example'}]}, testBundle).length === 1},
    {name: 'Exige cobertura de IA e de comércio eletrônico', passed: evidenceCoverage(testBundle).ready},
    {name: 'Bloqueia dossiê só de IA, sem mercado', passed: !evidenceCoverage({...testBundle, sources: [testBundle.sources[0]]}).ready},
    {name: 'Recuperação usa somente citações oficiais literais', passed: (() => {
      const facts = buildSourceAnchoredFacts(testBundle)
      return facts.length === 2 && inspectFactEvidence({approvedFacts: facts}, testBundle).length === 0 &&
        facts.every((fact) => fact.claim.includes(fact.evidenceQuote))
    })()},
    {name: 'Recuperação não inventa fatos quando falta domínio temático', passed:
      buildSourceAnchoredFacts({...testBundle, sources: [testBundle.sources[0]]}).length === 0},
    {name: 'Recuperação bloqueia texto de navegação irrelevante', passed:
      buildSourceAnchoredFacts({...testBundle, sources: testBundle.sources.map((item) => ({
        ...item, excerpt: 'Menu Inicial Contato e outras informações úteis da página oficial. '.repeat(5),
      }))}).length === 0},
    {name: 'Conserva apenas fatos comprovados por citação literal', passed: keepFactsWithVerbatimEvidence({approvedFacts: [
      {confidence: 96, sourceUrl: CATALOG[0].url, evidenceQuote: 'A proteção de dados pessoais exige finalidades claras, proporcionais'},
      {confidence: 96, sourceUrl: CATALOG[0].url, evidenceQuote: 'frase inventada que não está na fonte consultada'},
    ]}, testBundle).length === 1},
  ]
}
