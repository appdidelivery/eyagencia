import { CrmError, readSnapshot, writeSnapshot } from "./crm-blob.ts";
import { whatsappNumber } from "./prospect-whatsapp.ts";
import type { Row } from "./crm-model.ts";
import type { WhatsAppEvent } from "./whatsapp-webhook-parser.ts";

// Entidade nova do CRM: conversa de WhatsApp por wa_id, em snapshot JSON
// separado (ey-crm/whatsapp-conversations-v1.json) no mesmo Blob privado,
// sem tocar no snapshot existente de registros (ey-crm/records-v1.json).
// Escrita concorrente frequente pede banco transacional antes de escalar;
// aqui há retry com ETag para não perder webhook em conflito.
export const WHATSAPP_CONVERSATIONS_PATH = "ey-crm/whatsapp-conversations-v1.json";
export const WHATSAPP_SDR_QUEUE_PATH = "ey-crm/whatsapp-sdr-queue-v1.json";
export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_MESSAGES_PER_CONVERSATION = 500;
const MAX_SYSTEM_EVENTS = 100;

export type ConsentRecord = { at: string; source: string; evidence: string; recordedBy: string };
export type WhatsAppMessage = {
  wamid: string;
  direction: "inbound" | "outbound" | "echo";
  type: string;
  text?: string;
  mediaId?: string;
  status: "received" | "sent" | "delivered" | "read" | "failed";
  timestamp: string;
  statusAt?: string;
  errors?: string[];
};
export type WhatsAppConversation = {
  id: string; // wa_id (somente dígitos, com DDI)
  waId: string;
  prospectId?: string;
  contactName?: string;
  optIn?: ConsentRecord;
  optOut?: ConsentRecord;
  humanHandoff: { active: boolean; at?: string; by?: string; reason?: string };
  lastInboundAt?: string;
  lastOutboundAt?: string;
  messages: WhatsAppMessage[];
  systemEvents: { field: string; summary: string; at: string }[];
  createdAt: string;
  updatedAt: string;
};
export type ProspectSignal = { waId: string; signal: "respondeu" | "não contatar" | "abordado" };

export function emptyConversation(waId: string, now = new Date()): WhatsAppConversation {
  const at = now.toISOString();
  return { id: waId, waId, humanHandoff: { active: false }, messages: [], systemEvents: [], createdAt: at, updatedAt: at };
}

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
}
const OPT_OUT_PHRASES = new Set(["parar", "sair", "cancelar", "remover", "descadastrar", "stop", "unsubscribe", "nao quero", "nao me mande mais", "pare"]);
export function isOptOutText(value?: string) {
  return Boolean(value && OPT_OUT_PHRASES.has(normalize(value)));
}
export function isHumanHandoffText(value?: string) {
  if (!value) return false;
  const n = normalize(value);
  return ["atendente", "humano", "falar com pessoa", "falar com alguem"].some((p) => n.includes(p));
}

export function hasValidOptIn(conversation: WhatsAppConversation) {
  if (!conversation.optIn?.at || !conversation.optIn.source || conversation.optIn.evidence.trim().length < 15) return false;
  if (conversation.optOut && conversation.optOut.at >= conversation.optIn.at) return false;
  return true;
}
export function isOptedOut(conversation: WhatsAppConversation) {
  return Boolean(conversation.optOut && (!conversation.optIn || conversation.optOut.at >= conversation.optIn.at));
}

