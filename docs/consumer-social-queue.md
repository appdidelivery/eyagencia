# Fila social de marcas consumidoras
Cron independente: 07h Porção de Fé; 08h e 19h Curtindo Brasil, America/Sao_Paulo.
Não altera as rotinas atuais de EYAGENCIA e Velo Delivery. Sem geração automática de imagens, ofertas ou legendas.

## Configuração (somente produção)
Para cada sufixo PORCAO_DE_FE e CURTINDO_BRASIL:
- SOCIAL_META_PAGE_ID_<SUFIXO>
- SOCIAL_META_PAGE_TOKEN_<SUFIXO> (opcional; na ausência, usa SOCIAL_META_PAGE_TOKEN_EYAGENCIA exclusivamente no servidor, com verificação de identidade e vínculo de cada destino; nunca publicar em logs)
- SOCIAL_META_INSTAGRAM_ID_<SUFIXO>
- SOCIAL_META_INSTAGRAM_USERNAME_<SUFIXO>
- SOCIAL_QUEUE_ENABLED_<SUFIXO> = true somente após validação de identidade, fila e permissões.

Cada item aprovado no dataset Sanity deve ser criado por um operador autorizado:
```json
{
  "_id": "consumer-queue-porcao-de-fe-2026-12-01-07",
  "_type": "consumerSocialQueue",
  "approved": true,
  "caption": "Legenda editorial aprovada",
  "imageUrl": "URL real do CDN público Sanity"
}
```
Para Curtindo Brasil usar consumer-queue-curtindo-brasil-AAAA-MM-DD-08 ou -19. Não reutilizar ofertas vencidas; validar valores, disponibilidade e links antes de aprovar.
Os itens de exemplo não são cadastrados automaticamente. As artes originais de Porção de Fé devem ser carregadas no Sanity antes de criar os respectivos documentos. A conversão JPEG preserva proporções, sem corte.
O agente verifica a relação Página/Instagram e o nome de usuário antes de publicar, registra o resultado por canal, e bloqueia repetição automática de slots reservados. Em erro parcial ou ambíguo, conferir diretamente nas redes antes de qualquer ação manual.
## Validação
Antes do merge: build/typecheck, conferir o diff, confirmar que crons antigos não foram alterados.
Após deploy e antes de habilitar: configurar IDs e credenciais por marca, testar GET autenticado Meta e confirmar disponibilidade da mídia e aprovação dos itens. Não habilitar ambos sem validar individualmente.
