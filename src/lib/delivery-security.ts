import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export type DeliverySuggestionPayload = {
  purpose: "delivery-suggestion";
  address: string;
  latitude: number;
  longitude: number;
  expiresAt: number;
};

export type DeliveryQuotePayload = {
  purpose: "delivery-quote";
  address: string;
  fee: number;
  carDistanceMeters: number;
  bikeDistanceMeters: number | null;
  vehicle: "bici elettrica" | "auto";
  expiresAt: number;
};

function getSecret() {
  const secret = process.env.DELIVERY_QUOTE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new Error("Configurare DELIVERY_QUOTE_SECRET per firmare i preventivi di consegna.");
  return secret;
}

function signature(encodedPayload: string) {
  return createHmac("sha256", getSecret()).update(encodedPayload).digest("base64url");
}

export function signDeliveryPayload(payload: DeliverySuggestionPayload | DeliveryQuotePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signature(encoded)}`;
}

export function verifyDeliveryPayload<T extends DeliverySuggestionPayload | DeliveryQuotePayload>(token: string, purpose: T["purpose"]): T | null {
  try {
    const [encoded, suppliedSignature, extra] = token.split(".");
    if (!encoded || !suppliedSignature || extra) return null;
    const expected = Buffer.from(signature(encoded));
    const supplied = Buffer.from(suppliedSignature);
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
    if (payload.purpose !== purpose || !Number.isFinite(payload.expiresAt) || payload.expiresAt < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}
