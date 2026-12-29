'use client'
import {useEffect,useRef,useState} from 'react'
import Image from 'next/image'
import TrackedLink from './TrackedLink'
import styles from './page.module.css'

/* ---------- Título digitando ---------- */
const typeWords=['e-commerces','BI','automações com IA']
function Typewriter(){
 const [text,setText]=useState('')
 useEffect(()=>{
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
   setText(typeWords[0])
   let i=0
   const id=setInterval(()=>{i=(i+1)%typeWords.length;setText(typeWords[i])},2600)
   return ()=>clearInterval(id)
  }
  let word=0,char=0,deleting=false,timer=0
  const step=()=>{
   const current=typeWords[word]
   if(!deleting){
    char++;setText(current.slice(0,char))
    if(char===current.length){deleting=true;timer=window.setTimeout(step,1700);return}
    timer=window.setTimeout(step,78)
   }else{
    char--;setText(current.slice(0,char))
    if(char===0){deleting=false;word=(word+1)%typeWords.length;timer=window.setTimeout(step,380);return}
    timer=window.setTimeout(step,38)
   }
  }
  timer=window.setTimeout(step,450)
  return ()=>clearTimeout(timer)
 },[])
 return <span className={styles.typeWord} aria-hidden="true">{text}<span className={styles.caret}/></span>
}

/* ---------- Contadores animados ---------- */
function AnimatedNumber({end,suffix=''}:{end:number;suffix?:string}){
 const ref=useRef<HTMLSpanElement>(null)
 const started=useRef(false)
 const [val,setVal]=useState(0)
 useEffect(()=>{
  const el=ref.current
  if(!el)return
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setVal(end);return}
  const io=new IntersectionObserver(entries=>{
   if(entries[0].isIntersecting&&!started.current){
    started.current=true
    const t0=performance.now(),dur=1300
    const tick=(t:number)=>{const p=Math.min(1,(t-t0)/dur);setVal(Math.round(end*(1-Math.pow(1-p,3))));if(p<1)requestAnimationFrame(tick)}
    requestAnimationFrame(tick)
    io.disconnect()
   }
  },{threshold:.4})
  io.observe(el)
  return ()=>io.disconnect()
 },[end])
 return <span ref={ref}>{val}{suffix}</span>
}

/* ---------- Cartões de links ---------- */
type Interest='projeto'|'ecommerce'|'bi'|'conteudo'
type LiveLink={title:string;subtitle:string;href:string;icon:string;label?:string;featured?:boolean;brand?:'ey'|'velo'|'btc'|'book';logo?:string;spotlight?:boolean;tags:Interest[];details:string}

