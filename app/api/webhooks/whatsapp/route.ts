import { NextResponse } from "next/server";
import { whatsappConfig, verifyWebhookHandshake, verifyWebhookSignature } from "@/app/lib/whatsapp-business-config";
import { parseWhatsAppWebhook } from "@/app/lib/whatsapp-webhook-parser";
import {
  applyProspectSignals, applyWhatsAppEvents, updateSnapshotWithRetry, whatsappBlobConfig,
  WHATSAPP_CONVERSATIONS_PATH, type ProspectSignal, type WhatsAppConversation,
} from "@/app/lib/whatsapp-conversation-store";
import type { Row } from "@/app/lib/crm-model";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Webhook público da WhatsApp Business Platform:
// https://www.eyagencia.com.br/api/webhooks/whatsapp
// Nasce desligado (WHATSAPP_API_ENABLED != "true" responde 404).
// GET: handshake de verificação. POST: assinatura HMAC sobre o corpo bruto,
// persistência com dedupe por wamid e sincronização do status do prospect.

export async function GET(request: Request) {
  const config = whatsappConfig();
  const url = new URL(request.url);
  const challenge = verifyWebhookHandshake({
    mode: url.searchParams.get("hub.mode"),
    token: url.searchParams.get("hub.verify_token"),
    challenge: url.searchParams.get("hub.challenge"),
  }, config);
  if (!challenge) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
}

export async function POST(request: Request) {
  const config = whatsappConfig();
  if (!config.enabled) return NextResponse.json({ error: "disabled" }, { status: 404 });
  if (!config.appSecret) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const rawBody = await request.text();
  if (!verifyWebhookSignature(rawBody, request.headers.get("x-hub-signature-256"), config)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }
  let payload: unknown;
  try { payload = JSON.parse(rawBody); } catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }); }
  const events = parseWhatsAppWebhook(payload);
  if (!events.length) return NextResponse.json({ received: true, applied: 0, duplicates: 0 });

  const blob = whatsappBlobConfig();
  let applied = 0;
  let duplicates = 0;
  let signals: ProspectSignal[] = [];
  let conversations: WhatsAppConversation[] = [];
  conversations = await updateSnapshotWithRetry<WhatsAppConversation>(WHATSAPP_CONVERSATIONS_PATH, blob, (rows) => {
    const result = applyWhatsAppEvents(rows, events);
    applied = result.applied;
    duplicates = result.duplicates;
    signals = result.signals;
    return { rows: result.conversations, changed: result.applied > 0 };
  });
  if (signals.length) {
    // Snapshot atual do CRM: só muda status do prospect, formato preservado.
    await updateSnapshotWithRetry<Row>("ey-crm/records-v1.json", blob, (rows) => {
      const result = applyProspectSignals(rows, signals, conversations);
      return { rows: result.rows, changed: result.changed > 0 };
    }).catch(() => undefined); // conversa já persistida; status reconcilia no próximo evento
  }
  return NextResponse.json({ received: true, applied, duplicates });
}
