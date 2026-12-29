import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeBrandMotivationSvg,makeBrandMotivationStorySvg} from './brand-social-visual.mjs'
import {CLIENT_BRANDS,clientEditorial,makeClientBrandSlideSvg} from './client-brand-social.mjs'
import {existsSync} from 'node:fs'


const cron=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8')).crons
const schedule=Object.fromEntries(cron.map(item=>[item.path,item.schedule]))
assert.equal(schedule['/api/cron/content-agent'],'30 12,22 * * *')
assert.equal(schedule['/api/cron/social-agent'],'0 13 * * 1')
assert.equal(schedule['/api/cron/client-brand-social'],'0 13 * * 1')
assert.equal(schedule['/api/cron/velo-blog-social'],'0 16 * * 0,2')
assert.equal(schedule['/api/cron/native-reposts'],'20 14 * * 3')
assert.equal(schedule['/api/cron/social-assets'],'15 13 * * 0')
assert.equal(schedule['/api/cron/eyagencia-carousel'],'45 14 * * 0')
assert.equal(schedule['/api/cron/eyagencia-crosspost'],'15 16,23 * * 0')
assert.equal(schedule['/api/cron/social-news'],undefined)
// Weekly motivation stories distribute the existing Mon/Fri feed package
// (same category as the crosspost): scheduled since the 29/12/2026 audit so
// EY feed posts always ship with their story in the same flow.
assert.equal(schedule['/api/cron/weekly-stories'],'20 13 * * 1,5')
assert.equal(cron.length,Object.keys(schedule).length,'All scheduled paths must be unique')
// Only three EYAGENCIA and two Velo primary feed slots remain.
// Crossposts distribute an existing package, and blog/CRM crons are separate.
const engine=readFileSync(new URL('../app/api/social-agent/engine.ts',import.meta.url),'utf8')
assert.match(engine,/brand\.slug==='velo-delivery'/)
assert.match(engine,/!\[0,2\]\.includes\(weekday\)/)
assert.equal((engine.match(/!\[1\]\.includes\(weekday\)/g)||[]).length,2)
const carousel=readFileSync(new URL('../app/api/social-agent/eyagenciaCarousel.ts',import.meta.url),'utf8')
const crosspost=readFileSync(new URL('../app/api/cron/eyagencia-crosspost/route.ts',import.meta.url),'utf8')
assert.ok(carousel.includes("localWeekday!=='Sun'"))
assert.ok(crosspost.includes("dayName!=='Sun'"))
const slots=(path)=>{const [,hours,,,days]=schedule[path].split(' ');return hours.split(',').length*days.split(',').length}
assert.equal(slots('/api/cron/social-agent')+slots('/api/cron/native-reposts')+slots('/api/cron/eyagencia-carousel'),3)
assert.equal(slots('/api/cron/velo-blog-social'),2)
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
console.info('[weekly-social-selftest] EYAGENCIA Mon/Wed/Sun (3 feed slots); Velo Tue/Sun (2 feed slots); extra standalone jobs paused')

// Extra radar routes remain available for maintenance but are not scheduled.
assert.equal(schedule['/api/cron/velo-native-reposts'],undefined)
assert.equal(schedule['/api/cron/velo-social-news'],undefined)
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


for(const slug of ['mamedes-papeis','soller-embalagens']){
 const brand=CLIENT_BRANDS[slug]
 assert.ok(existsSync(new URL('../public/'+brand.logo,import.meta.url)),'Official client logo missing: '+slug)
 const first=clientEditorial(slug,'2026-12-21')
 const second=clientEditorial(slug,'2026-12-28')
 assert.notEqual(first.kind,second.kind,'Weekly motivation/curiosity must alternate: '+slug)
 assert.equal(first.slides.length,8,'Carousel must contain cover, six tips and CTA')
 assert.equal(second.slides.length,8)
 assert.ok(first.caption.includes(brand.hashtag))
 for(let i=0;i<8;i++){
  const svg=makeClientBrandSlideSvg({slug,day:'2026-12-21',kind:first.kind,slide:i+1,
   headline:first.slides[i].headline,detail:first.slides[i].detail})
  assert.ok(svg.includes('width="1080" height="1080"'))
  assert.ok(svg.includes('Noto Sans'))
  assert.ok(svg.includes('DESLIZE PARA CONTINUAR')||svg.includes('COMPARTILHE COM A EQUIPE'))
 }
}
const clientCron=readFileSync(new URL('../app/api/cron/client-brand-social/route.ts',import.meta.url),'utf8')
const clientPublisher=readFileSync(new URL('../app/api/social-agent/clientBrands.ts',import.meta.url),'utf8')
assert.ok(clientCron.includes("runClientBrandPublishing()"))
assert.ok(clientPublisher.includes("verifiedMetaAccounts("))
assert.ok(clientPublisher.includes("publishStartedAt:new Date().toISOString()"))
assert.ok(clientPublisher.includes("credentials-missing"))
assert.ok(clientPublisher.includes("already-processed"))
console.info('[sophia-client-social] two Monday clients, 8-slide carousels, aliases, logo files and Meta guards verified')
