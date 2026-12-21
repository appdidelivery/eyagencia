# WhatsApp Business API — EY Agência (preparado, desligado)

Implementação técnica para coexistência via provedor credenciado da Meta,
mantendo o número oficial da EY (48) 3220-0260 no app WhatsApp Business e
ligando a API ao SDR + CRM próprios na Vercel. **Nasce desligada**: sem
`WHATSAPP_API_ENABLED=true` e sem credenciais do provedor, nada recebe,
nada envia e o webhook responde 404.

## Peças

- `app/api/webhooks/whatsapp/route.ts` — webhook público
  `https://www.eyagencia.com.br/api/webhooks/whatsapp` (usar `www`; o apex
  redireciona e a Meta não segue redirect). GET faz o handshake com verify
  token; POST valida `X-Hub-Signature-256` (HMAC SHA-256 com app secret
  sobre o corpo bruto) antes de processar.
- `app/lib/whatsapp-business-config.ts` — configuração por variáveis de
  ambiente, flag, handshake e assinatura.
- `app/lib/whatsapp-webhook-parser.ts` — mensagens recebidas, ecos do app
  (`smb_message_echoes`), status delivered/read/failed, qualidade de
  número/template e sincronização de coexistência.
- `app/lib/whatsapp-conversation-store.ts` — entidade conversa/mensagem em
  snapshot separado `ey-crm/whatsapp-conversations-v1.json` no Blob privado
  (não altera `ey-crm/records-v1.json`), dedupe por `wamid`, janela de 24h,
  opt-in/opt-out com data/fonte/prova, handoff humano (eco do app ou pedido
  do cliente silencia o agente) e sincronização do status do prospect
  (`abordado`/`respondeu`/`não contatar`).
- `app/lib/whatsapp-send-client.ts` — envio com trava dura: flag desligada,
  sem opt-in registrado, com opt-out ou com humano no comando, recusa.
  Texto livre só dentro da janela de 24h; fora, só template aprovado.
- `app/lib/whatsapp-sdr-queue.ts` — SDR só enfileira lead autorizado, com
  teto diário e horário comercial (seg–sex, America/Sao_Paulo) configuráveis.
  Fila em `ey-crm/whatsapp-sdr-queue-v1.json`. Enfileirar não envia.
- `tests/whatsapp-business.test.mjs` — assinatura, verify token, dedupe,
  janela, travas de opt-in/opt-out, parser de status/eco, fila do SDR.

## Variáveis de ambiente (só nomes; valores só na Vercel)

Obrigatórias para ligar: `WHATSAPP_API_ENABLED`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`,
`WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
`WHATSAPP_BUSINESS_ACCOUNT_ID`. Opcionais: `WHATSAPP_GRAPH_BASE_URL` (base do
provedor, se diferente da Graph API), `WHATSAPP_GRAPH_API_VERSION`,
`WHATSAPP_SDR_DAILY_LIMIT`, `WHATSAPP_SDR_BUSINESS_HOUR_START`,
`WHATSAPP_SDR_BUSINESS_HOUR_END`. Reusa `BLOB_READ_WRITE_TOKEN` existente.

## Para ligar (depois de contratar o provedor)

1. Cadastrar as variáveis acima na Vercel (valores nunca no chat/repo).
2. No provedor/Meta, apontar o webhook para a URL acima, assinar os campos
   `messages`, `smb_message_echoes`, `message_template_status_update`,
   `message_template_quality_update`, `phone_number_quality_update`,
   `account_update` e inscrever o app na WABA.
3. Só então virar `WHATSAPP_API_ENABLED=true` e testar com número interno:
   recebimento, eco do app, status, janela de 24h, opt-out e handoff.
4. Templates de marketing/utilidade aprovados antes de qualquer disparo;
   primeiro contato só para lead com opt-in registrado.

## Riscos conhecidos

- Snapshot JSON em Blob tem escrita condicional com retry, mas webhook é
  escrita concorrente: migrar conversas para banco transacional antes de
  escalar volume (o README do CRM já recomenda isso).
- Mídia recebida guarda só o `mediaId`; baixar e persistir na hora ao ligar,
  porque IDs de mídia expiram em cerca de 7 dias.
- Histórico da coexistência (até 180 dias) não é importado por esta versão;
  eventos de sincronização são registrados como resumo.
- Qualidade do número é o ativo em risco: sem opt-in comprovado, não dispara.
