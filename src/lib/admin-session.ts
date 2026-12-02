import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;

function getSessionSecret() {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD;
}

function sign(expiration: string) {
  const secret = getSessionSecret();
  if (!secret) throw new Error("Configurare ADMIN_SESSION_SECRET o ADMIN_PASSWORD.");
  return createHmac("sha256", secret).update(`admin:${expiration}`).digest("base64url");
}

export function createAdminSession() {
  const expiresAt = String(Date.now() + SESSION_DURATION_MS);
  return `${expiresAt}.${sign(expiresAt)}`;
}

export function isValidAdminSession(value: string | undefined) {
  if (!value) return false;
  const [expiresAt, suppliedSignature, extra] = value.split(".");
  if (!expiresAt || !suppliedSignature || extra || !/^\d+$/.test(expiresAt) || Number(expiresAt) < Date.now()) return false;
  try {
    const expected = Buffer.from(sign(expiresAt));
    const supplied = Buffer.from(suppliedSignature);
    return expected.length === supplied.length && timingSafeEqual(expected, supplied);
  } catch {
    return false;
  }
}
