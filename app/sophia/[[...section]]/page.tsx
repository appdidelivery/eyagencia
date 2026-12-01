import type {Metadata} from 'next'
import Link from 'next/link'
import {notFound} from 'next/navigation'
const pages={
 home:{title:'Sophia Social AI',description:'Assistente editorial para planejamento, criação e revisão de conteúdo original.',sections:[
 ['Planejamento','A Sophia auxilia na organização de pautas, textos e mídias. O responsável deve revisar fatos, direitos de uso e conteúdo antes de distribuir.'],
 ['TikTok — piloto de autenticação','O piloto restrito em Sandbox permite testar a autorização e a leitura da identidade de um perfil de teste. Não há publicação, agendamento TikTok ou vínculo permanente habilitado.'],
 ['Contato','Para informações sobre o serviço ou o piloto, escreva para contato@eyagencia.com.br.']]},
 termos:{title:'Termos de uso — Sophia Social AI',description:'Condições do piloto restrito de autenticação TikTok.',sections:[
 ['Responsável e disponibilidade','A Sophia é uma iniciativa da EyAgencia de E-commerce, Marketing Social e Digital. O piloto não garante disponibilidade, aprovação do TikTok, alcance ou resultado comercial.'],
 ['Uso autorizado','Somente responsáveis autorizados podem participar do piloto. Não compartilhe senhas ou credenciais de terceiros. Utilize conteúdo original ou licenciado e respeite as regras das plataformas.'],
 ['Escopo e consentimento','O teste solicita autorização específica para ler a identidade do perfil. Não autoriza publicação, armazenamento permanente de credenciais ou automação. É possível cancelar antes de autorizar.'],
 ['Revogação e suporte','Revogue permissões nas configurações do TikTok. Para dúvidas e solicitações, escreva para contato@eyagencia.com.br. Os direitos previstos na legislação aplicável permanecem preservados.']]},
 privacidade:{title:'Política de privacidade — Sophia Social AI',description:'Informações sobre o tratamento de dados no piloto de autenticação TikTok.',sections:[
 ['Responsável','A EyAgencia de E-commerce, Marketing Social e Digital é responsável pelo piloto. Contato de privacidade: contato@eyagencia.com.br.'],
 ['Dados e finalidade','Com sua autorização, o piloto pode receber código OAuth, tokens de acesso e renovação, identificador do perfil, nome de exibição e permissões. Esses dados são utilizados no servidor para verificar a autorização e identidade do perfil. A sessão administrativa existente restringe o acesso aos responsáveis autorizados. Não solicitamos a senha do TikTok.'],
 ['Retenção e controles','O código do piloto não grava tokens TikTok em banco de dados ou cookies. Um cookie seguro e restrito ao navegador registra temporariamente o nome de exibição, os últimos caracteres do identificador e a vinculação à sessão administrativa por até dez minutos. O cookie de verificação OAuth também expira em dez minutos. A hospedagem pode manter registros técnicos de requisições; seus prazos e controles devem ser revisados antes do lançamento.'],
 ['Compartilhamento','Utilizamos os serviços oficiais do TikTok para autenticação e leitura do perfil, Google para a sessão administrativa e Vercel para hospedagem. As páginas específicas da Sophia não carregam o script GTM do site. O piloto não usa dados TikTok para anúncios, treinamento de modelos ou publicação.'],
 ['Direitos e revogação','Você pode cancelar o fluxo, revogar permissões no TikTok e solicitar informação, acesso, correção ou eliminação quando aplicável pelo e-mail contato@eyagencia.com.br, conforme a legislação aplicável.']]}
} as const
type Props={params:Promise<{section?:string[]}>}
function pageKey(section?:string[]){
 if(!section||!section.length)return 'home'
 if(section.length===1&&(section[0]==='termos'||section[0]==='privacidade'))return section[0]
 return null
}
export function generateStaticParams(){return [{section:[]},{section:['termos']},{section:['privacidade']}]}
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const key=pageKey((await params).section)
 return key?{title:pages[key].title,description:pages[key].description,alternates:{canonical:'https://www.eyagencia.com.br/sophia'+(key==='home'?'':'/'+key)},robots:{index:false,follow:false}}:{}
}
export default async function SophiaPage({params}:Props){
 const key=pageKey((await params).section)
 if(!key)notFound()
 const page=pages[key]
 return <main className="min-h-screen bg-slate-950 text-slate-100"><div className="mx-auto max-w-4xl px-6 py-16">
 <nav aria-label="Sophia" className="mb-10 flex flex-wrap gap-5 text-sm text-emerald-300"><Link href="/sophia">Sophia Social AI</Link><Link href="/sophia/termos">Termos</Link><Link href="/sophia/privacidade">Privacidade</Link></nav>
 <p className="mb-4 text-xs font-bold uppercase tracking-widest text-emerald-300">EyAgencia · Piloto restrito</p>
 <h1 className="text-4xl font-bold">{page.title}</h1><p className="mt-5 text-lg text-slate-300">{page.description}</p>
 <p className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">Homologação em Sandbox. Publicação TikTok não habilitada. Condições e política do piloto sujeitas à revisão antes do lançamento e da submissão definitiva.</p>
 <div className="mt-10 space-y-8">{page.sections.map(([title,body])=><section key={title}><h2 className="text-xl font-bold">{title}</h2><p className="mt-2 leading-7 text-slate-300">{body}</p></section>)}</div>
 {key==='home'&&<p className="mt-8"><Link className="text-emerald-300 underline" href="/admin/social/tiktok">Acessar diagnóstico administrativo do TikTok</Link></p>}
 <footer className="mt-12 border-t border-slate-800 pt-6 text-sm text-slate-400">EyAgencia · 1 de dezembro de 2026 · <a href="mailto:contato@eyagencia.com.br">contato@eyagencia.com.br</a></footer>
 </div></main>
}