const publishedLinks:LiveLink[]=[
 {title:'Reserve o livro do Sidão · A Defesa Mais Importante',subtitle:'Um projeto editorial e digital do qual faço parte. Uma história real de futebol, fé e recomeços. Pré-reserva gratuita, sem pagamento agora.',href:'https://sidao12.com.br/pre-venda?utm_source=diego_bio&utm_medium=referral&utm_campaign=lancamento_livro',icon:'▥',label:'MEUS PROJETOS · PRÉ-RESERVA ABERTA',spotlight:true,brand:'book',logo:'/diego/livro-sidao-capa.webp',tags:['projeto','conteudo'],details:'Projeto editorial completo do qual faço parte: página de pré-reserva, estratégia digital e o ecossistema do livro do Sidão. A reserva é gratuita e sem pagamento agora.'},
 {title:'EyAgencia · minha agência',subtitle:'Estratégia digital, e-commerce, SEO e performance',href:'https://www.eyagencia.com.br/',icon:'✳',label:'MEUS NEGÓCIOS',featured:true,brand:'ey',logo:'/eyagencia-logo-verde.png',tags:['projeto','ecommerce','bi'],details:'Minha agência: estratégia digital, e-commerce, SEO, tráfego e dados para negócios que querem vender com previsibilidade. É daqui que saem os projetos sob medida, os BI e as automações.'},
 {title:'Velo Delivery · minha plataforma',subtitle:'Tecnologia própria para delivery, gestão e vendas online',href:'https://www.velodelivery.com.br/',icon:'◈',label:'PRODUTO DIGITAL',brand:'velo',logo:'https://velodelivery.com.br/Velo-Delivery.png',tags:['ecommerce','projeto'],details:'Plataforma própria de delivery e catálogo digital: o lojista vende pelo canal dele, com gestão e pedidos online, sem depender só de marketplace.'},
 {title:'Aprenda BTC em 21 minutos',subtitle:'21 milhões. 21 minutos. Dinheiro, inflação e Bitcoin na prática.',href:'https://btc21-aprenda.vercel.app',icon:'₿',label:'MINICURSO GRATUITO · 21 LIÇÕES',brand:'btc',tags:['conteudo'],details:'Minicurso gratuito em 21 lições curtas e diretas: dinheiro, inflação e Bitcoin explicados na prática, do zero ao essencial.'},
 {title:'Livros que eu li · minha biblioteca',subtitle:'Minha opinião, aprendizados e indicações',href:'/diego/livros',icon:'▥',label:'CATÁLOGO INTERATIVO',tags:['conteudo'],details:'Catálogo interativo com os livros que eu li: minha opinião sincera, os aprendizados que ficaram e as indicações que eu faria de novo.'},
 {title:'Minha playlist · YouTube Music',subtitle:'Músicas que acompanham minha rotina',href:'https://music.youtube.com/playlist?list=PLFV65sgoXYGw&si=hZmQB6RTTWlBMKmn',icon:'♫',label:'MINHA PLAYLIST',tags:['conteudo'],details:'A trilha que acompanha minha rotina de trabalho, criação e estrada, reunida no YouTube Music.'},
 {title:'Dia Nacional da Coleta de Alimentos',subtitle:'Nossa família há 11+ anos nesta corrente de solidariedade · 07/11/2026',href:'/diego/coleta-de-alimentos',icon:'♥',label:'AÇÃO SOLIDÁRIA · FAÇA PARTE',spotlight:true,tags:['projeto'],details:'Ação solidária nacional da qual minha família participa há mais de 11 anos. A próxima edição é em 07/11/2026 — vem fazer parte dessa corrente.'},
 {title:'Academia gratuita · IA na Prática',subtitle:'15 missões para aprender, aplicar e criar serviços com IA',href:'/academia-ia',icon:'✳',label:'CURSOS GRATUITOS · MISSÕES',tags:['conteudo','projeto'],details:'Academia gratuita com 15 missões práticas para aprender inteligência artificial aplicando — e transformar o aprendizado em serviço de verdade.'},
 {title:'Projetos e cases de e-commerce',subtitle:'Negócios, experiências e soluções em operação',href:'/clientes',icon:'▦',tags:['ecommerce','bi'],details:'Projetos e cases de e-commerce em operação: lojas e operações que implementei e acompanhei de perto, com dados e resultado.'}
]
const bioLinkIds=['livro_sidao_reserva','eyagencia','velo_delivery','btc21','livros','playlist','coleta_projeto','academia_ia','projetos']

function LiveCard({item,position,interest}:{item:LiveLink;position:number;interest:Interest|null}){
 const [open,setOpen]=useState(false)
 const external=item.href.startsWith('https://')
 const matched=!interest||item.tags.includes(interest)
 const shellClass=[item.featured?styles.featuredCard:item.spotlight?styles.spotlightCard:styles.linkCard,styles.cardShell,item.brand==='ey'?styles.eyCard:item.brand==='velo'?styles.veloCard:item.brand==='btc'?styles.btcCard:item.brand==='book'?styles.bookCard:'',interest?(matched?styles.cardMatch:styles.cardDim):''].filter(Boolean).join(' ')
 return (
  <div className={shellClass}>
   <TrackedLink linkId={bioLinkIds[position-1]||'outro'} position={position} href={item.href} className={styles.cardMain} target={external?'_blank':undefined} rel={external?'noopener noreferrer':undefined}>
    <span className={styles.cardIcon} aria-hidden="true">{item.logo?<Image src={item.logo} alt="" width={item.brand==='book'?68:62} height={item.brand==='book'?101:42} unoptimized={item.brand!=='book'}/>:item.icon}</span>
    <span className={styles.cardText}>
     {item.label?<span className={styles.cardKicker}>{item.label}</span>:null}
     <strong>{item.title}</strong>
     <small>{item.subtitle}</small>
    </span>
    <span className={styles.activeMark} aria-label="Link ativo" title="Link disponível">✓</span>
    <span className={styles.cardArrow} aria-hidden="true">↗</span>
   </TrackedLink>
   {open?<p className={styles.cardDetails}>{item.details}</p>:null}
   <div className={styles.cardToggleRow}>
    <button type="button" className={styles.cardToggle} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'Fechar ⌃':'Ver mais ⌄'}</button>
   </div>
  </div>
 )
}

