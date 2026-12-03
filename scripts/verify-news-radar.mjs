import assert from 'node:assert/strict'
import {
  NEWS_SOURCES, decodeHtml, safeArticleUrl, extractNewsLinks,
  extractNewsDate, articleHeadline, isRecent, rankHeadline,
} from './news-source-parser.mjs'
const source=NEWS_SOURCES.eyagencia
assert.equal(decodeHtml('gest&atilde;o &amp; loja'),'gest&atilde;o & loja')
assert.equal(safeArticleUrl('https://evil.example/noticias/seo-em-lojas',source),null)
assert.equal(safeArticleUrl('http://www.ecommercebrasil.com.br/noticias/seo-em-lojas',source),null)
assert.equal(safeArticleUrl('https://www.ecommercebrasil.com.br/noticias/seo-em-lojas?page=1',source),
  'https://www.ecommercebrasil.com.br/noticias/seo-em-lojas')
assert.equal(safeArticleUrl('/noticias/seo-de-lojas-virtuais',source),
  'https://www.ecommercebrasil.com.br/noticias/seo-de-lojas-virtuais')
const html='<nav><a href="https://evil.example/noticias/malicioso">Notícia maliciosa no portal</a></nav>'+
  '<h3><a href="/noticias/novidades-no-ecommerce">Mudanças no e-commerce &amp; SEO</a></h3>'
assert.equal(extractNewsLinks(html,source).length,1)
assert.match(extractNewsLinks(html,source)[0].title,/SEO/)
assert.equal(articleHeadline('<h1>Novidades em <strong>SEO</strong> para lojas</h1>'),
  'Novidades em SEO para lojas')
assert.equal(extractNewsDate('<meta property="article:published_time" content="2026-11-02T15:00:00Z">')?.toISOString(),
  '2026-11-02T15:00:00.000Z')
assert.equal(extractNewsDate('<time datetime="2026-10-30T12:00:00-03:00">Data</time>')?.toISOString(),
  '2026-10-30T15:00:00.000Z')
assert.equal(extractNewsDate('<h1>Bares e restaurantes</h1><div>Publicado em: 30/10/2026</div>')?.getUTCDate(),30)
assert.equal(isRecent(new Date('2026-10-30T12:00:00Z'),new Date('2026-11-03T12:00:00Z')),true)
assert.equal(isRecent(new Date('2026-09-01T12:00:00Z'),new Date('2026-11-03T12:00:00Z')),false)
assert.ok(rankHeadline('IA transforma o checkout do e-commerce','eyagencia')>0)
assert.ok(rankHeadline('Delivery ganha novos canais para bares e restaurantes','velo-delivery')>0)
assert.equal(rankHeadline('Discussões eleitorais dividem empresários no setor','velo-delivery'),-1)
console.info('[industry-news-selftest] source whitelist, date, relevance and originality safeguards passed')

// Source captions must mention the actual verified social publisher.
import {sourceInstagramHandle} from './news-source-parser.mjs'
for(const [host,handle] of Object.entries({
  'www.ecommercebrasil.com.br':'ecommercebrasil',
  'abrasel.com.br':'abrasel',
  'www.nuvemshop.com.br':'nuvemshop',
  'tray.com.br':'traycommerce',
}))if(sourceInstagramHandle(host)!==handle)throw Error('Source handle mismatch '+host)


// Permanent source-wiring regression guard; complements live image QA.
// No paid calls are made during a build.
import {readFileSync} from 'node:fs'
const read=(name)=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const premium=read('app/api/social-agent/premiumSlide.ts')
const radar=read('app/api/social-agent/newsRadar.ts')
const engine=read('app/api/social-agent/engine.ts')
const assets=read('app/api/cron/social-assets/route.ts')
const publisher=read('app/api/social-agent/eyagenciaCarousel.ts')
const socialRender=read('scripts/social-media-render.mjs')
const preview=read('app/api/qa/radar-cover/route.ts')
assert.match(premium,/resize\(1080,1350,\{fit:'contain'/)
import {assessPremiumVisual,PREMIUM_VISUAL_TARGET} from './premium-visual-policy.mjs'
assert.equal(PREMIUM_VISUAL_TARGET,65)
assert.deepEqual(assessPremiumVisual({score:70,critical:false}),{usable:true,preferred:true})
assert.deepEqual(assessPremiumVisual({score:60,critical:false}),{usable:true,preferred:false})
assert.deepEqual(assessPremiumVisual({score:100,critical:true}),{usable:false,preferred:false})
assert.deepEqual(assessPremiumVisual({score:90}),{usable:false,preferred:false})
assert.deepEqual(assessPremiumVisual({score:-1,critical:false}),{usable:false,preferred:false})
assert.match(premium,/assessPremiumVisual\(verdict\)/)
assert.match(premium,/return usableFallback/)
assert.match(premium,/slide\.cta/)
assert.match(premium,/SOCIAL_AGENT_IMAGES_ENABLED!=='true'/)
assert.match(premium,/throw Error\('Arte final reprovada pela revisao visual'\)/)
assert.match(radar,/renderPremiumSlide\(brand,slide,i\+j\)/)
assert.match(engine,/renderPremiumSlide\('velo-delivery'/)
assert.match(engine,/return premiumInterior\(/)
assert.match(assets,/premiumRenderer:renderPremiumSlide/)
assert.match(socialRender,/await premiumRenderer\('eyagencia'/)
assert.match(publisher,/mediaVersion == "premium-gpt-image-v4"/)
assert.match(preview,/renderPremiumSlide\(brand,/)
console.info('[premium-visual-contract] shared renderer, no-crop, QA threshold, and version gate verified')
