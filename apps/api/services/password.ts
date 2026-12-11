import { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { ENV } from "../middleware/env";

const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = 16384; // N=2^14, fast (~30-50ms) and memory-hard

function deriveScrypt(password: string, salt: Buffer, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, { N: SCRYPT_COST, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

function safeEqual(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Hashes a plaintext password asynchronously using salted scrypt.
 * Format: scrypt$<saltHex>$<hashHex>
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveScrypt(password, salt, SCRYPT_KEYLEN);
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

/**
 * Verifies a plaintext password against a stored scrypt$<salt>$<hash> string.
 */
export async function verifyPassword(password: string, storedHash: string | null | undefined): Promise<boolean> {
  if (!password || !storedHash) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex) return false;
  try {
    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(hashHex, "hex");
    const actual = await deriveScrypt(password, salt, expected.length);
    return safeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Generates a cryptographically secure 6-digit numeric OTP code.
 */
export function generateOtpCode(): string {
  return String(randomInt(100_000, 1_000_000));
}

function getOtpHmacSecret(): string {
  const secret = process.env.JWT_SECRET?.trim() || ENV.cookieSecret?.trim();
  if (!secret || (process.env.NODE_ENV === "production" && secret.length < 32)) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("[Auth] JWT_SECRET must be configured (at least 32 characters in production)");
    }
    return "portfolio-dev-only-otp-secret";
  }
  return secret;
}

/**
 * Computes a keyed HMAC-SHA256 hash of a 6-digit OTP bound to its challenge ID.
 */
export function hashOtpCode(code: string, challengeId: string): string {
  return createHmac("sha256", getOtpHmacSecret())
    .update(`${challengeId}:${code.trim()}`)
    .digest("hex");
}

/**
 * Constant-time verification of a 6-digit OTP against its stored HMAC hash.
 */
export function verifyOtpCode(code: string, challengeId: string, storedHash: string | null | undefined): boolean {
  if (!code || !challengeId || !storedHash) return false;
  try {
    const expected = Buffer.from(storedHash, "hex");
    const actual = Buffer.from(hashOtpCode(code, challengeId), "hex");
    return safeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Masks an email address for UI display (e.g. "tharindadilum6@gmail.com" -> "th***@gmail.com").
 */
export function maskEmailAddress(email: string): string {
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf("@");
  if (atIdx <= 0) return trimmed;
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx);
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***${domain}`;
}