/* ---------- Quiz "Conte meu projeto" ---------- */
const quizOptionSteps=[
 {key:'businessType',question:'Qual é o tipo do teu negócio?',options:['E-commerce','Loja física','Serviços','Outro negócio']},
 {key:'goal',question:'O que tu quer implementar?',options:['BI e dados','E-commerce','Automação com IA','Tráfego e vendas']},
 {key:'size',question:'Qual o tamanho do negócio hoje?',options:['Ainda não vendo online','Até R$ 50 mil/mês','De R$ 50 mil a R$ 300 mil/mês','Acima de R$ 300 mil/mês','Prefiro não informar']}
] as const
type QuizAnswers={businessType:string;goal:string;size:string;challenge:string;name:string;whatsapp:string;email:string;website:string}
const emptyAnswers:QuizAnswers={businessType:'',goal:'',size:'',challenge:'',name:'',whatsapp:'',email:'',website:''}

function ProjectQuiz(){
 const [step,setStep]=useState(0)
 const [answers,setAnswers]=useState<QuizAnswers>(emptyAnswers)
 const [status,setStatus]=useState<'idle'|'sending'|'done'|'error'>('idle')
 const [error,setError]=useState('')
 const [testMode,setTestMode]=useState(false)
 const total=5
 const set=(k:keyof QuizAnswers,v:string)=>setAnswers(a=>({...a,[k]:v}))
 const choose=(key:string,value:string)=>{
  set(key as keyof QuizAnswers,value)
  window.setTimeout(()=>setStep(s=>Math.min(s+1,total-1)),190)
 }
 const back=()=>{setError('');setStep(s=>Math.max(s-1,0))}
 async function submit(){
  if(answers.name.trim().length<2){setError('Me diz teu nome pra eu saber com quem falo.');return}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(answers.email.trim())){setError('Confere o e-mail, por favor.');return}
  const digits=answers.whatsapp.replace(/\D/g,'')
  if(digits.length<10||digits.length>13){setError('Confere o WhatsApp com DDD, por favor.');return}
  setStatus('sending');setError('')
  try{
   const r=await fetch('/api/diego/projeto',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(answers)})
   const data=await r.json().catch(()=>null)
   if(!r.ok||!data?.ok)throw new Error(data?.error||'Falha no envio.')
   setTestMode(data.mode==='test')
   setStatus('done')
  }catch(e){
   setStatus('error')
   setError(e instanceof Error?e.message:'Não foi possível enviar agora. Tenta de novo em um minuto.')
  }
 }
 function reset(){setAnswers(emptyAnswers);setStep(0);setStatus('idle');setError('')}
 return (
  <section className={styles.quiz} aria-labelledby="quiz-title">
   <span className={styles.panelEyebrow}><span/> CONTE MEU PROJETO</span>
   <h3 id="quiz-title" className={styles.quizTitle}>Quer implementar BI ou e-commerce no teu negócio?</h3>
   <p className={styles.quizSub}>Leva 1 minuto. Quem analisa sou eu — e já chego com o caminho pensado pro teu caso.</p>
   {status==='done'?(
    <div className={styles.quizSuccess} role="status">
     <span className={styles.quizCheck} aria-hidden="true">✓</span>
     <strong>Projeto recebido, {answers.name.trim().split(' ')[0]}!</strong>
     <p>Vou analisar o que tu contou e te chamo no WhatsApp ou no e-mail. Obrigado pela confiança.</p>
     {testMode?<p className={styles.quizTestNote}>Prévia em modo de teste: o envio foi validado, mas nenhum lead foi gravado nem e-mail enviado.</p>:null}
     <button type="button" className={styles.quizBack} onClick={reset}>Contar outro projeto</button>
    </div>
   ):(
    <>
     <div className={styles.quizMeta}><span>Passo {step+1} de {total}</span><span>{Math.round(((step+1)/total)*100)}%</span></div>
     <div className={styles.quizProgress} aria-hidden="true"><div className={styles.quizProgressFill} style={{width:((step+1)/total)*100+'%'}}/></div>
     {step<quizOptionSteps.length?(
      <div key={step}>
       <p className={styles.quizQuestion}>{quizOptionSteps[step].question}</p>
       <div className={styles.quizOptions}>
        {quizOptionSteps[step].options.map(opt=>(
         <button key={opt} type="button" className={[styles.quizOption,answers[quizOptionSteps[step].key]===opt?styles.quizOptionSelected:''].filter(Boolean).join(' ')} onClick={()=>choose(quizOptionSteps[step].key,opt)}>{opt}</button>
        ))}
       </div>
      </div>
     ):step===3?(
      <div>
       <p className={styles.quizQuestion}>Qual é o teu maior gargalo hoje?</p>
       <textarea className={styles.quizInput} rows={3} maxLength={300} placeholder="Ex.: vendo bem no Instagram, mas não tenho loja própria nem sei meus números…" value={answers.challenge} onChange={e=>set('challenge',e.target.value)}/>
       <div className={styles.quizActions}>
        <button type="button" className={styles.quizBack} onClick={back}>← Voltar</button>
        <button type="button" className={styles.quizNext} disabled={answers.challenge.trim().length<3} onClick={()=>setStep(4)}>Continuar →</button>
       </div>
      </div>
     ):(
      <div>
       <p className={styles.quizQuestion}>Pra fechar: como te chamo?</p>
       <div className={styles.quizFields}>
        <input className={styles.quizInput} type="text" autoComplete="name" maxLength={70} placeholder="Teu nome" value={answers.name} onChange={e=>set('name',e.target.value)}/>
        <input className={styles.quizInput} type="tel" autoComplete="tel" maxLength={25} placeholder="Teu WhatsApp (com DDD)" value={answers.whatsapp} onChange={e=>set('whatsapp',e.target.value)}/>
        <input className={styles.quizInput} type="email" autoComplete="email" maxLength={150} placeholder="Teu e-mail" value={answers.email} onChange={e=>set('email',e.target.value)}/>
        <input className={styles.honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={answers.website} onChange={e=>set('website',e.target.value)}/>
       </div>
       {error?<p className={styles.quizError} role="alert">{error}</p>:null}
       <div className={styles.quizActions}>
        <button type="button" className={styles.quizBack} onClick={back}>← Voltar</button>
        <button type="button" className={styles.quizSubmit} disabled={status==='sending'} onClick={submit}>{status==='sending'?'Enviando…':'Enviar meu projeto →'}</button>
       </div>
       {status==='error'&&!error?<p className={styles.quizError} role="alert">Não foi possível enviar agora. Tenta de novo em um minuto.</p>:null}
      </div>
     )}
     {step>0&&step<3?(
      <div className={styles.quizActions}><button type="button" className={styles.quizBack} onClick={back}>← Voltar</button><span/></div>
     ):null}
    </>
   )}
  </section>
 )
}

