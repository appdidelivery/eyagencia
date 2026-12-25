import { randomUUID } from "node:crypto";
import { todayBR } from "./crm-model.ts";
import type { WhatsAppConfig } from "./whatsapp-business-config.ts";
import { hasValidOptIn, isOptedOut, type WhatsAppConversation } from "./whatsapp-conversation-store.ts";

// Ligação SDR ↔ CRM: só enfileira lead com opt-in registrado, sem opt-out,
// dentro do teto diário e do horário comercial (America/Sao_Paulo).
// Enfileirar não envia: o disparo continua atrás da flag e das travas do cliente.
export type WhatsAppSdrQueueEntry = {
  id: string;
  prospectId: string;
  waId: string;
  templateName: string;
  languageCode: string;
  status: "queued" | "sent" | "failed" | "cancelled";
  queuedAt: string;
  queuedDateBR: string;
  sentAt?: string;
  wamid?: string;
  failure?: string;
};

export function withinBusinessHours(config: WhatsAppConfig, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23", weekday: "short",
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value);
  const weekday = parts.find((p) => p.type === "weekday")?.value || "";
  if (weekday === "Sat" || weekday === "Sun") return false;
  return hour >= config.sdrBusinessHourStart && hour < config.sdrBusinessHourEnd;
}

export function enqueueAuthorizedLead(
  input: { prospectId: string; waId: string; templateName: string; languageCode?: string },
  context: { config: WhatsAppConfig; conversation?: WhatsAppConversation; queue: WhatsAppSdrQueueEntry[]; now?: Date },
): { ok: true; entry: WhatsAppSdrQueueEntry } | { ok: false; reason: string } {
  const now = context.now || new Date();
  if (!context.config.enabled) return { ok: false, reason: "api_disabled" };
  if (!input.prospectId || !/^\d{12,13}$/.test(input.waId)) return { ok: false, reason: "invalid_lead" };
  if (!/^[a-z0-9_]+$/.test(input.templateName)) return { ok: false, reason: "invalid_template" };
  const conversation = context.conversation;
  if (!conversation || conversation.waId !== input.waId) return { ok: false, reason: "conversation_not_found" };
  if (isOptedOut(conversation)) return { ok: false, reason: "opted_out" };
  if (!hasValidOptIn(conversation)) return { ok: false, reason: "opt_in_required" };
  if (conversation.humanHandoff.active) return { ok: false, reason: "human_handoff" };
  if (!withinBusinessHours(context.config, now)) return { ok: false, reason: "outside_business_hours" };
  if (context.queue.some((e) => e.waId === input.waId && e.status === "queued")) return { ok: false, reason: "already_queued" };
  const today = todayBR(now);
  const usedToday = context.queue.filter((e) => e.queuedDateBR === today && ["queued", "sent"].includes(e.status)).length;
  if (usedToday >= context.config.sdrDailyLimit) return { ok: false, reason: "daily_limit_reached" };
  return {
    ok: true,
    entry: {
      id: randomUUID(), prospectId: input.prospectId, waId: input.waId,
      templateName: input.templateName, languageCode: input.languageCode || "pt_BR",
      status: "queued", queuedAt: now.toISOString(), queuedDateBR: today,
    },
  };
}
