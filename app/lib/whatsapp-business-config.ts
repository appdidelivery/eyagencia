import { createHmac, timingSafeEqual } from "node:crypto";

// Configuração da WhatsApp Business Platform (coexistência via provedor).
// Nenhum valor real fica no código: tudo vem de variáveis de ambiente da Vercel.
// A integração nasce DESLIGADA: só liga com WHATSAPP_API_ENABLED="true" explícito.
export type WhatsAppConfig = {
  enabled: boolean;
  verifyToken: string;
  appSecret: string;
  accessToken: string;
  phoneNumberId: string;
  businessAccountId: string;
  graphBaseUrl: string;
  graphVersion: string;
  sdrDailyLimit: number;
  sdrBusinessHourStart: number;
  sdrBusinessHourEnd: number;
};

type Env = Record<string, string | undefined>;

function positiveInt(value: string | undefined, fallback: number, max: number) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= max ? n : fallback;
}
function hour(value: string | undefined, fallback: number) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 23 ? n : fallback;
}

export function whatsappConfig(env: Env = process.env): WhatsAppConfig {
  return {
    enabled: env.WHATSAPP_API_ENABLED === "true",
    verifyToken: env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "",
    appSecret: env.WHATSAPP_APP_SECRET || "",
    accessToken: env.WHATSAPP_ACCESS_TOKEN || "",
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || "",
    businessAccountId: env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
    // Provedor de coexistência pode expor base própria compatível com a Cloud API;
    // sem variável, usa a Graph API oficial da Meta (mesmo padrão do social-agent).
    graphBaseUrl: (env.WHATSAPP_GRAPH_BASE_URL || "https://graph.facebook.com").replace(/\/+$/, ""),
    graphVersion: env.WHATSAPP_GRAPH_API_VERSION || "v26.0",
    sdrDailyLimit: positiveInt(env.WHATSAPP_SDR_DAILY_LIMIT, 50, 1000),
    sdrBusinessHourStart: hour(env.WHATSAPP_SDR_BUSINESS_HOUR_START, 9),
    sdrBusinessHourEnd: hour(env.WHATSAPP_SDR_BUSINESS_HOUR_END, 18),
  };
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// Handshake GET do webhook (hub.mode / hub.verify_token / hub.challenge).
export function verifyWebhookHandshake(
  params: { mode: string | null; token: string | null; challenge: string | null },
  config: WhatsAppConfig,
): string | null {
  if (!config.enabled || !config.verifyToken) return null;
  if (params.mode !== "subscribe" || !params.token || !params.challenge) return null;
  return safeEqual(params.token, config.verifyToken) ? params.challenge : null;
}

// Assinatura POST: X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(appSecret, corpo bruto).
export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null, config: WhatsAppConfig) {
  if (!config.appSecret || !signatureHeader) return false;
  const expected = "sha256=" + createHmac("sha256", config.appSecret).update(rawBody, "utf8").digest("hex");
  return safeEqual(signatureHeader.trim(), expected);
}