/* ---------- Carrossel de cases e conteúdos ---------- */
type CarouselItem={img:string;title:string;tag:string;href:string;contain?:boolean}
const carouselItems:CarouselItem[]=[
 {img:'/diego/livro-sidao-capa.webp',title:'Livro do Sidão · A Defesa Mais Importante',tag:'PROJETO EDITORIAL',href:'https://sidao12.com.br/pre-venda?utm_source=diego_bio&utm_medium=referral&utm_campaign=lancamento_livro'},
 {img:'/Relatorio e-commerce eyagencia.png',title:'Relatório de e-commerce',tag:'CASE · DADOS',href:'/clientes'},
 {img:'/evolucao-seo.png',title:'Evolução de SEO',tag:'CASE · SEO',href:'/clientes'},
 {img:'/eyagencia GA4 e ROAS Previsível.png',title:'GA4 e ROAS previsível',tag:'CASE · MÍDIA E DADOS',href:'/clientes'},
 {img:'/Autoridade Local GMB eyagencia.png',title:'Autoridade local no Google',tag:'CASE · GOOGLE',href:'/clientes'},
 {img:'/Domínio no Google Search eyagencia.png',title:'Domínio no Google Search',tag:'CASE · SEO',href:'/clientes'},
 {img:'/logo-mamedes-papeis.webp',title:'Mamedes Papéis',tag:'CLIENTE EYAGENCIA',href:'/clientes',contain:true},
 {img:'/logo-soller-embalagens.webp',title:'Soller Embalagens',tag:'CLIENTE EYAGENCIA',href:'/clientes',contain:true},
 {img:'/logo-sacola-online.webp',title:'Sacola Online',tag:'CLIENTE EYAGENCIA',href:'/clientes',contain:true},
 {img:'/diego/mosaico/startup-summit.jpg',title:'Startup Summit · Florianópolis',tag:'TRAJETÓRIA',href:'#trajetoria'}
]
function CasesCarousel(){
 return (
  <section className={styles.carouselSection} aria-labelledby="carousel-title">
   <div className={styles.sectionHead}>
    <h2 id="carousel-title">Cases e conteúdos recentes</h2>
    <span className={styles.building}>ARRASTE →</span>
   </div>
   <div className={styles.carousel}>
    {carouselItems.map(item=>(
     <a key={item.title} className={styles.carouselItem} href={item.href} target={item.href.startsWith('https://')?'_blank':undefined} rel={item.href.startsWith('https://')?'noopener noreferrer':undefined}>
      <span className={[styles.carouselImg,item.contain?styles.carouselImgContain:''].filter(Boolean).join(' ')}><Image src={item.img} alt="" fill sizes="250px" unoptimized/></span>
      <span className={styles.carouselText}><small>{item.tag}</small><strong>{item.title}</strong></span>
     </a>
    ))}
   </div>
  </section>
 )
}

