<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## EYAGENCIA — Deploys livres (25/11/2026)

- Publicações autorizadas em qualquer horário, dia e quantidade, conforme necessidade do trabalho. Não há janelas obrigatórias, limite diário nem espera até o próximo dia útil.
- Git auto-deploy permitido; usar a integração Vercel para publicar alterações quando estiverem prontas. Não criar um segundo build se o mesmo SHA já estiver em fila ou pronto no ambiente desejado.
- Manter verificações técnicas proporcionais: build, segurança, integrações e rollback. Não desativar cron jobs, integrações, autenticação ou proteções de dados para acelerar publicação.
- Conferir status real da publicação no Vercel e informar falhas ou bloqueios. Alterações de dados e CMS não exigem deploy de código.


## Contrato editorial e visual obrigatório — EYAGENCIA e Velo Delivery (03/12/2026)

Aprovado pelo proprietário em 03/12/2026. Referência visual: qa/radar-visual-samples-20261202, commit 1c52e29aa048319a40614e145ab762e3c5cca9ef, diretório qa-radar/premium (quatro resultados reais do agente, QA 100/100/98/100).

- Feed/carrossel: todas as imagens (capa e interiores) devem ter fotografia fotorrealista pertinente ao tema, títulos grandes de alto contraste, CTA específico e destacado, identidade da marca, URL e instrução de continuidade/encerramento. EYAGENCIA: verde-petróleo, menta e coral. Velo: azul-marinho, ciano e laranja. Usar o renderizador compartilhado renderPremiumSlide; não substituir por arte vetorial/SVG genérica. SVG como camada auxiliar de tipografia não é proibido, mas nunca como substituto da fotografia.
- Formato de feed 1080×1350; redimensionar sem recortar textos (contain). Usar formato apropriado para Stories e capa de blog, sem cortar conteúdo essencial. Nas capas dos blogs, exigir fotografia editorial pertinente, sem inventar dados, logos ou resultados.
- QA da imagem FINAL: escala 0–100, meta 65 (reduzida de 85 por solicitação do proprietário em 03/12/2026). Aprovar automaticamente a partir de 65 sem defeito grave. Abaixo de 65, tentar melhorar uma vez; preservar e publicar a melhor imagem utilizável se não houver defeito grave. Bloquear somente defeitos graves ou revisão inválida; observações estéticas, repetições inofensivas e texto incidental neutro não bloqueiam. Manter identidade, fotografia, CTA legível e ausência de alegações enganosas. Teste deve usar o exato renderizador do publicador; arte gerada separadamente não comprova execução.
- Preservar frequência, cronogramas, cotas, integrações e conteúdos já publicados. Retentar falhas transitórias dentro de limites de custo e duração; recuperar apenas jobs que comprovadamente não começaram envio externo. Persistir progresso e evitar duplicação. Se houver dúvida sobre envio Meta, reconciliar IDs antes de retentar. Falha em um conteúdo não deve desativar outros agentes ou marcas.
- Não reintroduzir renderizadores legados, nem selecionar pacotes antigos não validados. Antes de merge/deploy, validar build, amostras de ambas as marcas, fluxo de carrossel completo, execução de blog e recuperação segura. Após deploy, verificar logs e IDs reais da publicação, sem supor sucesso. 
- Não alterar orçamento, modelo para outro não aprovado, cronograma ou escopo sem autorização. A qualidade é regra permanente de código, não uma instrução temporária do chat.

- Blogs EYAGENCIA e Velo: meta editorial e visual de 65/100 por decisão do proprietário em 03/12/2026. Estética, SEO, estilo, formato e redundância leve são observações; não bloquear por esses itens. Preservar conteúdo substantivo, verificações factuais, fontes, risco grave, duplicidade e custos. Manter foto horizontal GPT Image 2; se uma tentativa estética opcional falhar, preservar foto utilizável.
