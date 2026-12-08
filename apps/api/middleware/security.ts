import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { TRPCError } from "@trpc/server";

const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://res.cloudinary.com https://images.unsplash.com",
  "connect-src 'self' https://api.cloudinary.com https://res.cloudinary.com",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

/** Basic security headers + report-only CSP (safe to observe before enforcing). */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Content-Security-Policy-Report-Only", CSP_REPORT_ONLY);
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  }
  res.removeHeader("X-Powered-By");
  next();
}

/** Parse CORS_ORIGIN (comma separated), trimmed. Falls back to localhost only outside production. */
export function getAllowedOrigins(): string[] {
  const list = (process.env.CORS_ORIGIN ?? "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
  if (list.length) return list;
  return process.env.NODE_ENV === "production"
    ? []
    : ["http://localhost:5173", "http://localhost:3000"];
}

// ---- Simple in-memory fixed-window rate limiter (per instance) ----
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function clientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

export function consumeRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (buckets.size > 10_000) {
    buckets.forEach((b, k) => {
      if (b.resetAt <= now) buckets.delete(k);
    });
  }
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (b.count >= limit) return false;
  b.count += 1;
  return true;
}

/** Throws TOO_MANY_REQUESTS when `name` limit is exceeded for this client IP. */
export function assertRateLimit(req: Request, name: string, limit: number, windowMs: number) {
  if (!consumeRateLimit(`${name}:${clientIp(req)}`, limit, windowMs)) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many requests. Please try again later.",
    });
  }
}

/** Clear failed-login bucket after a successful login. */
export function resetRateLimit(req: Request, name: string) {
  buckets.delete(`${name}:${clientIp(req)}`);
}

// ---- Admin password verification ----
function safeEqual(a: Buffer, b: Buffer) {
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Verifies against ADMIN_PASSWORD_HASH (scrypt$salt$hash) when set,
 * otherwise falls back to legacy plain ADMIN_PASSWORD (constant-time compare).
 */
export function verifyAdminPassword(input: string): boolean {
  const stored = process.env.ADMIN_PASSWORD_HASH;
  if (stored) {
    const [scheme, saltHex, hashHex] = stored.split("$");
    if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
    const expected = Buffer.from(hashHex, "hex");
    const actual = scryptSync(input, Buffer.from(saltHex, "hex"), expected.length);
    return safeEqual(actual, expected);
  }
  const plain = process.env.ADMIN_PASSWORD;
  if (!plain) return false;
  // Hash both sides to equal length so compare is constant-time.
  const salt = randomBytes(8);
  return safeEqual(scryptSync(input, salt, 32), scryptSync(plain, salt, 32));
}

/** Constant-time check for Authorization: Bearer <secret> (used by Vercel Cron). */
export function verifyBearerSecret(authHeader: string | undefined, expected: string | undefined): boolean {
  if (!authHeader || !expected || !authHeader.startsWith("Bearer ")) return false;
  const provided = authHeader.slice(7);
  const salt = randomBytes(8);
  return safeEqual(scryptSync(provided, salt, 32), scryptSync(expected, salt, 32));
}
