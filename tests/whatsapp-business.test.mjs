import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { whatsappConfig, verifyWebhookHandshake, verifyWebhookSignature } from "../app/lib/whatsapp-business-config.ts";
import { parseWhatsAppWebhook } from "../app/lib/whatsapp-webhook-parser.ts";
import {
  applyProspectSignals, applyWhatsAppEvents, emptyConversation, hasValidOptIn,
  recordOptIn, serviceWindowOpen, setHumanHandoff,
} from "../app/lib/whatsapp-conversation-store.ts";
import { createWhatsAppSendClient } from "../app/lib/whatsapp-send-client.ts";
import { enqueueAuthorizedLead } from "../app/lib/whatsapp-sdr-queue.ts";

const WA = "5548999998888";
const enabled = whatsappConfig({
  WHATSAPP_API_ENABLED: "true",
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: "verify-de-teste",
  WHATSAPP_APP_SECRET: "app-secret-de-teste",
  WHATSAPP_ACCESS_TOKEN: "token-de-teste",
  WHATSAPP_PHONE_NUMBER_ID: "1234567890",
});
const optIn = { at: "2026-12-20T12:00:00.000Z", source: "formulario-site", evidence: "Checkbox de opt-in aceito no formulário do site", recordedBy: "operador-ey" };
const withOptIn = () => recordOptIn(emptyConversation(WA), optIn);
const inbound = (wamid, text, ts = "2026-12-21T12:00:00.000Z") => ({ kind: "message", waId: WA, wamid, type: "text", text, timestamp: ts });

test("flag desligada por padrão e handshake exige verify token", () => {
  assert.equal(whatsappConfig({}).enabled, false);
  assert.equal(verifyWebhookHandshake({ mode: "subscribe", token: "verify-de-teste", challenge: "abc" }, whatsappConfig({})), null);
  assert.equal(verifyWebhookHandshake({ mode: "subscribe", token: "errado", challenge: "abc" }, enabled), null);
  assert.equal(verifyWebhookHandshake({ mode: "subscribe", token: "verify-de-teste", challenge: "abc" }, enabled), "abc");
});

test("assinatura HMAC válida aceita, inválida e adulterada recusam", () => {
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
  const good = "sha256=" + createHmac("sha256", "app-secret-de-teste").update(body).digest("hex");
  assert.equal(verifyWebhookSignature(body, good, enabled), true);
  assert.equal(verifyWebhookSignature(body + " ", good, enabled), false);
  assert.equal(verifyWebhookSignature(body, "sha256=" + "0".repeat(64), enabled), false);
  assert.equal(verifyWebhookSignature(body, null, enabled), false);
});

test("parser: mensagem, status, eco do app e qualidade", () => {
  const events = parseWhatsAppWebhook({
    object: "whatsapp_business_account",
    entry: [{ changes: [
      { field: "messages", value: {
        contacts: [{ wa_id: WA, profile: { name: "Loja Teste" } }],
        messages: [{ from: WA, id: "wamid.1", type: "text", text: { body: "Olá" }, timestamp: "1797854400" }],
        statuses: [{ recipient_id: WA, id: "wamid.0", status: "delivered", timestamp: "1797854400" }],
      } },
      { field: "smb_message_echoes", value: { message_echoes: [{ to: WA, id: "wamid.2", type: "text", text: { body: "Oi, sou do app" }, timestamp: "1797854460" }] } },
      { field: "phone_number_quality_update", value: { event: "FLAGGED", display_phone_number: "554832200260" } },
    ] }],
  });
  assert.deepEqual(events.map((e) => e.kind), ["message", "status", "echo", "quality"]);
  assert.equal(events[0].contactName, "Loja Teste");
  assert.equal(events[1].status, "delivered");
  assert.equal(events[2].text, "Oi, sou do app");
});

test("dedupe por wamid e status atualiza mensagem existente", () => {
  const first = applyWhatsAppEvents([], [inbound("wamid.1", "Olá")]);
  const again = applyWhatsAppEvents(first.conversations, [inbound("wamid.1", "Olá")]);
  assert.equal(again.applied, 0);
  assert.equal(again.duplicates, 1);
  assert.equal(again.conversations[0].messages.length, 1);
  const status = applyWhatsAppEvents(again.conversations, [
    { kind: "status", waId: WA, wamid: "wamid.9", status: "read", timestamp: "2026-12-21T12:05:00.000Z" },
  ]);
  assert.equal(status.conversations[0].messages.find((m) => m.wamid === "wamid.9").status, "read");
});

test("eco do app silencia o agente (handoff humano)", () => {
  const result = applyWhatsAppEvents([withOptIn()], [
    { kind: "echo", waId: WA, wamid: "wamid.e", type: "text", text: "Respondi pelo celular", timestamp: "2026-12-21T12:00:00.000Z" },
  ]);
  assert.equal(result.conversations[0].humanHandoff.active, true);
});

