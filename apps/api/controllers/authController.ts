import crypto from "node:crypto";
import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import type { Request, Response } from "express";
import { z } from "zod";
import { users, userSessions, type User } from "../../../drizzle/schema";
import { getSessionCookieOptions } from "../middleware/cookies";
import { adminProcedure, publicProcedure, router } from "../middleware/auth";
import { assertDbRateLimit, resetDbRateLimit } from "../middleware/security";
import { getDb } from "../models/db";
import { getClientIp } from "../middleware/clientIp";
import { getPortfolioEmailConfig, sendLoginOtpEmail } from "../services/email";
import { createNotification } from "../services/notifications";
import {
  generateOtpCode,
  hashOtpCode,
  hashPassword,
  maskEmailAddress,
  verifyOtpCode,
  verifyPassword,
} from "../services/password";
import {
  clearSessionCache,
  createSessionToken,
  createTrustedDeviceToken,
  getSessionIdFromRequest,
  SEVEN_DAYS_MS,
  TRUSTED_DEVICE_COOKIE_NAME,
  verifyTrustedDeviceCookie,
} from "../services/session";

const ADMIN_SESSION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_LOGINS = 5;
const MAX_OTP_ATTEMPTS = 5;

const LOGIN_LIMIT = { name: "admin-login", max: 5, windowMs: 15 * 60 * 1000 };
const OTP_VERIFY_LIMIT = { name: "admin-otp-verify", max: 10, windowMs: 15 * 60 * 1000 };
const OTP_RESEND_LIMIT = { name: "admin-otp-resend", max: 4, windowMs: 5 * 60 * 1000 };
const RESET_LIMIT = { name: "admin-password-reset", max: 5, windowMs: 15 * 60 * 1000 };

// Dummy hash used to equalize timing when a submitted email does not exist
const DUMMY_PASSWORD_HASH =
  "scrypt$00112233445566778899aabbccddeeff$" + "00".repeat(64);

function cleanIpAddress(raw?: string): string {
  if (!raw) return "Unknown";
  return raw.replace(/^::ffff:/i, "").trim() || "Unknown";
}

function summarizeUserAgent(raw?: string): string {
  if (!raw) return "Unknown browser";
  const browser = raw.includes("Edg/")
    ? "Edge"
    : raw.includes("Chrome/")
      ? "Chrome"
      : raw.includes("Firefox/")
        ? "Firefox"
        : raw.includes("Safari/")
          ? "Safari"
          : "Browser";
  const os = raw.includes("Android")
    ? "Android"
    : raw.includes("iPhone") || raw.includes("iPad")
      ? "iOS"
      : raw.includes("Windows")
        ? "Windows"
        : raw.includes("Mac OS")
          ? "macOS"
          : raw.includes("Linux")
            ? "Linux"
            : "Unknown OS";
  return `${browser} on ${os}`;
}

function toSafeUser(user: User | null | undefined) {
  if (!user) return null;
  return {
    id: user.id,
    openId: user.openId,
    name: user.name,
    email: user.email,
    role: user.role,
    loginMethod: user.loginMethod,
    twoFactorEnabled: user.twoFactorEnabled,
    otpEmail: user.otpEmail,
    lastSignedIn: user.lastSignedIn,
    createdAt: user.createdAt,
  };
}

async function createAndIssueSession(params: {
  db: Awaited<ReturnType<typeof getDb>>;
  user: User;
  req: Request;
  res: Response;
  tokenVersion?: number;
}) {
  const sessionId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const expiresAtIso = new Date(Date.now() + ADMIN_SESSION_MS).toISOString();
  const ip = cleanIpAddress(getClientIp(params.req));
  const deviceLabel = summarizeUserAgent(
    params.req.headers["user-agent"] ? String(params.req.headers["user-agent"]) : undefined
  );

  await params.db.insert(userSessions).values({
    id: sessionId,
    userId: params.user.id,
    deviceLabel,
    ipAddress: ip,
    status: "active",
    createdAt: nowIso,
    lastSeenAt: nowIso,
    expiresAt: expiresAtIso,
  });

  const sessionToken = await createSessionToken(params.user.openId, {
    name: params.user.name || "Admin",
    expiresInMs: ADMIN_SESSION_MS,
    tokenVersion: params.tokenVersion ?? params.user.tokenVersion ?? 0,
    sessionId,
  });

  const cookieOptions = getSessionCookieOptions(params.req);
  params.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ADMIN_SESSION_MS });

  return { sessionId, ip, deviceLabel };
}

