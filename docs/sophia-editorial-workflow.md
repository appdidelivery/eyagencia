# Sophia — premissas editoriais e ordem de produção
Versão 2026-12-01. Aplica-se às quatro marcas; política para implementação progressiva, não cron ativo.

1. Selecionar marca, persona, etapa de jornada e pilar editorial; evitar tópicos repetidos.
2. Pesquisar demanda (YouTube/Search Console/Trends quando disponíveis), intenção, dúvidas e termos relacionados; não inventar volumes.
3. Validar fontes primárias, fatos, direitos e atualidade; registrar referências e data. Porção de Fé: passagem e contexto bíblico, distinguir citação de interpretação, não atribuir autoridade pastoral fictícia nem prometer cura/bênçãos por engajamento. Curtindo Brasil: verificar oferta, datas, taxas, disponibilidade e link. EYAGENCIA/Velo: fontes oficiais e cases reais.
4. Roteirizar gancho, desenvolvimento útil, conclusão e CTA proporcional à jornada; aprovar custo e duração antes de geração.
5. Gerar áudio, vídeo, artes, thumbnail legível, legenda sincronizada e transcrição, usando identidade da marca; divulgar IA quando aplicável. Não publicar material repetitivo ou enganoso.
6. Montar pacote SEO: título fiel até 100 caracteres (meta editorial 55–75), descrição até 5000 bytes, termo principal natural, 3–15 tags pertinentes, 1–5 hashtags, fontes, CTA, idioma; sem keyword stuffing. Miniatura 16:9 para vídeo longo, leitura em mobile; adaptar Shorts às capacidades da plataforma.
7. GEO/AEO: respostas claras às dúvidas, entidades identificadas, fontes verificáveis, transcrição e página canônica útil com dados estruturados adequados quando existir site. Não prometer citações por IA. E-E-A-T: autoria editorial transparente, experiência real quando comprovada, fontes e revisão; não inventar especialistas.
8. Rodar reviewEditorial e prepareYouTubeEditorial; bloquear pacote incompleto. A checagem dos booleanos depende de revisão factual e técnica real; não é certificação automática.
9. Distribuir mídia pela API correta após confirmar marca, canal, orçamento, ativos e autorização; registrar IDs, miniatura, legendas e processamento; não duplicar. Não re-enviar episódio 001 para otimizar.
10. Medir CTR de impressões, retenção, visualizações, inscritos, cliques e conversões, quando houver dados e escopos autorizados; usar resultados para próximas pautas.

## Porção de Fé: proposta inicial
Público 45+, mensagens de fé, família, oração, gratidão, estudo bíblico e humor respeitoso. Feed social: rotina diária conforme calendário aprovado. YouTube: 1 Short diário (30–60 s, vertical) e 2 episódios/semana (5–8 min, 16:9); testar com orçamento aprovado, não ativar cron automaticamente. Segunda oração semanal; terça estudo bíblico; quarta oração pelos filhos; quinta quiz ou história; sexta humor respeitoso/reflexão; sábado história bíblica; domingo oração em família. Reaproveitar o áudio em RSS quando configurado. CTA: seguir, compartilhar, comunidade gratuita e, de forma gradual, devocionais e VIP.

## Outras marcas
Curtindo Brasil: dicas, destinos, economia, roteiros, humor e ofertas verificadas; proposta 3 Shorts e 1 episódio/semana. EYAGENCIA: IA, SEO/GEO, e-commerce, conversão; proposta 2 Shorts e 1 episódio/semana. Velo: gestão, vendas, fidelização, tecnologia; proposta 2 Shorts e 1 episódio/semana. Frequências são hipóteses para revisão, não agendamentos.

## Estado técnico
O piloto YouTube #001 foi enviado com título, descrição curta e status de IA; não havia tags, miniatura personalizada, legenda SRT ou playlist. O pacote editorial e testes existem nesta branch; o orquestrador recorrente ainda precisa integrá-los e verificar os ativos. Para editar metadados de vídeo existente, videos.update requer youtube ou youtube.force-ssl (ou youtubepartner); youtube.upload permite thumbnails.set, condicionado à elegibilidade do canal. Não ampliar escopos, fazer upload adicional ou alterar episódio sem autorização efetiva. Verificar playlist, captions e analytics separadamente. Referências: https://developers.google.com/youtube/data/reference/rest/v3/videos/update ; https://developers.google.com/youtube/data/reference/rest/v3/thumbnails/set ; https://developers.google.com/search/docs/fundamentals/ai-optimization-guide .
