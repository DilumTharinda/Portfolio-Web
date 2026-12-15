import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { TRPCError } from "@trpc/server";
import { lt, eq, sql } from "drizzle-orm";
import { rateLimits } from "../../../drizzle/schema";
import { getDb } from "../models/db";
import { getClientIp } from "./clientIp";

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://res.cloudinary.com https://images.unsplash.com",
  "connect-src 'self' https://api.cloudinary.com https://res.cloudinary.com",
  "worker-src 'self' blob:",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

/** Enforced security headers + Content-Security-Policy. */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Content-Security-Policy", CSP_POLICY);
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  }
  res.removeHeader("X-Powered-By");
  next();
}

const SAFE_MEDIA_FOLDER = /^[a-z0-9_-]{1,64}$/i;

/**
 * Strictly validates an email attachment URL to prevent SSRF and local file reads via Nodemailer.
 * Allows only relative `/media/<folder>/<file>` paths or HTTPS URLs on this app's Cloudinary account.
 */
export function sanitizeEmailAttachmentUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  if (/[\0\r\n\\]/.test(trimmed)) return null;

  if (trimmed.startsWith("/media/")) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(trimmed);
    } catch {
      return null;
    }
    if (decoded.includes("..") || decoded.includes("\\")) return null;
    const match = trimmed.match(/^\/media\/([^/]+)\/([^?#]+)(?:\?rt=(raw|video|image))?$/);
    if (!match || !SAFE_MEDIA_FOLDER.test(match[1])) return null;
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname !== "res.cloudinary.com") return null;
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    if (cloudName && !parsed.pathname.startsWith(`/${cloudName}/`)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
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
  return getClientIp(req);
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

/**
 * Distributed PostgreSQL-backed rate limiter (safe across Vercel serverless instances).
 * Falls back to in-memory rate limiting if the database is temporarily unavailable.
 */
export async function consumeDbRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  // Fast local pre-check avoids extra DB round-trips during single-instance floods
  if (!consumeRateLimit(key, limit, windowMs)) {
    return false;
  }

  try {
    const db = await getDb();
    const safeKey = key.slice(0, 160);
    const nowIso = new Date().toISOString();
    const nextResetIso = new Date(Date.now() + windowMs).toISOString();

    const result = await db.execute(sql`
      INSERT INTO rate_limits (key, count, reset_at)
      VALUES (${safeKey}, 1, ${nextResetIso}::timestamptz)
      ON CONFLICT (key) DO UPDATE SET
        count = CASE
          WHEN rate_limits.reset_at <= ${nowIso}::timestamptz THEN 1
          ELSE rate_limits.count + 1
        END,
        reset_at = CASE
          WHEN rate_limits.reset_at <= ${nowIso}::timestamptz THEN ${nextResetIso}::timestamptz
          ELSE rate_limits.reset_at
        END
      RETURNING count
    `);
    const count = Number((result.rows?.[0] as { count?: unknown } | undefined)?.count ?? 1);
    return count <= limit;
  } catch {
    // Local pre-check already succeeded; do not break request flow when DB is unreachable
    return true;
  }
}

export async function assertDbRateLimit(
  req: Request,
  name: string,
  limit: number,
  windowMs: number
): Promise<void> {
  const allowed = await consumeDbRateLimit(`${name}:${clientIp(req)}`, limit, windowMs);
  if (!allowed) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many requests. Please try again later.",
    });
  }
}

export async function resetDbRateLimit(req: Request, name: string): Promise<void> {
  const key = `${name}:${clientIp(req)}`.slice(0, 160);
  buckets.delete(key);
  try {
    const db = await getDb();
    await db.delete(rateLimits).where(eq(rateLimits.key, key));
  } catch {
    // Non-fatal
  }
}

export async function cleanupExpiredRateLimits(
  db: Awaited<ReturnType<typeof getDb>>
): Promise<void> {
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, new Date().toISOString()));
}

// ---- Constant-time secret verification ----
function safeEqual(a: Buffer, b: Buffer) {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Constant-time check for Authorization: Bearer <secret> (used by Vercel Cron). */
export function verifyBearerSecret(authHeader: string | undefined, expected: string | undefined): boolean {
  if (!authHeader || !expected || !authHeader.startsWith("Bearer ")) return false;
  const provided = authHeader.slice(7);
  const salt = randomBytes(8);
  return safeEqual(scryptSync(provided, salt, 32), scryptSync(expected, salt, 32));
}