/* ---------- Página interativa ---------- */
const interestChips:{id:Interest;label:string;whats:string}[]=[
 {id:'projeto',label:'Projeto sob medida',whats:'Olá, Diego! Vim pela sua página /diego e quero um projeto sob medida (BI, e-commerce ou automação com IA).'},
 {id:'ecommerce',label:'E-commerce',whats:'Olá, Diego! Vim pela sua página /diego e quero falar sobre e-commerce.'},
 {id:'bi',label:'BI',whats:'Olá, Diego! Vim pela sua página /diego e quero falar sobre BI e dados.'},
 {id:'conteudo',label:'Conteúdo e IA',whats:'Olá, Diego! Vim pela sua página /diego e quero falar sobre conteúdo e inteligência artificial.'}
]
const defaultWhats='Olá, Diego! Vim pela sua página /diego e quero conversar sobre um projeto.'

export default function BioInteractive(){
 const [interest,setInterest]=useState<Interest|null>(null)
 const activeChip=interestChips.find(c=>c.id===interest)
 const whatsHref='https://wa.me/5511949004006?text='+encodeURIComponent(activeChip?activeChip.whats:defaultWhats)
 return (
  <main className={styles.layout}>
   <section className={styles.identity} aria-labelledby="name">
    <div className={styles.storyMosaic} role="group" aria-label="Cinco fotos da minha trajetória profissional e familiar">
     <div className={styles.mosaicLead}><Image src="/diego/mosaico/startup-summit.jpg" alt="No Startup Summit em Florianópolis, ao lado de duas pessoas da equipe" fill sizes="(max-width:850px) 42vw, 175px" priority/></div>
     <div className={styles.mosaicTile}><Image src="/diego/mosaico/familia-festa.jpg" alt="Encontro em família ao ar livre" fill sizes="(max-width:850px) 26vw, 100px"/></div>
     <div className={styles.mosaicTile}><Image src="/diego/mosaico/familia-lara.jpg" alt="Celebração e chegada de um bebê à família" fill sizes="(max-width:850px) 26vw, 100px"/></div>
     <div className={styles.mosaicTile}><Image src="/diego/mosaico/familia-memorias.jpg" alt="Uma lembrança de infância e família" fill sizes="(max-width:850px) 26vw, 100px"/></div>
     <div className={styles.mosaicTile}><Image src="/diego/mosaico/familia-origens.jpg" alt="Memória de uma caminhada em família em meio à natureza" fill sizes="(max-width:850px) 26vw, 100px"/></div>
    </div>
    <p className={styles.eyebrow}>PROJETOS REAIS · CONHECIMENTO APLICADO</p>
    <h1 id="name">Diego <em>Lemes.</em></h1>
    <p className={styles.role}>Construo <Typewriter/><span className={styles.srOnly}>e-commerces, BI e automações com IA</span> — tecnologia e inteligência artificial na prática.</p>
    <p className={styles.intro}>Construo soluções digitais, conecto estratégia à execução e compartilho o que aprendo pelo caminho.</p>
    <div className={styles.chips} aria-label="Áreas de atuação"><span>E-commerce</span><span>IA & automação</span><span>Projetos digitais</span></div>
    <div className={styles.numbers} aria-label="Experiência profissional">
     <div><b><AnimatedNumber end={11} suffix="+"/></b><small>anos de<br/>experiência</small></div>
     <div><b><AnimatedNumber end={200} suffix="+"/></b><small>projetos<br/>implementados</small></div>
     <div><b>2014</b><small>formação<br/>ComSchool</small></div>
    </div>
    <TrackedLink linkId="instagram" position={publishedLinks.length+1} className={styles.instagram} href="https://www.instagram.com/tidiegolemes/" target="_blank" rel="noopener noreferrer">
     <span className={styles.instagramIcon} aria-hidden="true">◎</span>
     Acompanhe no Instagram <span aria-hidden="true">↗</span>
    </TrackedLink>
    <section id="trajetoria" className={styles.story}>
     <div className={styles.storyTag}>UM POUCO SOBRE MIM</div>
     <h2>Experiência que virou método.</h2>
     <p>Sou formado em <strong>Gerência de E-commerce pela ComSchool (2014)</strong>. Atuei por dois anos, entre <strong>2013 e 2014, na Soluções Net</strong>, antiga plataforma de e-commerce de São José (SC). Foi ali que ampliei minha experiência técnica na implantação e evolução de lojas virtuais.</p>
     <p>Depois segui com minha própria agência, a <strong>EyAgencia</strong>, assumindo a implementação e o desenvolvimento de projetos para negócios de diferentes portes. Já <strong>implementei mais de 200 projetos</strong> e ajudei a<strong> escalar muitas lojas virtuais</strong>, combinando estratégia, tecnologia, marketing, dados e automação.</p>
     <p>Hoje também construo produtos digitais, como a <strong>Velo Delivery</strong>, e exploro aplicações práticas de inteligência artificial.</p>
    </section>
   </section>

   <div className={styles.resources}>
    <div className={styles.introPanel}>
     <span className={styles.panelEyebrow}><span/> PORTAL DE LINKS</span>
     <h2>Ideias em movimento.<br/><span>Conhecimento para compartilhar.</span></h2>
     <p>Explore os projetos e conteúdos disponíveis agora. Aprenda, descubra novas ideias e acompanhe meus projetos.</p>
    </div>

    <ProjectQuiz/>

    <section className={styles.linkSection} aria-labelledby="active-title">
     <div className={styles.selector}>
      <p className={styles.selectorLabel}>O QUE TU PROCURA?</p>
      <div className={styles.selectorChips} role="group" aria-label="Filtrar cartões por interesse">
       {interestChips.map(chip=>(
        <button key={chip.id} type="button" className={[styles.chipBtn,interest===chip.id?styles.chipBtnActive:''].filter(Boolean).join(' ')} aria-pressed={interest===chip.id} onClick={()=>setInterest(v=>v===chip.id?null:chip.id)}>{chip.label}</button>
       ))}
      </div>
      {activeChip?<p className={styles.selectorHint}>Destaquei os cartões de <strong>{activeChip.label}</strong> pra ti. Toca no chip de novo pra limpar — e o botão de WhatsApp aqui embaixo já monta a mensagem nesse tema.</p>:null}
     </div>
     <div className={styles.sectionHead}>
      <h2 id="active-title">Projetos, cursos, livros e solidariedade</h2>
      <span className={styles.ready}><span/> DISPONÍVEL</span>
     </div>
     <div className={styles.cardList}>{publishedLinks.map((item,index)=><LiveCard key={item.title} item={item} position={index+1} interest={interest}/>)}</div>
    </section>

    <CasesCarousel/>

    <div className={styles.veloStrip} aria-label="Em breve: Velo Social">
     <span className={styles.mutedIcon} aria-hidden="true">▶</span>
     <span className={styles.cardText}>
      <span className={styles.cardKicker}>EM BREVE</span>
      <strong>Velo Social — 1 vídeo, todas as redes</strong>
      <small>Poste o mesmo vídeo em todas as redes de uma vez. Em desenvolvimento.</small>
     </span>
     <span className={styles.soonBadge}>EM BREVE</span>
    </div>

    <TrackedLink linkId="contato" position={publishedLinks.length+2} className={styles.whatsappBtn} href={whatsHref} target="_blank" rel="noopener noreferrer">
     <span aria-hidden="true">✆</span> {activeChip?`Falar comigo sobre ${activeChip.label}`:'Falar comigo no WhatsApp'} <span aria-hidden="true">↗</span>
    </TrackedLink>
   </div>
  </main>
 )
}
