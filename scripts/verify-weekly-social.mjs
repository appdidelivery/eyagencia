import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeBrandMotivationSvg,makeBrandMotivationStorySvg} from './brand-social-visual.mjs'

const cron=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8')).crons
const schedule=Object.fromEntries(cron.map(item=>[item.path,item.schedule]))
assert.equal(schedule['/api/cron/content-agent'],'30 12,22 * * *')
assert.equal(schedule['/api/cron/social-agent'],'0 13,21 * * 1,4,5')
assert.equal(schedule['/api/cron/velo-blog-social'],'0 16,23 * * 0,2')
assert.equal(schedule['/api/cron/native-reposts'],'20 14,16 * * 3,6')
assert.equal(schedule['/api/cron/social-assets'],'15 14,23 * * 0,2')
assert.equal(schedule['/api/cron/eyagencia-carousel'],'45 14,23 * * 0,2')
assert.equal(schedule['/api/cron/eyagencia-crosspost'],'15 0,16 * * *')
assert.equal(schedule['/api/cron/social-news'],'20 21,23 * * 6')
assert.equal(schedule['/api/cron/weekly-stories'],'0 16,23 * * 1,5')
assert.equal(cron.length,Object.keys(schedule).length,'All scheduled paths must be unique')
// Only the Velo blog agent owns the two original feed days; Wednesday/Saturday
// remain the existing, unchanged original-source editorial reposts.
const engine=readFileSync(new URL('../app/api/social-agent/engine.ts',import.meta.url),'utf8')
assert.match(engine,/brand\.slug==='velo-delivery'/)
assert.match(engine,/!\[0,2\]\.includes\(weekday\)/)
for(const slug of ['eyagencia','velo-delivery']){
  const monday=makeBrandMotivationSvg({
    slug,topic:'Bom dia. Uma nova semana começa com escolhas conscientes.',date:'2026-11-09',
  })
  const friday=makeBrandMotivationSvg({
    slug,topic:'Que o fim de semana traga descanso e boas lembranças.',date:'2026-11-13',closing:true,
  })
  for(const art of [monday,friday]){
    assert.ok(art.includes('width="1080"'))
    assert.ok(art.includes('height="1080"'))
    assert.ok(art.includes('xmlns="http://www.w3.org/2000/svg"'))
    assert.ok(art.includes('font-family="Noto Sans"'))
  }
  for(const art of [
    makeBrandMotivationStorySvg({slug,topic:'Bom dia. Fé e disciplina para começar.',date:'2026-11-09'}),
    makeBrandMotivationStorySvg({slug,topic:'Que venha um descanso merecido.',date:'2026-11-13',closing:true}),
  ]){
    assert.ok(art.includes('width="1080" height="1920"'))
    assert.ok(art.includes('Veja o post completo no perfil.'))
  }
}
console.info('[weekly-social-selftest] EYAGENCIA authorial Mon/Thu/Fri; Velo original blog Tue/Sun; existing source-editorial Wed/Sat kept unchanged')

// Each brand owns a separate scheduled execution, with the same editorial slots.
assert.equal(schedule['/api/cron/velo-native-reposts'],'26 14,16 * * 3,6')
assert.equal(schedule['/api/cron/velo-social-news'],'26 21,23 * * 6')
for(const route of ['native-reposts','social-news','velo-native-reposts','velo-social-news']){
 const body=readFileSync(new URL('../app/api/cron/'+route+'/route.ts',import.meta.url),'utf8')
 assert.ok(body.includes("runIndustryNewsRadar('"+(route.startsWith('velo-')?'velo-delivery':'eyagencia')+"')"))
}
const story=readFileSync(new URL('../app/api/social-agent/motivationStories.ts',import.meta.url),'utf8')
assert.ok(story.includes("weekday==='Mon'?1:3"))
assert.ok(story.includes("'social-blog-velo-delivery-'"))
assert.ok(story.includes("if(!post?.instagramPostId||!post.topic)"))