// Opt-in só vale com data, fonte e prova — mesmo rigor do consentimento de e-mail do CRM.
export function recordOptIn(conversation: WhatsAppConversation, record: ConsentRecord): WhatsAppConversation {
  if (!record.at || Number.isNaN(Date.parse(record.at))) throw new CrmError("Data do opt-in inválida.", 400);
  if (!record.source.trim()) throw new CrmError("Informe a fonte do opt-in de WhatsApp.", 400);
  if (record.evidence.trim().length < 15) throw new CrmError("Registre a evidência do opt-in de WhatsApp.", 400);
  if (!record.recordedBy.trim() || record.recordedBy.startsWith("agent:")) throw new CrmError("Opt-in precisa ser registrado por operador humano.", 400);
  return { ...conversation, optIn: record, updatedAt: new Date().toISOString() };
}
export function recordOptOut(conversation: WhatsAppConversation, record: ConsentRecord): WhatsAppConversation {
  return { ...conversation, optOut: record, humanHandoff: { active: true, at: record.at, reason: "opt-out" }, updatedAt: new Date().toISOString() };
}
export function setHumanHandoff(conversation: WhatsAppConversation, active: boolean, by: string, reason = ""): WhatsAppConversation {
  return { ...conversation, humanHandoff: { active, at: new Date().toISOString(), by, reason }, updatedAt: new Date().toISOString() };
}

// Janela de atendimento de 24h a partir da última mensagem do cliente.
export function serviceWindowOpen(conversation: WhatsAppConversation, now = new Date()) {
  if (!conversation.lastInboundAt) return false;
  const last = Date.parse(conversation.lastInboundAt);
  return Number.isFinite(last) && now.getTime() - last < SERVICE_WINDOW_MS;
}
export function serviceWindowExpiresAt(conversation: WhatsAppConversation): string | null {
  if (!conversation.lastInboundAt) return null;
  const last = Date.parse(conversation.lastInboundAt);
  return Number.isFinite(last) ? new Date(last + SERVICE_WINDOW_MS).toISOString() : null;
}

function upsertMessage(conversation: WhatsAppConversation, message: WhatsAppMessage): boolean {
  const existing = conversation.messages.find((m) => m.wamid === message.wamid);
  if (existing) return false; // dedupe por wamid: reentrega da Meta não duplica
  conversation.messages.push(message);
  if (conversation.messages.length > MAX_MESSAGES_PER_CONVERSATION) {
    conversation.messages = conversation.messages.slice(-MAX_MESSAGES_PER_CONVERSATION);
  }
  return true;
}

export function applyWhatsAppEvents(
  conversations: WhatsAppConversation[],
  events: WhatsAppEvent[],
  now = new Date(),
): { conversations: WhatsAppConversation[]; applied: number; duplicates: number; signals: ProspectSignal[] } {
  const byWaId = new Map(conversations.map((c) => [c.waId, structuredClone(c)]));
  let applied = 0;
  let duplicates = 0;
  const signals: ProspectSignal[] = [];
  const get = (waId: string) => {
    let conversation = byWaId.get(waId);
    if (!conversation) { conversation = emptyConversation(waId, now); byWaId.set(waId, conversation); }
    return conversation;
  };
  for (const event of events) {
    if (event.kind === "quality" || event.kind === "coexistence-sync") {
      // Eventos de conta/template não têm wa_id: ficam no registro "_system".
      const system = get("_system");
      system.systemEvents = [...system.systemEvents, { field: event.field, summary: event.summary, at: event.timestamp }].slice(-MAX_SYSTEM_EVENTS);
      system.updatedAt = now.toISOString();
      applied++;
      continue;
    }
    const conversation = get(event.waId);
    if (event.kind === "message") {
      const added = upsertMessage(conversation, {
        wamid: event.wamid, direction: "inbound", type: event.type, text: event.text,
        mediaId: event.mediaId, status: "received", timestamp: event.timestamp,
      });
      if (!added) { duplicates++; continue; }
      if (event.contactName) conversation.contactName = event.contactName;
      if (!conversation.lastInboundAt || event.timestamp > conversation.lastInboundAt) conversation.lastInboundAt = event.timestamp;
      if (isOptOutText(event.text)) {
        conversation.optOut = { at: event.timestamp, source: "whatsapp", evidence: "Pedido de parada recebido no WhatsApp: " + (event.text || ""), recordedBy: "webhook" };
        conversation.humanHandoff = { active: true, at: event.timestamp, reason: "opt-out" };
        signals.push({ waId: event.waId, signal: "não contatar" });
      } else {
        signals.push({ waId: event.waId, signal: "respondeu" });
        if (isHumanHandoffText(event.text)) {
          conversation.humanHandoff = { active: true, at: event.timestamp, reason: "pedido do cliente" };
        }
      }
      applied++;
    } else if (event.kind === "echo") {
      const added = upsertMessage(conversation, {
        wamid: event.wamid, direction: "echo", type: event.type, text: event.text,
        mediaId: event.mediaId, status: "sent", timestamp: event.timestamp,
      });
      if (!added) { duplicates++; continue; }
      // Humano respondeu pelo app: agente silencia nesta conversa.
      conversation.humanHandoff = { active: true, at: event.timestamp, reason: "resposta humana no app" };
      if (!conversation.lastOutboundAt || event.timestamp > conversation.lastOutboundAt) conversation.lastOutboundAt = event.timestamp;
      applied++;
    } else if (event.kind === "status") {
      const existing = conversation.messages.find((m) => m.wamid === event.wamid);
      const status = (["sent", "delivered", "read", "failed"].includes(event.status) ? event.status : "sent") as WhatsAppMessage["status"];
      if (existing) {
        if (existing.status === status && existing.statusAt === event.timestamp) { duplicates++; continue; }
        existing.status = status;
        existing.statusAt = event.timestamp;
        if (event.errors) existing.errors = event.errors;
      } else {
        conversation.messages.push({ wamid: event.wamid, direction: "outbound", type: "unknown", status, timestamp: event.timestamp, statusAt: event.timestamp, errors: event.errors });
      }
      if (status === "sent" || status === "delivered") signals.push({ waId: event.waId, signal: "abordado" });
      applied++;
    }
    conversation.updatedAt = now.toISOString();
  }
  return { conversations: [...byWaId.values()], applied, duplicates, signals };
}