export const authRouter = router({
  me: publicProcedure.query(opts => toSafeUser(opts.ctx.user)),

  logout: publicProcedure.mutation(async ({ ctx }) => {
    const sessionId = await getSessionIdFromRequest(ctx.req);
    if (sessionId) {
      try {
        const db = await getDb();
        await db
          .update(userSessions)
          .set({ status: "revoked", revokedAt: new Date().toISOString() })
          .where(eq(userSessions.id, sessionId));
        clearSessionCache();
      } catch {
        // Never block logout on DB errors
      }
    }
    const cookieOptions = getSessionCookieOptions(ctx.req);
    ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
    return { success: true } as const;
  }),

  loginWithPassword: publicProcedure
    .input(
      z.object({
        email: z.string().trim().email("Enter a valid email address").max(320),
        password: z.string().min(1, "Password is required").max(256),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await assertDbRateLimit(ctx.req, LOGIN_LIMIT.name, LOGIN_LIMIT.max, LOGIN_LIMIT.windowMs);
      const db = await getDb();
      const normalizedEmail = input.email.toLowerCase();
      const ip = cleanIpAddress(getClientIp(ctx.req));
      const uaSummary = summarizeUserAgent(
        ctx.req.headers["user-agent"] ? String(ctx.req.headers["user-agent"]) : undefined
      );

      const [admin] = await db
        .select()
        .from(users)
        .where(and(eq(users.role, "admin"), sql`LOWER(${users.email}) = ${normalizedEmail}`))
        .limit(1);

      if (!admin || !admin.passwordHash) {
        // Constant-time dummy verify to prevent timing-based email enumeration
        await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
        void createNotification({
          type: "security",
          title: "Failed Admin Login Attempt",
          subtitle: `Blocked login from ${ip}`,
          body: `${uaSummary} (${ip})`,
          targetSection: "audit",
          resourceId: "auth:failed",
        });
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email or password." });
      }

      if (admin.lockedUntil && new Date(admin.lockedUntil).getTime() > Date.now()) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "Too many failed attempts. Please try again later.",
        });
      }

      const passwordOk = await verifyPassword(input.password, admin.passwordHash);
      if (!passwordOk) {
        const nextAttempts = (admin.failedLoginAttempts ?? 0) + 1;
        const shouldLock = nextAttempts >= MAX_FAILED_LOGINS;
        await db
          .update(users)
          .set({
            failedLoginAttempts: shouldLock ? 0 : nextAttempts,
            lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_MS).toISOString() : null,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(users.id, admin.id));

        void createNotification({
          type: "security",
          title: shouldLock ? "Admin Account Locked (5 Failed Attempts)" : "Failed Admin Login Attempt",
          subtitle: `Blocked login from ${ip}`,
          body: `${uaSummary} (${ip})`,
          targetSection: "audit",
          resourceId: "auth:failed",
        });

        throw new TRPCError({
          code: shouldLock ? "TOO_MANY_REQUESTS" : "UNAUTHORIZED",
          message: shouldLock
            ? "Too many failed attempts. Please try again later."
            : "Invalid email or password.",
        });
      }

      await resetDbRateLimit(ctx.req, LOGIN_LIMIT.name);

      const emailConfigured = getPortfolioEmailConfig().configured;
      const isTrusted = await verifyTrustedDeviceCookie(ctx.req, admin.openId, admin.tokenVersion ?? 0);
      const otpDestination = (admin.otpEmail?.trim() || admin.email || "").trim();
      const requireOtp = Boolean(admin.twoFactorEnabled && emailConfigured && otpDestination && !isTrusted);

      if (requireOtp) {
        const challengeId = crypto.randomUUID();
        const code = generateOtpCode();
        const otpHash = hashOtpCode(code, challengeId);
        const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

        await db
          .update(users)
          .set({
            failedLoginAttempts: 0,
            lockedUntil: null,
            pendingOtpHash: otpHash,
            pendingOtpExpiresAt: expiresAt,
            pendingOtpPurpose: "login",
            pendingOtpAttempts: 0,
            pendingOtpChallengeId: challengeId,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(users.id, admin.id));

        const sent = await sendLoginOtpEmail({
          to: otpDestination,
          ownerName: admin.name || "Admin",
          code,
          purpose: "login",
          ip,
          deviceSummary: uaSummary,
        });

        if (!sent.sent) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Unable to send verification code right now. Please try again.",
          });
        }

        return {
          status: "otp_required" as const,
          challengeId,
          maskedEmail: maskEmailAddress(otpDestination),
        };
      }

      const nowIso = new Date().toISOString();
      const [updatedAdmin] = await db
        .update(users)
        .set({
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastSignedIn: nowIso,
          updatedAt: nowIso,
        })
        .where(eq(users.id, admin.id))
        .returning();

      await createAndIssueSession({ db, user: updatedAdmin, req: ctx.req, res: ctx.res });

      void createNotification({
        type: "security",
        title: "Security Alert: Owner Session",
        subtitle: `New admin sign-in from ${ip}${isTrusted ? " (Trusted Device)" : ""}`,
        body: `${uaSummary} (${ip})`,
        targetSection: "audit",
        resourceId: "auth:login",
      });

      return {
        status: "authenticated" as const,
        user: toSafeUser(updatedAdmin),
      };
    }),

  verifyLoginOtp: publicProcedure
    .input(
      z.object({
        challengeId: z.string().min(8).max(64),
        code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
        trustDevice: z.boolean().default(false),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await assertDbRateLimit(ctx.req, OTP_VERIFY_LIMIT.name, OTP_VERIFY_LIMIT.max, OTP_VERIFY_LIMIT.windowMs);
      const db = await getDb();

      const [admin] = await db
        .select()
        .from(users)
        .where(
          and(
            eq(users.role, "admin"),
            eq(users.pendingOtpChallengeId, input.challengeId),
            eq(users.pendingOtpPurpose, "login")
          )
        )
        .limit(1);

      if (!admin || !admin.pendingOtpHash || !admin.pendingOtpExpiresAt) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Verification code expired. Please sign in again." });
      }

      if (new Date(admin.pendingOtpExpiresAt).getTime() < Date.now()) {
        await db
          .update(users)
          .set({
            pendingOtpHash: null,
            pendingOtpExpiresAt: null,
            pendingOtpPurpose: null,
            pendingOtpAttempts: 0,
            pendingOtpChallengeId: null,
          })
          .where(eq(users.id, admin.id));
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Verification code expired. Please request a new code." });
      }

      if ((admin.pendingOtpAttempts ?? 0) >= MAX_OTP_ATTEMPTS) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many invalid attempts. Please sign in again." });
      }

      const valid = verifyOtpCode(input.code, input.challengeId, admin.pendingOtpHash);
      if (!valid) {
        await db
          .update(users)
          .set({ pendingOtpAttempts: (admin.pendingOtpAttempts ?? 0) + 1 })
          .where(eq(users.id, admin.id));
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid verification code." });
      }

      await resetDbRateLimit(ctx.req, OTP_VERIFY_LIMIT.name);
      const nowIso = new Date().toISOString();
      const [updatedAdmin] = await db
        .update(users)
        .set({
          pendingOtpHash: null,
          pendingOtpExpiresAt: null,
          pendingOtpPurpose: null,
          pendingOtpAttempts: 0,
          pendingOtpChallengeId: null,
          lastSignedIn: nowIso,
          updatedAt: nowIso,
        })
        .where(eq(users.id, admin.id))
        .returning();

      const { ip, deviceLabel } = await createAndIssueSession({
        db,
        user: updatedAdmin,
        req: ctx.req,
        res: ctx.res,
      });

      if (input.trustDevice) {
        const cookieOptions = getSessionCookieOptions(ctx.req);
        const trustedToken = await createTrustedDeviceToken(updatedAdmin.openId, updatedAdmin.tokenVersion ?? 0);
        ctx.res.cookie(TRUSTED_DEVICE_COOKIE_NAME, trustedToken, {
          ...cookieOptions,
          maxAge: SEVEN_DAYS_MS,
        });
      }

      void createNotification({
        type: "security",
        title: "Security Alert: Owner Session",
        subtitle: `Verified 2FA sign-in from ${ip}`,
        body: `${deviceLabel} (${ip})`,
        targetSection: "audit",
        resourceId: "auth:login",
      });

      return {
        success: true,
        user: toSafeUser(updatedAdmin),
      };
    }),

  resendLoginOtp: publicProcedure
    .input(z.object({ challengeId: z.string().min(8).max(64) }))
    .mutation(async ({ input, ctx }) => {
      await assertDbRateLimit(ctx.req, OTP_RESEND_LIMIT.name, OTP_RESEND_LIMIT.max, OTP_RESEND_LIMIT.windowMs);
      const db = await getDb();

      const [admin] = await db
        .select()
        .from(users)
        .where(
          and(
            eq(users.role, "admin"),
            eq(users.pendingOtpChallengeId, input.challengeId),
            eq(users.pendingOtpPurpose, "login")
          )
        )
        .limit(1);

      if (!admin) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Verification session expired. Please sign in again." });
      }

      if ((admin.pendingOtpAttempts ?? 0) >= MAX_OTP_ATTEMPTS) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many invalid attempts. Please sign in again." });
      }

      const otpDestination = (admin.otpEmail?.trim() || admin.email || "").trim();
      if (!otpDestination) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Could not resend verification code." });
      }

      const nextChallengeId = crypto.randomUUID();
      const code = generateOtpCode();
      const otpHash = hashOtpCode(code, nextChallengeId);
      const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

      await db
        .update(users)
        .set({
          pendingOtpHash: otpHash,
          pendingOtpExpiresAt: expiresAt,
          pendingOtpChallengeId: nextChallengeId,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, admin.id));

      const ip = cleanIpAddress(getClientIp(ctx.req));
      const uaSummary = summarizeUserAgent(
        ctx.req.headers["user-agent"] ? String(ctx.req.headers["user-agent"]) : undefined
      );

      const sent = await sendLoginOtpEmail({
        to: otpDestination,
        ownerName: admin.name || "Admin",
        code,
        purpose: "login",
        ip,
        deviceSummary: uaSummary,
      });

      if (!sent.sent) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Unable to resend verification code right now.",
        });
      }

      return {
        success: true,
        challengeId: nextChallengeId,
        maskedEmail: maskEmailAddress(otpDestination),
      };
    }),

  requestPasswordReset: publicProcedure
    .input(z.object({ email: z.string().trim().email("Enter a valid email address").max(320) }))
    .mutation(async ({ input, ctx }) => {
      await assertDbRateLimit(ctx.req, RESET_LIMIT.name, RESET_LIMIT.max, RESET_LIMIT.windowMs);
      const db = await getDb();
      const normalizedEmail = input.email.toLowerCase();

      const [admin] = await db
        .select()
        .from(users)
        .where(and(eq(users.role, "admin"), sql`LOWER(${users.email}) = ${normalizedEmail}`))
        .limit(1);

      if (admin) {
        const otpDestination = (admin.otpEmail?.trim() || admin.email || "").trim();
        if (otpDestination && getPortfolioEmailConfig().configured) {
          const challengeId = `reset:${normalizedEmail}`;
          const code = generateOtpCode();
          const otpHash = hashOtpCode(code, challengeId);
          const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

          await db
            .update(users)
            .set({
              pendingOtpHash: otpHash,
              pendingOtpExpiresAt: expiresAt,
              pendingOtpPurpose: "reset",
              pendingOtpAttempts: 0,
              pendingOtpChallengeId: challengeId,
              updatedAt: new Date().toISOString(),
            })
            .where(eq(users.id, admin.id));

          const ip = cleanIpAddress(getClientIp(ctx.req));
          const uaSummary = summarizeUserAgent(
            ctx.req.headers["user-agent"] ? String(ctx.req.headers["user-agent"]) : undefined
          );
          await sendLoginOtpEmail({
            to: otpDestination,
            ownerName: admin.name || "Admin",
            code,
            purpose: "reset",
            ip,
            deviceSummary: uaSummary,
          });
        }
      }

      return {
        success: true,
        message: "If an account matches that email, a 6-digit reset code has been sent.",
      };
    }),

  confirmPasswordReset: publicProcedure
    .input(
      z.object({
        email: z.string().trim().email().max(320),
        code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit reset code"),
        newPassword: z.string().min(8, "Password must be at least 8 characters").max(128),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await assertDbRateLimit(ctx.req, RESET_LIMIT.name, RESET_LIMIT.max, RESET_LIMIT.windowMs);
      const db = await getDb();
      const normalizedEmail = input.email.toLowerCase();
      const challengeId = `reset:${normalizedEmail}`;

      const [admin] = await db
        .select()
        .from(users)
        .where(
          and(
            eq(users.role, "admin"),
            sql`LOWER(${users.email}) = ${normalizedEmail}`,
            eq(users.pendingOtpPurpose, "reset"),
            eq(users.pendingOtpChallengeId, challengeId)
          )
        )
        .limit(1);

      if (!admin || !admin.pendingOtpHash || !admin.pendingOtpExpiresAt) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid or expired reset code." });
      }

      if (new Date(admin.pendingOtpExpiresAt).getTime() < Date.now()) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Reset code expired. Please request a new one." });
      }

      if ((admin.pendingOtpAttempts ?? 0) >= MAX_OTP_ATTEMPTS) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many invalid attempts. Request a new code." });
      }

      if (!verifyOtpCode(input.code, challengeId, admin.pendingOtpHash)) {
        await db
          .update(users)
          .set({ pendingOtpAttempts: (admin.pendingOtpAttempts ?? 0) + 1 })
          .where(eq(users.id, admin.id));
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid reset code." });
      }

      const newHash = await hashPassword(input.newPassword);
      const nextTokenVersion = (admin.tokenVersion ?? 0) + 1;
      const nowIso = new Date().toISOString();

      await Promise.all([
        db
          .update(users)
          .set({
            passwordHash: newHash,
            tokenVersion: nextTokenVersion,
            failedLoginAttempts: 0,
            lockedUntil: null,
            pendingOtpHash: null,
            pendingOtpExpiresAt: null,
            pendingOtpPurpose: null,
            pendingOtpAttempts: 0,
            pendingOtpChallengeId: null,
            updatedAt: nowIso,
          })
          .where(eq(users.id, admin.id)),
        db
          .update(userSessions)
          .set({ status: "revoked", revokedAt: nowIso })
          .where(and(eq(userSessions.userId, admin.id), eq(userSessions.status, "active"))),
      ]);

      clearSessionCache();

      void createNotification({
        type: "security",
        title: "Admin Password Reset Completed",
        subtitle: "All previous sessions were signed out",
        targetSection: "audit",
        resourceId: "auth:login",
      });

      return { success: true };
    }),

  // --- ADMIN ACCOUNT & SECURITY MANAGEMENT ---

  getAccountSecurity: adminProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    const user = ctx.user!;
    const [hasTrustedDevice, currentSessionId, rawSessions] = await Promise.all([
      verifyTrustedDeviceCookie(ctx.req, user.openId, user.tokenVersion ?? 0),
      getSessionIdFromRequest(ctx.req),
      db
        .select()
        .from(userSessions)
        .where(eq(userSessions.userId, user.id))
        .orderBy(desc(userSessions.lastSeenAt))
        .limit(15),
    ]);

    const nowMs = Date.now();
    const sessions = rawSessions.map(s => {
      const expired = new Date(s.expiresAt).getTime() <= nowMs;
      const isActive = s.status === "active" && !expired;
      return {
        id: s.id,
        deviceLabel: s.deviceLabel,
        ipAddress: cleanIpAddress(s.ipAddress),
        status: isActive ? ("active" as const) : ("inactive" as const),
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        revokedAt: s.revokedAt,
        isCurrent: Boolean(currentSessionId && s.id === currentSessionId),
      };
    });

    return {
      name: user.name || "",
      email: user.email || "",
      otpEmail: user.otpEmail || "",
      twoFactorEnabled: user.twoFactorEnabled,
      lastSignedIn: user.lastSignedIn,
      createdAt: user.createdAt,
      hasTrustedDevice,
      emailConfigured: getPortfolioEmailConfig().configured,
      effectiveOtpEmail: user.otpEmail?.trim() || user.email || "",
      sessions,
    };
  }),

  requestEmailChangeOtp: adminProcedure
    .input(
      z.object({
        email: z.string().trim().email("Enter a valid login email").max(320),
        otpEmail: z.union([z.string().trim().email("Enter a valid OTP email").max(320), z.literal("")]),
        currentPassword: z.string().min(1, "Current password is required").max(256),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await assertDbRateLimit(ctx.req, OTP_RESEND_LIMIT.name, OTP_RESEND_LIMIT.max, OTP_RESEND_LIMIT.windowMs);
      const db = await getDb();
      const user = ctx.user!;

      if (user.passwordHash) {
        const ok = await verifyPassword(input.currentPassword, user.passwordHash);
        if (!ok) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Current password is incorrect." });
        }
      }

      // Send OTP to the currently verified email address before allowing any email redirect
      const otpDestination = (user.otpEmail?.trim() || user.email || "").trim();
      if (!otpDestination || !getPortfolioEmailConfig().configured) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Email delivery is not configured to send a verification code.",
        });
      }

      const challengeId = crypto.randomUUID();
      const code = generateOtpCode();
      const otpHash = hashOtpCode(code, challengeId);
      const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

      await db
        .update(users)
        .set({
          pendingOtpHash: otpHash,
          pendingOtpExpiresAt: expiresAt,
          pendingOtpPurpose: "change_email",
          pendingOtpAttempts: 0,
          pendingOtpChallengeId: challengeId,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, user.id));

      const ip = cleanIpAddress(getClientIp(ctx.req));
      const uaSummary = summarizeUserAgent(
        ctx.req.headers["user-agent"] ? String(ctx.req.headers["user-agent"]) : undefined
      );

      const sent = await sendLoginOtpEmail({
        to: otpDestination,
        ownerName: user.name || "Admin",
        code,
        purpose: "change_email",
        ip,
        deviceSummary: uaSummary,
      });

      if (!sent.sent) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Unable to send verification code right now.",
        });
      }

      return {
        success: true,
        challengeId,
        maskedEmail: maskEmailAddress(otpDestination),
      };
    }),

  updateAccountDetails: adminProcedure
    .input(
      z.object({
        name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
        email: z.string().trim().email("Enter a valid login email").max(320),
        otpEmail: z.union([z.string().trim().email("Enter a valid OTP email").max(320), z.literal("")]),
        currentPassword: z.string().max(256).optional(),
        challengeId: z.string().min(8).max(64).optional(),
        code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code").optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      const user = ctx.user!;
      const normalizedEmail = input.email.toLowerCase();
      const normalizedOtpEmail = input.otpEmail ? input.otpEmail.toLowerCase() : null;
      const emailChanged = normalizedEmail !== (user.email || "").toLowerCase();
      const otpEmailChanged = (normalizedOtpEmail || "") !== (user.otpEmail || "").toLowerCase();
      const sensitiveEmailChanged = emailChanged || otpEmailChanged;

      if (sensitiveEmailChanged) {
        if (user.passwordHash) {
          if (!input.currentPassword) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Enter your current password to update email settings.",
            });
          }
          const ok = await verifyPassword(input.currentPassword, user.passwordHash);
          if (!ok) {
            throw new TRPCError({ code: "UNAUTHORIZED", message: "Current password is incorrect." });
          }
        }

        if (
          !input.challengeId ||
          !input.code ||
          !user.pendingOtpHash ||
          !user.pendingOtpExpiresAt ||
          user.pendingOtpPurpose !== "change_email" ||
          user.pendingOtpChallengeId !== input.challengeId
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Email verification code is required to update email settings.",
          });
        }

        if (new Date(user.pendingOtpExpiresAt).getTime() < Date.now()) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Verification code expired. Please request a new code.",
          });
        }

        if ((user.pendingOtpAttempts ?? 0) >= MAX_OTP_ATTEMPTS) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: "Too many invalid attempts. Request a new code.",
          });
        }

        if (!verifyOtpCode(input.code, input.challengeId, user.pendingOtpHash)) {
          await db
            .update(users)
            .set({ pendingOtpAttempts: (user.pendingOtpAttempts ?? 0) + 1 })
            .where(eq(users.id, user.id));
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid verification code." });
        }
      }

      const [updated] = await db
        .update(users)
        .set({
          name: input.name,
          email: normalizedEmail,
          otpEmail: normalizedOtpEmail,
          ...(sensitiveEmailChanged
            ? {
                pendingOtpHash: null,
                pendingOtpExpiresAt: null,
                pendingOtpPurpose: null,
                pendingOtpAttempts: 0,
                pendingOtpChallengeId: null,
              }
            : {}),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, user.id))
        .returning();

      if (sensitiveEmailChanged) {
        void createNotification({
          type: "security",
          title: "Admin Email Settings Updated",
          subtitle: emailChanged
            ? "Owner login email updated after Email OTP confirmation"
            : "OTP delivery email updated after Email OTP confirmation",
          targetSection: "audit",
          resourceId: "auth:login",
        });
      }

      return { success: true, user: toSafeUser(updated) };
    }),

  requestPasswordChangeOtp: adminProcedure
    .input(
      z.object({
        currentPassword: z.string().min(1, "Current password is required").max(256),
        newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await assertDbRateLimit(ctx.req, OTP_RESEND_LIMIT.name, OTP_RESEND_LIMIT.max, OTP_RESEND_LIMIT.windowMs);
      const db = await getDb();
      const user = ctx.user!;

      if (user.passwordHash) {
        const ok = await verifyPassword(input.currentPassword, user.passwordHash);
        if (!ok) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Current password is incorrect." });
        }
      }

      const otpDestination = (user.otpEmail?.trim() || user.email || "").trim();
      if (!otpDestination || !getPortfolioEmailConfig().configured) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Email delivery is not configured to send a verification code.",
        });
      }

      const challengeId = crypto.randomUUID();
      const code = generateOtpCode();
      const otpHash = hashOtpCode(code, challengeId);
      const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

      await db
        .update(users)
        .set({
          pendingOtpHash: otpHash,
          pendingOtpExpiresAt: expiresAt,
          pendingOtpPurpose: "change_password",
          pendingOtpAttempts: 0,
          pendingOtpChallengeId: challengeId,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, user.id));

      const ip = cleanIpAddress(getClientIp(ctx.req));
      const uaSummary = summarizeUserAgent(
        ctx.req.headers["user-agent"] ? String(ctx.req.headers["user-agent"]) : undefined
      );

      const sent = await sendLoginOtpEmail({
        to: otpDestination,
        ownerName: user.name || "Admin",
        code,
        purpose: "change_password",
        ip,
        deviceSummary: uaSummary,
      });

      if (!sent.sent) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Unable to send verification code right now.",
        });
      }

      return {
        success: true,
        challengeId,
        maskedEmail: maskEmailAddress(otpDestination),
      };
    }),

  changePassword: adminProcedure
    .input(
      z.object({
        currentPassword: z.string().min(1, "Current password is required").max(256),
        newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
        challengeId: z.string().min(8).max(64),
        code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      const user = ctx.user!;

      if (user.passwordHash) {
        const ok = await verifyPassword(input.currentPassword, user.passwordHash);
        if (!ok) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Current password is incorrect." });
        }
      }

      if (
        !user.pendingOtpHash ||
        !user.pendingOtpExpiresAt ||
        user.pendingOtpPurpose !== "change_password" ||
        user.pendingOtpChallengeId !== input.challengeId
      ) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Verification code expired. Please request a new code." });
      }

      if (new Date(user.pendingOtpExpiresAt).getTime() < Date.now()) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Verification code expired. Please request a new code." });
      }

      if ((user.pendingOtpAttempts ?? 0) >= MAX_OTP_ATTEMPTS) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many invalid attempts. Request a new code." });
      }

      if (!verifyOtpCode(input.code, input.challengeId, user.pendingOtpHash)) {
        await db
          .update(users)
          .set({ pendingOtpAttempts: (user.pendingOtpAttempts ?? 0) + 1 })
          .where(eq(users.id, user.id));
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid verification code." });
      }

      const newHash = await hashPassword(input.newPassword);
      const nextTokenVersion = (user.tokenVersion ?? 0) + 1;
      const nowIso = new Date().toISOString();

      await Promise.all([
        db
          .update(users)
          .set({
            passwordHash: newHash,
            tokenVersion: nextTokenVersion,
            pendingOtpHash: null,
            pendingOtpExpiresAt: null,
            pendingOtpPurpose: null,
            pendingOtpAttempts: 0,
            pendingOtpChallengeId: null,
            updatedAt: nowIso,
          })
          .where(eq(users.id, user.id)),
        db
          .update(userSessions)
          .set({ status: "revoked", revokedAt: nowIso })
          .where(and(eq(userSessions.userId, user.id), eq(userSessions.status, "active"))),
      ]);

      clearSessionCache();

      await createAndIssueSession({
        db,
        user,
        req: ctx.req,
        res: ctx.res,
        tokenVersion: nextTokenVersion,
      });

      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(TRUSTED_DEVICE_COOKIE_NAME, { ...cookieOptions, maxAge: -1 });

      void createNotification({
        type: "security",
        title: "Admin Password Changed",
        subtitle: "Password updated after Email OTP confirmation",
        targetSection: "audit",
        resourceId: "auth:login",
      });

      return { success: true };
    }),

  updateTwoFactor: adminProcedure
    .input(
      z.object({
        enabled: z.boolean(),
        currentPassword: z.string().min(1, "Enter your current password to update 2FA").max(256),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      const user = ctx.user!;

      if (user.passwordHash) {
        const ok = await verifyPassword(input.currentPassword, user.passwordHash);
        if (!ok) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Current password is incorrect." });
        }
      }

      await db
        .update(users)
        .set({
          twoFactorEnabled: input.enabled,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, user.id));

      return { success: true, twoFactorEnabled: input.enabled };
    }),

  revokeSession: adminProcedure
    .input(z.object({ sessionId: z.string().min(8).max(64) }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      const user = ctx.user!;
      const currentSessionId = await getSessionIdFromRequest(ctx.req);

      await db
        .update(userSessions)
        .set({ status: "revoked", revokedAt: new Date().toISOString() })
        .where(and(eq(userSessions.id, input.sessionId), eq(userSessions.userId, user.id)));
      clearSessionCache();

      if (currentSessionId && currentSessionId === input.sessionId) {
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
        return { success: true, signedOutCurrent: true };
      }

      return { success: true, signedOutCurrent: false };
    }),

  revokeAllSessions: adminProcedure
    .input(z.object({ keepCurrentSession: z.boolean().default(true) }).optional())
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      const user = ctx.user!;
      const nextTokenVersion = (user.tokenVersion ?? 0) + 1;
      const nowIso = new Date().toISOString();
      const currentSessionId = await getSessionIdFromRequest(ctx.req);

      await db
        .update(users)
        .set({
          tokenVersion: nextTokenVersion,
          updatedAt: nowIso,
        })
        .where(eq(users.id, user.id));

      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(TRUSTED_DEVICE_COOKIE_NAME, { ...cookieOptions, maxAge: -1 });

      if (input?.keepCurrentSession !== false) {
        if (currentSessionId) {
          await db
            .update(userSessions)
            .set({ status: "revoked", revokedAt: nowIso })
            .where(
              and(
                eq(userSessions.userId, user.id),
                eq(userSessions.status, "active"),
                ne(userSessions.id, currentSessionId)
              )
            );
          const sessionToken = await createSessionToken(user.openId, {
            name: user.name || "Admin",
            expiresInMs: ADMIN_SESSION_MS,
            tokenVersion: nextTokenVersion,
            sessionId: currentSessionId,
          });
          ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ADMIN_SESSION_MS });
        } else {
          await db
            .update(userSessions)
            .set({ status: "revoked", revokedAt: nowIso })
            .where(and(eq(userSessions.userId, user.id), eq(userSessions.status, "active")));
          await createAndIssueSession({
            db,
            user,
            req: ctx.req,
            res: ctx.res,
            tokenVersion: nextTokenVersion,
          });
        }
      } else {
        await db
          .update(userSessions)
          .set({ status: "revoked", revokedAt: nowIso })
          .where(and(eq(userSessions.userId, user.id), eq(userSessions.status, "active")));
        ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      }

      clearSessionCache();
      return { success: true };
    }),
});
