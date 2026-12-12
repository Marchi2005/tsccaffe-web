import { createHmac, timingSafeEqual } from "node:crypto";
import { addDaysToDateKey, getDateKeyInTimeZone, isValidDateKey } from "@/lib/date-time";

export type TelegramOrder = {
  id: string;
  full_name: string | null;
  phone: string | null;
  address: string | null;
  delivery_type: string | null;
  preferred_date?: string | null;
  preferred_time: string | null;
  total_price: number | string;
  discount_applied?: number | string | null;
  payment_method: string;
  notes: string | null;
};

const euro = (value: number | string | null | undefined) =>
  new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(Number(value || 0));

const TELEGRAM_MARKER_PATTERN = /\n?\[\[TSC_TELEGRAM_MESSAGE_ID:(\d+):([a-f0-9]{64})\]\]/g;

export function stripTelegramMessageMarker(notes: string | null) {
  return (notes || "").replace(TELEGRAM_MARKER_PATTERN, "").trimEnd();
}

export function withTelegramMessageMarker(notes: string | null, orderId: string, messageId: number) {
  const cleanNotes = stripTelegramMessageMarker(notes);
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new Error("Chiave Stripe mancante per firmare il riferimento Telegram.");
  const signature = createHmac("sha256", secret).update(`${orderId}:${messageId}`).digest("hex");
  return `${cleanNotes}\n[[TSC_TELEGRAM_MESSAGE_ID:${messageId}:${signature}]]`;
}

export function getTelegramMessageId(notes: string | null, orderId: string) {
  const text = notes || "";
  const markerPattern = /\[\[TSC_TELEGRAM_MESSAGE_ID:(\d+):([a-f0-9]{64})\]\]/g;
  const matches = [...text.matchAll(markerPattern)];
  const marker = matches.at(-1);
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!marker || !secret) return null;

  const expected = createHmac("sha256", secret).update(`${orderId}:${marker[1]}`).digest();
  const received = Buffer.from(marker[2], "hex");
  return received.length === expected.length && timingSafeEqual(received, expected) ? Number(marker[1]) : null;
}

function parseOrderNotes(notes: string | null) {
  const text = stripTelegramMessageMarker(notes);
  const products = text.match(/--- DETTAGLI SCONTRINO ---\s*([\s\S]*?)(?=\n\s*--- NOTE CLIENTE ---|$)/i)?.[1]?.trim();
  const customerNotes = text.match(/--- NOTE CLIENTE ---\s*([\s\S]*?)(?=\n\s*\n🎁|$)/i)?.[1]?.trim();
  return {
    products: products || "Dettagli prodotti non disponibili",
    customerNotes: customerNotes && customerNotes.toLowerCase() !== "nessuna" ? customerNotes : "",
    isTomorrow: text.includes("ORDINE PER DOMANI"),
    hasGiftBox: text.includes("CONFEZIONE REGALO RICHIESTA"),
  };
}

function getOrderDateLabel(order: TelegramOrder) {
  const date = order.preferred_date;
  if (date && isValidDateKey(date)) {
    const today = getDateKeyInTimeZone(new Date(), "Europe/Rome");
    if (date === today) return "OGGI";
    if (date === addDaysToDateKey(today, 1)) return "DOMANI";

    const dateForDisplay = new Date(`${date}T12:00:00.000Z`);
    const label = new Intl.DateTimeFormat("it-IT", {
      timeZone: "Europe/Rome",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(dateForDisplay);
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  return parseOrderNotes(order.notes).isTomorrow ? "DOMANI" : "OGGI";
}

export function buildFinalOrderMessage(order: TelegramOrder, paymentStatus: "pagato_online" | "da_pagare_in_sede") {
  const parsed = parseOrderNotes(order.notes);
  const day = getOrderDateLabel(order);
  const delivery = order.delivery_type === "ritiro" ? "🏪 RITIRO IN SEDE" : "🛵 CONSEGNA A DOMICILIO";
  const address = order.delivery_type === "ritiro" ? "" : `\n📍 ${order.address || "Indirizzo non indicato"}`;
  const discount = Number(order.discount_applied || 0);
  const productLines = parsed.products.split("\n").filter(Boolean);
  const alreadyListsGift = parsed.products.toLowerCase().includes("confezione regalo");

  return [
    `🥐 COLAZIONE · ${day} · ${order.preferred_time || "Orario non indicato"}`,
    `#${order.id.slice(-5).toUpperCase()} — ${paymentStatus === "pagato_online" ? "PAGATO ONLINE" : "DA PAGARE IN SEDE"}`,
    "",
    delivery + address,
    `👤 ${order.full_name || "Cliente"} · ${order.phone || "Telefono non indicato"}`,
    "",
    "🛒 PRODOTTI",
    ...productLines,
    ...(parsed.hasGiftBox && !alreadyListsGift ? ["🎁 Confezione regalo richiesta"] : []),
    ...(discount > 0 ? [`🎟️ Sconto: -${euro(discount)}`] : []),
    ...(parsed.customerNotes ? ["", "📝 NOTE CLIENTE", parsed.customerNotes] : []),
    "",
    `${paymentStatus === "pagato_online" ? "💳 PAGATO ONLINE" : "💶 DA PAGARE IN SEDE"}: ${euro(order.total_price)}`,
  ].join("\n").slice(0, 4000);
}

export async function telegramRequest(method: "sendMessage" | "editMessageText" | "deleteMessage", payload: Record<string, unknown>) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) throw new Error("Configurazione Telegram mancante.");

  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, ...payload }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.description || `Errore Telegram (${response.status}).`);
  return result.result;
}

export async function sendPendingTelegramMessage(order: TelegramOrder) {
  const text = [
    "⏳ PAGAMENTO ONLINE IN CORSO",
    `${order.full_name || "Un cliente"} ha avviato l'ordine #${order.id.slice(-5).toUpperCase()} da ${euro(order.total_price)}.`,
    `${getOrderDateLabel(order)} · ${order.preferred_time || "orario non indicato"}`,
    "Se il pagamento va a buon fine, questo avviso verrà aggiornato con i dettagli dell'ordine.",
  ].join("\n");
  const result = await telegramRequest("sendMessage", { text });
  return Number(result.message_id);
}

export async function sendFinalTelegramMessage(order: TelegramOrder, paymentStatus: "pagato_online" | "da_pagare_in_sede") {
  const result = await telegramRequest("sendMessage", { text: buildFinalOrderMessage(order, paymentStatus) });
  return Number(result.message_id);
}