// Sincroniza o status do prospect no snapshot atual do CRM (sem quebrar o formato).
export function applyProspectSignals(rows: Row[], signals: ProspectSignal[], conversations: WhatsAppConversation[] = []): { rows: Row[]; changed: number } {
  let changed = 0;
  const next = rows.map((row) => ({ ...row }));
  for (const signal of signals) {
    const linkedId = conversations.find((c) => c.waId === signal.waId)?.prospectId;
    const row = next.find((r) => r.kind === "prospect" && r.company === "EYAGENCIA"
      && (linkedId ? r.id === linkedId : whatsappNumber(r.phone || "") === signal.waId));
    if (!row) continue;
    const from: Record<ProspectSignal["signal"], string[]> = {
      "respondeu": ["em revisão", "aprovado", "abordado"],
      "abordado": ["em revisão", "aprovado"],
      "não contatar": ["em revisão", "aprovado", "abordado", "respondeu", "reunião", "proposta", "descartado"],
    };
    if (row.status !== signal.signal && from[signal.signal].includes(row.status)) {
      row.status = signal.signal;
      if (signal.signal !== "abordado") row.followUpDate = "";
      row.updatedAt = new Date().toISOString();
      row.updatedBy = "agent:whatsapp";
      changed++;
    }
  }
  return { rows: next, changed };
}

// ---- Persistência no Blob privado (mesmo padrão do CRM) ----
export function whatsappBlobConfig(env: Record<string, string | undefined> = process.env) {
  const token = env.BLOB_READ_WRITE_TOKEN;
  const storeId = token?.split("_")[3];
  if (!token || !storeId || !/^[A-Za-z0-9]+$/.test(storeId)) throw new CrmError("Armazenamento privado não configurado.", 503);
  return { token, storeId };
}

export async function updateSnapshotWithRetry<T>(
  path: string,
  config: { token: string; storeId: string },
  update: (rows: T[]) => { rows: T[]; changed: boolean },
  fetcher: typeof fetch = fetch,
): Promise<T[]> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await readSnapshot<T>(path, config, fetcher);
    const result = update(current?.rows || []);
    if (!result.changed && current) return current.rows;
    try {
      await writeSnapshot(result.rows, config, path, current?.version, fetcher);
      return result.rows;
    } catch (err) {
      if (err instanceof CrmError && err.status === 409 && attempt < 2) continue;
      throw err;
    }
  }
  throw new CrmError("Outra gravação alterou a base. Tente novamente.", 409);
}
