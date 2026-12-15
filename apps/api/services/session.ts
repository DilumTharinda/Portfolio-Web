import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { ForbiddenError } from "@shared/_core/errors";
import { parse as parseCookieHeader } from "cookie";
import { eq } from "drizzle-orm";
import type { Request } from "express";
import { SignJWT, jwtVerify } from "jose";
import { userSessions, type User } from "../../../drizzle/schema";
import { getDb } from "../models/db";
import { getUserByOpenId, upsertUser } from "../models/User";
import { ENV } from "../middleware/env";

export const TRUSTED_DEVICE_COOKIE_NAME = "portfolio_trusted_device";
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export type SessionPayload = {
  openId: string;
  appId: string;
  name: string;
  tokenVersion: number;
  sessionId?: string;
};

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

function getSessionSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET ?? ENV.cookieSecret;
  if (!secret || (process.env.NODE_ENV === "production" && secret.length < 32)) {
    throw new Error("[Auth] JWT_SECRET must be configured (at least 32 characters in production)");
  }
  return new TextEncoder().encode(secret);
}

function parseCookies(cookieHeader: string | undefined): Map<string, string> {
  if (!cookieHeader) return new Map();
  return new Map(Object.entries(parseCookieHeader(cookieHeader)));
}

export async function createSessionToken(
  openId: string,
  options: { expiresInMs?: number; name?: string; tokenVersion?: number; sessionId?: string } = {}
): Promise<string> {
  const issuedAt = Date.now();
  const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
  const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1000);
  const secretKey = getSessionSecret();

  return new SignJWT({
    openId,
    appId: ENV.appId,
    name: options.name || "",
    tv: options.tokenVersion ?? 0,
    ...(options.sessionId ? { sid: options.sessionId } : {}),
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setExpirationTime(expirationSeconds)
    .sign(secretKey);
}

export async function verifySession(
  cookieValue: string | undefined | null
): Promise<SessionPayload | null> {
  if (!cookieValue) return null;

  try {
    const secretKey = getSessionSecret();
    const { payload } = await jwtVerify(cookieValue, secretKey, {
      algorithms: ["HS256"],
    });
    const { openId, appId, name, tv, sid } = payload as Record<string, unknown>;

    if (!isNonEmptyString(openId)) {
      return null;
    }

    return {
      openId,
      appId: typeof appId === "string" ? appId : "",
      name: typeof name === "string" ? name : "",
      tokenVersion: typeof tv === "number" && Number.isInteger(tv) ? tv : 0,
      sessionId: typeof sid === "string" && sid.length > 0 ? sid : undefined,
    };
  } catch {
    return null;
  }
}

export async function getSessionIdFromRequest(req: Request): Promise<string | undefined> {
  const cookies = parseCookies(req.headers.cookie);
  const sessionToken = cookies.get(COOKIE_NAME);
  const session = await verifySession(sessionToken);
  return session?.sessionId;
}

export async function createTrustedDeviceToken(
  openId: string,
  tokenVersion: number,
  expiresInMs: number = SEVEN_DAYS_MS
): Promise<string> {
  const expirationSeconds = Math.floor((Date.now() + expiresInMs) / 1000);
  const secretKey = getSessionSecret();

  return new SignJWT({
    openId,
    tv: tokenVersion,
    kind: "trusted_device",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setExpirationTime(expirationSeconds)
    .sign(secretKey);
}

export async function verifyTrustedDeviceCookie(
  req: Request,
  expectedOpenId: string,
  expectedTokenVersion: number
): Promise<boolean> {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies.get(TRUSTED_DEVICE_COOKIE_NAME);
  if (!token) return false;
  try {
    const secretKey = getSessionSecret();
    const { payload } = await jwtVerify(token, secretKey, { algorithms: ["HS256"] });
    const { openId, tv, kind } = payload as Record<string, unknown>;
    return (
      kind === "trusted_device" &&
      openId === expectedOpenId &&
      tv === expectedTokenVersion
    );
  } catch {
    return false;
  }
}

/** Thrown when the session cannot be verified because of a temporary backend/database error. */
export class SessionUnavailableError extends Error {
  constructor(message = "Session verification temporarily unavailable") {
    super(message);
    this.name = "SessionUnavailableError";
  }
}

const SESSION_CACHE_TTL_MS = 10_000;
const sessionCache = new Map<string, { user: User; expiresAt: number }>();

/** Clears cached session lookups (call after revoking sessions on this instance). */
export function clearSessionCache() {
  sessionCache.clear();
}

export async function authenticateRequest(req: Request): Promise<User> {
  const cookies = parseCookies(req.headers.cookie);
  const sessionToken = cookies.get(COOKIE_NAME);
  const session = await verifySession(sessionToken);

  if (!session) {
    throw ForbiddenError("Invalid session cookie");
  }

  const cacheKey = `${session.sessionId ?? session.openId}:${session.tokenVersion}`;
  const cachedEntry = sessionCache.get(cacheKey);
  if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
    return cachedEntry.user;
  }
  sessionCache.delete(cacheKey);
  if (sessionCache.size > 500) sessionCache.clear();

  let user: User | undefined;
  let sessionRow: typeof userSessions.$inferSelect | undefined;
  let db: Awaited<ReturnType<typeof getDb>> | null = null;

  try {
    user = await getUserByOpenId(session.openId);

    if (!user && process.env.NODE_ENV === "development" && session.openId === "dev-admin-local") {
      await upsertUser({
        openId: session.openId,
        name: session.name,
        email: "admin@localhost",
        loginMethod: "dev",
        role: "admin",
        lastSignedIn: new Date().toISOString(),
      });
      user = await getUserByOpenId(session.openId);
    }

    if (session.sessionId) {
      db = await getDb();
      const [found] = await db
        .select()
        .from(userSessions)
        .where(eq(userSessions.id, session.sessionId))
        .limit(1);
      sessionRow = found;
    }
  } catch {
    // Temporary database/network failure: never treat this as "logged out"
    throw new SessionUnavailableError();
  }

  if (!user) {
    throw ForbiddenError("User not found");
  }

  if ((user.tokenVersion ?? 0) !== session.tokenVersion) {
    throw ForbiddenError("Session revoked");
  }

  // Fail-closed per-session revocation
  if (session.sessionId) {
    if (
      !sessionRow ||
      sessionRow.status !== "active" ||
      new Date(sessionRow.expiresAt).getTime() <= Date.now()
    ) {
      throw ForbiddenError("Session revoked");
    }

    const ageMs = Date.now() - new Date(sessionRow.lastSeenAt).getTime();
    if (ageMs > 60_000 && db) {
      void db
        .update(userSessions)
        .set({ lastSeenAt: new Date().toISOString() })
        .where(eq(userSessions.id, session.sessionId))
        .catch(() => {});
    }
  }

  sessionCache.set(cacheKey, { user, expiresAt: Date.now() + SESSION_CACHE_TTL_MS });
  return user;
}
