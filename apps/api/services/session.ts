import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { ForbiddenError } from "@shared/_core/errors";
import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import { SignJWT, jwtVerify } from "jose";
import type { User } from "../../../drizzle/schema";
import { getUserByOpenId, upsertUser } from "../models/User";
import { ENV } from "../middleware/env";

export const TRUSTED_DEVICE_COOKIE_NAME = "portfolio_trusted_device";
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export type SessionPayload = {
  openId: string;
  appId: string;
  name: string;
  tokenVersion: number;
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
  options: { expiresInMs?: number; name?: string; tokenVersion?: number } = {}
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
    const { openId, appId, name, tv } = payload as Record<string, unknown>;

    if (!isNonEmptyString(openId)) {
      return null;
    }

    return {
      openId,
      appId: typeof appId === "string" ? appId : "",
      name: typeof name === "string" ? name : "",
      tokenVersion: typeof tv === "number" && Number.isInteger(tv) ? tv : 0,
    };
  } catch {
    return null;
  }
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

export async function authenticateRequest(req: Request): Promise<User> {
  const cookies = parseCookies(req.headers.cookie);
  const sessionToken = cookies.get(COOKIE_NAME);
  const session = await verifySession(sessionToken);

  if (!session) {
    throw ForbiddenError("Invalid session cookie");
  }

  let user = await getUserByOpenId(session.openId);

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

  if (!user) {
    throw ForbiddenError("User not found");
  }

  if ((user.tokenVersion ?? 0) !== session.tokenVersion) {
    throw ForbiddenError("Session revoked");
  }

  return user;
}
