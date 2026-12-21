import type { WhatsAppConfig } from "./whatsapp-business-config.ts";
import {
  hasValidOptIn, isOptedOut, serviceWindowOpen,
  type WhatsAppConversation, type WhatsAppMessage,
} from "./whatsapp-conversation-store.ts";

// Cliente de envio da Cloud API com trava dura: flag desligada, sem opt-in
// registrado, com opt-out ou com humano no comando, nada sai. Texto livre
// só dentro da janela de 24h; fora dela, só template aprovado.
// Fetch injetável para teste sem chamada real.
export class WhatsAppSendError extends Error {
  readonly code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}

export type SendOptions = { sender?: "agent" | "human"; now?: Date };

export function assertCanSend(
  config: WhatsAppConfig,
  conversation: WhatsAppConversation,
  kind: "text" | "template",
  options: SendOptions = {},
) {
  const now = options.now || new Date();
  if (!config.enabled) throw new WhatsAppSendError("api_disabled", "WhatsApp API desligada (WHATSAPP_API_ENABLED).");
  if (isOptedOut(conversation)) throw new WhatsAppSendError("opted_out", "Contato pediu para não receber mensagens.");
  if (!hasValidOptIn(conversation)) throw new WhatsAppSendError("opt_in_required", "Sem opt-in de WhatsApp registrado com data, fonte e prova.");
  if (conversation.humanHandoff.active && options.sender !== "human") {
    throw new WhatsAppSendError("human_handoff", "Conversa assumida por humano; agente silenciado.");
  }
  if (kind === "text" && !serviceWindowOpen(conversation, now)) {
    throw new WhatsAppSendError("window_closed", "Fora da janela de 24h: só template aprovado.");
  }
}

export function createWhatsAppSendClient(config: WhatsAppConfig, fetcher: typeof fetch = fetch) {
  async function send(conversation: WhatsAppConversation, payload: Record<string, unknown>, kind: "text" | "template", options: SendOptions) {
    assertCanSend(config, conversation, kind, options);
    if (!config.accessToken || !config.phoneNumberId) {
      throw new WhatsAppSendError("not_configured", "Credenciais do provedor ainda não configuradas.");
    }
    const url = `${config.graphBaseUrl}/${config.graphVersion}/${config.phoneNumberId}/messages`;
    const response = await fetcher(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + config.accessToken, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: conversation.waId, ...payload }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const data: any = await response.json().catch(() => null);
    const wamid = data?.messages?.[0]?.id;
    if (!response.ok || typeof wamid !== "string") {
      const detail = data?.error?.message || ("HTTP " + response.status);
      throw new WhatsAppSendError("provider_error", "Provedor recusou o envio: " + String(detail).slice(0, 300));
    }
    const now = options.now || new Date();
    const message: WhatsAppMessage = {
      wamid, direction: "outbound", type: kind, status: "sent",
      text: kind === "text" ? String((payload.text as any)?.body || "") : undefined,
      timestamp: now.toISOString(),
    };
    return { wamid, message };
  }

  return {
    // Texto livre: só dentro da janela de atendimento de 24h.
    sendText(conversation: WhatsAppConversation, body: string, options: SendOptions = {}) {
      const text = body.trim();
      if (!text || text.length > 4096) throw new WhatsAppSendError("invalid_text", "Texto vazio ou longo demais.");
      return send(conversation, { type: "text", text: { body: text } }, "text", options);
    },
    // Template aprovado: caminho de abertura fora da janela.
    sendTemplate(
      conversation: WhatsAppConversation,
      template: { name: string; languageCode?: string; bodyParameters?: string[] },
      options: SendOptions = {},
    ) {
      if (!/^[a-z0-9_]+$/.test(template.name)) throw new WhatsAppSendError("invalid_template", "Nome de template inválido.");
      const components = template.bodyParameters?.length
        ? [{ type: "body", parameters: template.bodyParameters.map((text) => ({ type: "text", text })) }]
        : undefined;
      return send(conversation, {
        type: "template",
        template: { name: template.name, language: { code: template.languageCode || "pt_BR" }, ...(components ? { components } : {}) },
      }, "template", options);
    },
  };
}
