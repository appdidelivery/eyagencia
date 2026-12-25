// Parser dos webhooks da WhatsApp Business Platform (Cloud API / coexistência).
// Transforma o payload bruto da Meta em eventos tipados; não persiste nada aqui.
export type WhatsAppEvent =
  | { kind: "message"; waId: string; contactName?: string; wamid: string; type: string; text?: string; mediaId?: string; timestamp: string }
  | { kind: "echo"; waId: string; wamid: string; type: string; text?: string; mediaId?: string; timestamp: string }
  | { kind: "status"; waId: string; wamid: string; status: string; timestamp: string; errors?: string[] }
  | { kind: "quality"; field: string; summary: string; timestamp: string }
  | { kind: "coexistence-sync"; field: string; summary: string; timestamp: string };

function text(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}
function isoFromUnix(value: unknown): string {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : new Date().toISOString();
}
function messageText(message: any): string | undefined {
  return text(message?.text?.body)
    || text(message?.button?.text)
    || text(message?.interactive?.button_reply?.title)
    || text(message?.interactive?.list_reply?.title)
    || text(message?.image?.caption)
    || text(message?.video?.caption)
    || text(message?.document?.caption);
}
function mediaId(message: any): string | undefined {
  const type = text(message?.type);
  return type ? text(message?.[type]?.id) : undefined;
}

const QUALITY_FIELDS = new Set([
  "message_template_status_update",
  "message_template_quality_update",
  "template_category_update",
  "phone_number_quality_update",
  "account_update",
  "user_preferences",
]);
const SYNC_FIELDS = new Set(["history", "smb_app_state_sync"]);

export function parseWhatsAppWebhook(payload: any): WhatsAppEvent[] {
  const events: WhatsAppEvent[] = [];
  if (!payload || payload.object !== "whatsapp_business_account" || !Array.isArray(payload.entry)) return events;
  for (const entry of payload.entry) {
    for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
      const field = text(change?.field) || "";
      const value = change?.value || {};
      if (field === "messages") {
        const names = new Map<string, string>();
        for (const contact of Array.isArray(value.contacts) ? value.contacts : []) {
          if (text(contact?.wa_id)) names.set(contact.wa_id, text(contact?.profile?.name) || "");
        }
        for (const message of Array.isArray(value.messages) ? value.messages : []) {
          const waId = text(message?.from);
          const wamid = text(message?.id);
          if (!waId || !wamid) continue;
          events.push({
            kind: "message", waId, wamid, type: text(message?.type) || "unknown",
            contactName: names.get(waId) || undefined,
            text: messageText(message), mediaId: mediaId(message),
            timestamp: isoFromUnix(message?.timestamp),
          });
        }
        for (const status of Array.isArray(value.statuses) ? value.statuses : []) {
          const waId = text(status?.recipient_id);
          const wamid = text(status?.id);
          const state = text(status?.status);
          if (!waId || !wamid || !state) continue;
          const errors = (Array.isArray(status?.errors) ? status.errors : [])
            .map((e: any) => [e?.code, e?.title].filter(Boolean).join(" "))
            .filter(Boolean);
          events.push({ kind: "status", waId, wamid, status: state, timestamp: isoFromUnix(status?.timestamp), errors: errors.length ? errors : undefined });
        }
      } else if (field === "smb_message_echoes") {
        // Eco de mensagem digitada no app WhatsApp Business (coexistência):
        // indica atendimento humano no celular; o agente deve silenciar.
        for (const echo of Array.isArray(value.message_echoes) ? value.message_echoes : []) {
          const waId = text(echo?.to);
          const wamid = text(echo?.id);
          if (!waId || !wamid) continue;
          events.push({
            kind: "echo", waId, wamid, type: text(echo?.type) || "unknown",
            text: messageText(echo), mediaId: mediaId(echo),
            timestamp: isoFromUnix(echo?.timestamp),
          });
        }
      } else if (QUALITY_FIELDS.has(field)) {
        const summary = [value.event, value.message_template_name, value.new_quality_score, value.current_limit, value.display_phone_number]
          .filter((v) => typeof v === "string" && v).join(" ");
        events.push({ kind: "quality", field, summary: summary || field, timestamp: new Date().toISOString() });
      } else if (SYNC_FIELDS.has(field)) {
        // Sincronização de histórico/estado do app: registrado só como resumo.
        // Importar o histórico completo é etapa separada, com consentimento.
        events.push({ kind: "coexistence-sync", field, summary: field, timestamp: new Date().toISOString() });
      }
    }
  }
  return events;
}