test("janela de 24h abre na mensagem do cliente e fecha depois", () => {
  const { conversations } = applyWhatsAppEvents([], [inbound("wamid.1", "Oi", "2026-12-21T12:00:00.000Z")]);
  assert.equal(serviceWindowOpen(conversations[0], new Date("2026-12-22T11:59:00.000Z")), true);
  assert.equal(serviceWindowOpen(conversations[0], new Date("2026-12-22T12:00:01.000Z")), false);
  assert.equal(serviceWindowOpen(emptyConversation(WA)), false);
});

test("opt-out por palavra-chave bloqueia e sinaliza não contatar", () => {
  const result = applyWhatsAppEvents([withOptIn()], [inbound("wamid.2", "PARAR")]);
  assert.equal(hasValidOptIn(result.conversations[0]), false);
  assert.deepEqual(result.signals, [{ waId: WA, signal: "não contatar" }]);
  const rows = [{ id: "p1", kind: "prospect", company: "EYAGENCIA", status: "abordado", phone: "(48) 99999-8888" }];
  const synced = applyProspectSignals(rows, result.signals, result.conversations);
  assert.equal(synced.rows[0].status, "não contatar");
});

test("trava de envio: flag, opt-in, opt-out, handoff e janela", async () => {
  const calls = [];
  const mockFetch = async (url, opts) => {
    calls.push({ url, opts });
    return new Response(JSON.stringify({ messages: [{ id: "wamid.out" }] }), { status: 200 });
  };
  const client = createWhatsAppSendClient(enabled, mockFetch);
  const disabled = createWhatsAppSendClient(whatsappConfig({}), mockFetch);
  await assert.rejects(disabled.sendTemplate(withOptIn(), { name: "abertura_ey" }), (e) => e.code === "api_disabled");
  await assert.rejects(client.sendTemplate(emptyConversation(WA), { name: "abertura_ey" }), (e) => e.code === "opt_in_required");
  const optedOut = applyWhatsAppEvents([withOptIn()], [inbound("wamid.3", "sair")]).conversations[0];
  await assert.rejects(client.sendTemplate(optedOut, { name: "abertura_ey" }), (e) => e.code === "opted_out");
  const handoff = setHumanHandoff(withOptIn(), true, "operador-ey");
  await assert.rejects(client.sendTemplate(handoff, { name: "abertura_ey" }), (e) => e.code === "human_handoff");
  await assert.rejects(client.sendText(withOptIn(), "oi"), (e) => e.code === "window_closed");
  assert.equal(calls.length, 0); // nenhuma chamada real/mock nas recusas

  const sent = await client.sendTemplate(withOptIn(), { name: "abertura_ey", bodyParameters: ["Loja"] });
  assert.equal(sent.wamid, "wamid.out");
  assert.match(calls[0].url, /graph\.facebook\.com\/v26\.0\/1234567890\/messages$/);
  const inWindow = applyWhatsAppEvents([withOptIn()], [inbound("wamid.4", "Oi", new Date().toISOString())]).conversations[0];
  const text = await client.sendText(inWindow, "Resposta livre na janela");
  assert.equal(text.message.type, "text");
});

test("SDR só enfileira autorizado, com teto diário e horário comercial", () => {
  const monday10amBR = new Date("2026-12-21T13:00:00.000Z"); // segunda 10h em São Paulo
  const base = { prospectId: "p1", waId: WA, templateName: "abertura_ey" };
  assert.equal(enqueueAuthorizedLead(base, { config: enabled, conversation: emptyConversation(WA), queue: [], now: monday10amBR }).reason, "opt_in_required");
  const ok = enqueueAuthorizedLead(base, { config: enabled, conversation: withOptIn(), queue: [], now: monday10amBR });
  assert.equal(ok.ok, true);
  assert.equal(enqueueAuthorizedLead(base, { config: enabled, conversation: withOptIn(), queue: [ok.entry], now: monday10amBR }).reason, "already_queued");
  const capped = whatsappConfig({ WHATSAPP_API_ENABLED: "true", WHATSAPP_SDR_DAILY_LIMIT: "1" });
  assert.equal(enqueueAuthorizedLead({ ...base, waId: "5548999997777" }, {
    config: capped, queue: [ok.entry], now: monday10amBR,
    conversation: recordOptIn(emptyConversation("5548999997777"), optIn),
  }).reason, "daily_limit_reached");
  const sunday = new Date("2026-12-20T13:00:00.000Z");
  assert.equal(enqueueAuthorizedLead(base, { config: enabled, conversation: withOptIn(), queue: [], now: sunday }).reason, "outside_business_hours");
});