// Canonical production domain redirects apex to www; POST must accept the
// browser's exact canonical origin without weakening CSRF or OAuth PKCE.
for(const file of ['app/lib/social-google-oauth.ts','app/api/admin/social/google-publish/route.ts']){
 const body=readFileSync(new URL('../'+file,import.meta.url),'utf8')
 assert.ok(body.includes("const origin='https://www.eyagencia.com.br'"))
 assert.ok(body.includes("request.headers.get('origin')!==origin"))
}

// The portfolio form is the primary UX. Existing consent is reused only
// after independent identity verification and never replaces another target.
const googlePanel=readFileSync(new URL('../app/admin/social/google/page.tsx',import.meta.url),'utf8')
const googleOAuth=readFileSync(new URL('../app/lib/social-google-oauth.ts',import.meta.url),'utf8')
const googleBinding=readFileSync(new URL('../app/lib/social-google-binding.ts',import.meta.url),'utf8')
assert.ok(googlePanel.includes('Conectar perfis Google'))
assert.ok(googlePanel.includes('Adicionar canal YouTube'))
assert.ok(!googlePanel.includes('Testar autorização Google'))
assert.ok(googleOAuth.includes('a.brand===m.brand&&a.target===m.target'))
assert.ok(googleOAuth.includes('existing&&existing.target!==match.target'))
assert.ok(googleOAuth.includes("form.get('consent')!=='yes'"))
assert.ok(googleOAuth.includes("code_challenge_method:'S256'"))
assert.ok(googleBinding.includes("res.items.length!==1||res.nextPageToken"))
assert.ok(googleBinding.includes("loc.domain===brandDomain(brand)"))
for(const brand of ['eyagencia','velo-delivery','porcao-de-fe','curtindo-brasil'])assert.ok(googleBinding.includes(brand))
console.info('[google-portfolio] simplified connection and destination guards verified')

// Explicit mapping is restricted to channels returned by the authorized Google session.
assert.ok(googlePanel.includes('Confirmar vínculo YouTube'))
assert.ok(googlePanel.includes('name="target" required'))
assert.ok(googlePanel.includes('name="brand" required'))
assert.ok(googleOAuth.includes("form.get('action')==='confirm_youtube'"))
assert.ok(googleOAuth.includes("form.get('confirm')!=='yes'"))
assert.ok(googleOAuth.includes("youtubeCandidates(await pendingAccess(refresh))"))
assert.ok(googleOAuth.includes("x.target===form.get('target')"))
assert.ok(googleOAuth.includes("other!==brand&&existing.target===candidate.target"))
assert.ok(googleOAuth.includes("other===brand&&existing.target!==candidate.target"))
assert.ok(googleOAuth.includes("createCipheriv('aes-256-gcm',pendingKey(),iv)"))
assert.ok(googleOAuth.includes("decipher.setAAD(Buffer.from(sub))"))
assert.ok(googleOAuth.includes("p.exp>Date.now()"))
console.info('[youtube-confirmation] explicit channel selection and session safeguards verified')

// Discovery requests explicit channel IDs and never saves incomplete lists.
assert.ok(googleOAuth.includes("part:'id,snippet'"))
assert.ok(googleOAuth.includes("data?.pageInfo?.totalResults===0?[]:null"))
assert.ok(googleOAuth.includes("seenPages.has(page)"))
assert.ok(googleOAuth.includes("throw Error('youtube_response_invalid')"))
assert.ok(googleOAuth.includes("throw Error('youtube_pagination_incomplete')"))
assert.ok(googlePanel.includes("youtube_no_channels:"))
assert.ok(googlePanel.includes("youtube_response_invalid:"))
assert.ok(googlePanel.includes("youtube_pagination_incomplete:"))
console.info('[youtube-discovery] explicit IDs, invalid data and pagination safeguards verified')
