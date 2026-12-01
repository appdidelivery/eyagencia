import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

const pages = {
 home: {
  title: "Sophia Social AI",
  description: "Assistente editorial da EyAgencia para planejamento, revisão e gestão de conteúdo de marcas autorizadas.",
  sections: [
   ["Planejamento e criação", "A Sophia reúne pautas, roteiros, textos e ativos de conteúdo por marca. O material gerado por IA precisa de revisão de fatos, direitos de uso e adequação editorial."],
   ["Controle de publicação", "A autorização de uma rede social não equivale à aprovação de uma publicação. A integração TikTok está em desenvolvimento; o fluxo previsto permitirá ao responsável conferir o perfil de destino, editar a legenda, escolher as opções de visibilidade disponíveis e aprovar o envio. Não há publicação TikTok habilitada nesta versão."],
   ["Contato", "Para participar de testes ou solicitar informações sobre a ferramenta, escreva para contato@eyagencia.com.br."]
  ]
 },
 termos: {
  title: "Termos de uso — Sophia Social AI",
  description: "Minuta dos termos aplicáveis ao serviço Sophia Social AI da EyAgencia, em fase de desenvolvimento.",
  sections: [
   ["Operador e disponibilidade", "A Sophia é uma iniciativa da EyAgencia de E-commerce, Marketing Social e Digital. A integração TikTok está em desenvolvimento e depende de aprovação e disponibilidade das APIs. Não há promessa de aprovação, distribuição, alcance ou resultado comercial."],
   ["Uso autorizado", "A ferramenta destina-se a responsáveis autorizados pelas contas e conteúdos de suas marcas. O usuário deve possuir os direitos necessários sobre mídias, marcas, textos, música e demais materiais, e respeitar as regras de cada plataforma."],
   ["Revisão e consentimento", "Conteúdo assistido por IA pode conter erros. O responsável deve revisar fatos, direitos, legendas e opções de publicação. Nenhuma autorização genérica substitui a aprovação exigida pela plataforma. O usuário poderá cancelar o envio antes de confirmá-lo."],
   ["Integrações e suspensão", "As plataformas podem limitar ou revogar acessos. O usuário pode revogar permissões pela plataforma de origem e solicitar desconexão à EyAgencia. A operação pode ser suspensa em caso de risco, uso indevido ou perda de autorização."],
   ["Contato e direitos", "Dúvidas, solicitações de suporte e pedidos relacionados ao serviço podem ser enviados a contato@eyagencia.com.br. Os direitos assegurados pela legislação aplicável permanecem preservados."]
  ]
 },
 privacidade: {
  title: "Política de privacidade — Sophia Social AI",
  description: "Minuta de transparência sobre o tratamento de dados na Sophia Social AI.",
  sections: [
   ["Responsável e situação atual", "A EyAgencia de E-commerce, Marketing Social e Digital é responsável por esta iniciativa. Nesta versão, não existe integração TikTok funcional ou coleta de tokens TikTok pelas páginas da Sophia. Esta minuta deve ser revista antes de habilitar a integração."],
   ["Dados previstos para a integração", "Após consentimento e implementação, o serviço poderá tratar identificador e nome do perfil autorizado, credenciais OAuth, permissões concedidas, mídia e legendas selecionadas para publicação e registros técnicos do resultado. O objetivo é conectar a conta, identificar o destino e executar ações autorizadas. Não se solicita a senha do TikTok."],
   ["Finalidade e bases legais", "O tratamento deverá limitar-se à prestação do serviço solicitado, à segurança, às obrigações legais aplicáveis e às autorizações exigidas pela plataforma. A autorização OAuth não substitui a definição da base legal adequada segundo a LGPD."],
   ["Compartilhamento e segurança", "A execução poderá envolver as APIs oficiais das redes sociais e fornecedores de hospedagem e produção de conteúdo, limitados às finalidades necessárias. Antes da integração, deverão ser definidos os fornecedores, os prazos de retenção, a segregação das credenciais, os controles de acesso e o procedimento de exclusão."],
   ["Direitos e desconexão", "O titular pode solicitar informação, acesso, correção, eliminação quando aplicável e revisão do tratamento pelo e-mail contato@eyagencia.com.br. Permissões concedidas ao aplicativo podem ser revogadas na plataforma de origem. A solicitação de exclusão será tratada conforme a legislação e obrigações de retenção aplicáveis."],
   ["Cookies e navegação", "Estas páginas integram o site da EyAgencia, que utiliza recursos de navegação e medição. A configuração de cookies e fornecedores deverá ser revisada antes de disponibilizar as funções de integração."]
  ]
 }
} as const;
type Props = {params: Promise<{section?: string[]}>};
function keyFor(section?: string[]) {
 if (!section || section.length===0) return "home";
 if (section.length===1 && (section[0]==="termos" || section[0]==="privacidade")) return section[0];
 return null;
}
export function generateStaticParams(){return [{section:[]},{section:["termos"]},{section:["privacidade"]}];}
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const key=keyFor((await params).section);
 if(!key)return {};
 return {title:pages[key].title,description:pages[key].description,alternates:{canonical:"https://eyagencia.com.br/sophia"+(key==="home"?"":"/"+key)},robots:{index:false,follow:false}};
}
export default async function SophiaPublicPage({params}:Props){
 const key=keyFor((await params).section);
 if(!key)notFound();
 const page=pages[key];
 return <main className="min-h-screen bg-slate-950 text-slate-100">
  <div className="mx-auto max-w-4xl px-6 py-16">
   <nav aria-label="Sophia" className="mb-10 flex flex-wrap gap-5 text-sm text-emerald-300">
    <Link href="/sophia">Sophia Social AI</Link><Link href="/sophia/termos">Termos</Link><Link href="/sophia/privacidade">Privacidade</Link>
   </nav>
   <p className="mb-4 text-xs font-bold uppercase tracking-widest text-emerald-300">EyAgencia · Desenvolvimento</p>
   <h1 className="text-4xl font-bold md:text-5xl">{page.title}</h1>
   <p className="mt-5 text-lg text-slate-300">{page.description}</p>
   <p className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">Prévia em desenvolvimento. Integração TikTok não disponível. Documentos legais sujeitos à revisão antes do lançamento.</p>
   <div className="mt-10 space-y-8">{page.sections.map(([title,body])=><section key={title}><h2 className="text-xl font-bold">{title}</h2><p className="mt-2 leading-7 text-slate-300">{body}</p></section>)}</div>
   <footer className="mt-12 border-t border-slate-800 pt-6 text-sm text-slate-400">EyAgencia · 1 de dezembro de 2026 · <a className="text-emerald-300" href="mailto:contato@eyagencia.com.br">contato@eyagencia.com.br</a></footer>
  </div>
 </main>;
}
