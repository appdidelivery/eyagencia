import type {Metadata} from "next";
import Form from "./Form";
import "./diagnostico.css";
const title="Diagnóstico gratuito do seu site | EYAGENCIA";
const description="Teste a página inicial no celular. Receba por e-mail uma análise de desempenho, SEO e acessibilidade com orientações práticas.";
export const metadata:Metadata={title,description,alternates:{canonical:"/diagnostico-gratuito"},openGraph:{title,description,url:"/diagnostico-gratuito",type:"website"}};
export default function Diagnostico(){
 return <main className="eydiag">
  <header><a href="/"><img src="/eyagencia-logo-verde.png" alt="EYAGENCIA" width="150" height="46"/></a><a href="#duvidas">Como funciona ↓</a></header>
  <div className="edhero"><section><div className="edtag">Análise gratuita para celular</div>
   <h1>O que está <em>travando</em> seu site?</h1>
   <p>Descubra o que pode atrasar o carregamento, dificultar a leitura ou atrapalhar sua presença no Google. Veja por onde começar.</p>
   <div className="edexample"><small>EXEMPLO DE RELATÓRIO</small>
   <div className="edmeter"><b>Conteúdo principal</b><strong>4,2 s</strong></div>
   <div className="edtrack"><i/></div><div className="edscale"><span>0 s</span><span>Referência de até 2,5 s</span><span>5 s</span></div>
   <p>Comece pela imagem de destaque. Confira o peso do arquivo, ajuste o tamanho para celular e repita o teste.</p></div>
  </section><Form/></div>
  <section id="duvidas"><h2>Antes de começar</h2>
   <details><summary>O que vou receber?</summary><p>Depois de confirmar seu e-mail, você vê o resultado na tela e recebe uma cópia por e-mail. Usamos o Google PageSpeed Insights para avaliar o desempenho, o SEO técnico e a acessibilidade da página inicial. Cada problema identificado na análise vem com uma sugestão de melhoria.</p></details>
   <details><summary>Preciso dar acesso ao meu site?</summary><p>Não. Basta o domínio público. Não pedimos senha nem acesso às suas vendas. O teste simula uma visita em celular e os resultados variam entre medições.</p></details>
   <details><summary>Como meus dados serão usados?</summary><p>Enviamos o endereço do site ao Google para a medição. A EYAGENCIA registra seus dados e o resultado no CRM para atender ao pedido. O contato comercial é opcional. Para retirar sua autorização ou solicitar a exclusão dos dados, escreva para <a href="mailto:contato@eyagencia.com.br">contato@eyagencia.com.br</a>.</p></details>
  </section><footer>EYAGENCIA <a href="/">Voltar ao site ↗</a></footer>
 </main>
}