import Link from 'next/link'
import {redirect} from 'next/navigation'
import {getCrmUser} from '@/app/lib/crm-google-session'
import {batch,batchDate} from '@/app/lib/sophia-lote-20261202'
import '../sophia.css'
export const dynamic='force-dynamic'
export const runtime='nodejs'
export const metadata={title:'Sophia | Lote editorial 02/12',robots:{index:false,follow:false}}
export default async function Page(){
 if(!await getCrmUser())redirect('/admin')
 return <main className="sp-shell"><header className="sp-header"><div><Link href="/admin/social">← Central Sophia</Link><h1>Lote editorial · 02/12</h1><p>Roteiros, textos e direção criativa preparados. Nenhum áudio, vídeo, imagem, envio ou cobrança foi disparado por esta tela.</p></div></header>
 <section className="sp-section"><h2>Materiais de hoje</h2><p>Dois pacotes de conteúdo originais para revisão. Roteiros curtos de podcast: duração depende da narração; não equivalem aos episódios longos recorrentes previstos. Os nomes Speaker 1 e Speaker 2 são marcações, não texto a narrar.</p>{batch.map(b=><article key={b.slug} className="sp-section"><h2>{b.brand}</h2><h3>{b.title}</h3><p><strong>Referências:</strong> {b.ref}</p><details open><summary>Roteiro de podcast · duas vozes</summary>{b.turns.map((t,i)=><p key={i}>{t}</p>)}</details><details><summary>Roteiro Short / Reel</summary><p>{b.short}</p><p>{b.visual}</p></details><details><summary>Legenda e pacote YouTube</summary><p>{b.caption}</p><p><strong>Título:</strong> {b.title}</p><p><strong>Descrição:</strong> {b.description}</p><p><strong>Tags:</strong> {b.tags.join(', ')}</p><p><strong>Hashtags:</strong> {b.hashtags}</p><p><strong>Miniatura:</strong> {b.headline}</p></details><p><strong>Infoproduto:</strong> {b.product}</p><p><strong>CTA:</strong> {b.cta}</p><p><strong>Revisar antes de distribuir:</strong> {b.checks}</p><p>Estado: texto produzido; mídia, QA técnico, URL final e autorização de envio pendentes.</p><form method="post" action="/api/admin/social/lote"><input type="hidden" name="brand" value={b.slug}/><input type="hidden" name="batch" value={batchDate}/><label><input type="checkbox" name="confirm" value="yes" required/> Registrar estes textos no acervo como materiais em revisão, sem agendar nem publicar.</label><p><button className="sp-button" type="submit">Registrar no CMS</button></p></form></article>)}</section></main>
}
