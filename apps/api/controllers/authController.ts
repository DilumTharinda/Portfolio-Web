import crypto from "node:crypto";
import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { users, type User } from "../../../drizzle/schema";
import { getSessionCookieOptions } from "../middleware/cookies";
import { adminProcedure, publicProcedure, router } from "../middleware/auth";
import { assertRateLimit, resetRateLimit } from "../middleware/security";
import { getDb } from "../models/db";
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
  createSessionToken,
  createTrustedDeviceToken,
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

export const authRouter = router({
  me: publicProcedure.query(opts => toSafeUser(opts.ctx.user)),

  getAuthState: publicProcedure.query(async () => {
    const db = await getDb();
    const [admin] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, "admin"), isNotNull(users.passwordHash)))
      .limit(1);
    return {
      needsSetup: !admin,
      emailConfigured: getPortfolioEmailConfig().configured,
    };
  }),

  setupFirstAdmin: publicProcedure
    .input(
      z.object({
        name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
        email: z.string().trim().email("Enter a valid email address").max(320),
        password: z.string().min(8, "Password must be at least 8 characters").max(128),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.role, "admin"), isNotNull(users.passwordHash)))
        .limit(1);

      if (existing) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "An owner admin account is already configured. Please sign in.",
        });
      }

      const normalizedEmail = input.email.toLowerCase();
      const passwordHash = await hashPassword(input.password);
      const nowIso = new Date().toISOString();

      // Upgrade any legacy passwordless admin row if present, otherwise create a fresh Owner row
      const [legacyAdmin] = await db
        .select()
        .from(users)
        .where(eq(users.role, "admin"))
        .limit(1);

      let adminUser: User;
      if (legacyAdmin) {
        const [updated] = await db
          .update(users)
          .set({
            name: input.name,
            email: normalizedEmail,
            passwordHash,
            twoFactorEnabled: true,
            loginMethod: "password",
            failedLoginAttempts: 0,
            lockedUntil: null,
            updatedAt: nowIso,
            lastSignedIn: nowIso,
          })
          .where(eq(users.id, legacyAdmin.id))
          .returning();
        adminUser = updated;
      } else {
        const openId = `owner-${crypto.randomUUID().slice(0, 12)}`;
        const [created] = await db
          .insert(users)
          .values({
            openId,
            name: input.name,
            email: normalizedEmail,
            passwordHash,
            twoFactorEnabled: true,
            loginMethod: "password",
            role: "admin",
            tokenVersion: 0,
            createdAt: nowIso,
            updatedAt: nowIso,
            lastSignedIn: nowIso,
          })
          .returning();
        adminUser = created;
      }

      const sessionToken = await createSessionToken(adminUser.openId, {
        name: adminUser.name || "Admin",
        expiresInMs: ADMIN_SESSION_MS,
        tokenVersion: adminUser.tokenVersion ?? 0,
      });

      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ADMIN_SESSION_MS });

      return {
        success: true,
        user: toSafeUser(adminUser),
      };
    }),

  logout: publicProcedure.mutation(({ ctx }) => {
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
      assertRateLimit(ctx.req, LOGIN_LIMIT.name, LOGIN_LIMIT.max, LOGIN_LIMIT.windowMs);
      const db = await getDb();
      const normalizedEmail = input.email.toLowerCase();
      const ip = ctx.req.ip || ctx.req.socket?.remoteAddress || "unknown IP";
      const uaSummary = summarizeUserAgent(
        ctx.req.headers["user-agent"] ? String(ctx.req.headers["user-agent"]) : undefined
      );

      const [admin] = await db
        .select()
        .from(users)
        .where(and(eq(users.role, "admin"), sql`LOWER(${users.email}) = ${normalizedEmail}`))
        .limit(1);

      if (!admin || !admin.passwordHash) {
        void createNotification({
          type: "security",
          title: "Failed Admin Login Attempt",
          subtitle: `Blocked login for ${normalizedEmail} from ${ip}`,
          body: `${uaSummary} (${ip})`,
          targetSection: "audit",
          resourceId: "auth:failed",
        });
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email or password" });
      }

      // Check temporary account lockout
      if (admin.lockedUntil && new Date(admin.lockedUntil).getTime() > Date.now()) {
        const minsLeft = Math.max(1, Math.ceil((new Date(admin.lockedUntil).getTime() - Date.now()) / 60_000));
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `Account temporarily locked due to repeated failed attempts. Try again in ${minsLeft} minute${minsLeft === 1 ? "" : "s"}.`,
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
            ? "Too many failed attempts. Account locked for 15 minutes."
            : "Invalid email or password",
        });
      }

      resetRateLimit(ctx.req, LOGIN_LIMIT.name);

      // Determine whether Email OTP 2FA is required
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
            message: sent.error || "Could not send verification email. Check your SMTP settings.",
          });
        }

        return {
          status: "otp_required" as const,
          challengeId,
          maskedEmail: maskEmailAddress(otpDestination),
        };
      }

      // Trusted device or 2FA disabled -> mint session immediately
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

      const sessionToken = await createSessionToken(updatedAdmin.openId, {
        name: updatedAdmin.name || "Admin",
        expiresInMs: ADMIN_SESSION_MS,
        tokenVersion: updatedAdmin.tokenVersion ?? 0,
      });

      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ADMIN_SESSION_MS });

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
      assertRateLimit(ctx.req, OTP_VERIFY_LIMIT.name, OTP_VERIFY_LIMIT.max, OTP_VERIFY_LIMIT.windowMs);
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
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Verification session expired. Please sign in again." });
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
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many invalid codes. Please sign in again." });
      }

      const valid = verifyOtpCode(input.code, input.challengeId, admin.pendingOtpHash);
      if (!valid) {
        await db
          .update(users)
          .set({ pendingOtpAttempts: (admin.pendingOtpAttempts ?? 0) + 1 })
          .where(eq(users.id, admin.id));
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid verification code. Please try again." });
      }

      resetRateLimit(ctx.req, OTP_VERIFY_LIMIT.name);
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

      const sessionToken = await createSessionToken(updatedAdmin.openId, {
        name: updatedAdmin.name || "Admin",
        expiresInMs: ADMIN_SESSION_MS,
        tokenVersion: updatedAdmin.tokenVersion ?? 0,
      });

      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ADMIN_SESSION_MS });

      if (input.trustDevice) {
        const trustedToken = await createTrustedDeviceToken(updatedAdmin.openId, updatedAdmin.tokenVersion ?? 0);
        ctx.res.cookie(TRUSTED_DEVICE_COOKIE_NAME, trustedToken, {
          ...cookieOptions,
          maxAge: SEVEN_DAYS_MS,
        });
      }

      const ip = ctx.req.ip || ctx.req.socket?.remoteAddress || "unknown IP";
      const uaSummary = summarizeUserAgent(
        ctx.req.headers["user-agent"] ? String(ctx.req.headers["user-agent"]) : undefined
      );
      void createNotification({
        type: "security",
        title: "Security Alert: Owner Session",
        subtitle: `Verified 2FA sign-in from ${ip}`,
        body: `${uaSummary} (${ip})`,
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
      assertRateLimit(ctx.req, OTP_RESEND_LIMIT.name, OTP_RESEND_LIMIT.max, OTP_RESEND_LIMIT.windowMs);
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

      const otpDestination = (admin.otpEmail?.trim() || admin.email || "").trim();
      if (!otpDestination) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "No email configured for OTP delivery." });
      }

      const code = generateOtpCode();
      const otpHash = hashOtpCode(code, input.challengeId);
      const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

      await db
        .update(users)
        .set({
          pendingOtpHash: otpHash,
          pendingOtpExpiresAt: expiresAt,
          pendingOtpAttempts: 0,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, admin.id));

      const ip = ctx.req.ip || ctx.req.socket?.remoteAddress || "unknown IP";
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
          message: sent.error || "Could not resend verification email.",
        });
      }

      return {
        success: true,
        maskedEmail: maskEmailAddress(otpDestination),
      };
    }),

  requestPasswordReset: publicProcedure
    .input(z.object({ email: z.string().trim().email("Enter a valid email address").max(320) }))
    .mutation(async ({ input, ctx }) => {
      assertRateLimit(ctx.req, RESET_LIMIT.name, RESET_LIMIT.max, RESET_LIMIT.windowMs);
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

          const ip = ctx.req.ip || ctx.req.socket?.remoteAddress || "unknown IP";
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

      // Always return generic success to avoid email enumeration
      return {
        success: true,
        message: "If an owner account matches that email, a 6-digit reset code has been sent.",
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
      assertRateLimit(ctx.req, RESET_LIMIT.name, RESET_LIMIT.max, RESET_LIMIT.windowMs);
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

      await db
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
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, admin.id));

      void createNotification({
        type: "security",
        title: "Admin Password Reset Completed",
        subtitle: `All previous sessions were signed out`,
        targetSection: "audit",
        resourceId: "auth:login",
      });

      return { success: true };
    }),

  // --- ADMIN ACCOUNT & SECURITY MANAGEMENT ---

  getAccountSecurity: adminProcedure.query(async ({ ctx }) => {
    const user = ctx.user!;
    const hasTrustedDevice = await verifyTrustedDeviceCookie(ctx.req, user.openId, user.tokenVersion ?? 0);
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
    };
  }),

  updateAccountDetails: adminProcedure
    .input(
      z.object({
        name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
        email: z.string().trim().email("Enter a valid login email").max(320),
        otpEmail: z.union([z.string().trim().email("Enter a valid OTP email").max(320), z.literal("")]),
        currentPassword: z.string().max(256).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      const user = ctx.user!;
      const normalizedEmail = input.email.toLowerCase();
      const normalizedOtpEmail = input.otpEmail ? input.otpEmail.toLowerCase() : null;
      const emailChanged = normalizedEmail !== (user.email || "").toLowerCase();

      if (emailChanged && user.passwordHash) {
        if (!input.currentPassword) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Enter your current password to change your login email." });
        }
        const ok = await verifyPassword(input.currentPassword, user.passwordHash);
        if (!ok) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Current password is incorrect." });
        }
      }

      const [updated] = await db
        .update(users)
        .set({
          name: input.name,
          email: normalizedEmail,
          otpEmail: normalizedOtpEmail,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, user.id))
        .returning();

      return { success: true, user: toSafeUser(updated) };
    }),

  changePassword: adminProcedure
    .input(
      z.object({
        currentPassword: z.string().min(1, "Current password is required").max(256),
        newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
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

      const newHash = await hashPassword(input.newPassword);
      const nextTokenVersion = (user.tokenVersion ?? 0) + 1;

      await db
        .update(users)
        .set({
          passwordHash: newHash,
          tokenVersion: nextTokenVersion,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, user.id));

      // Re-mint current session so the owner stays logged in while all other devices are revoked
      const sessionToken = await createSessionToken(user.openId, {
        name: user.name || "Admin",
        expiresInMs: ADMIN_SESSION_MS,
        tokenVersion: nextTokenVersion,
      });
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ADMIN_SESSION_MS });
      ctx.res.clearCookie(TRUSTED_DEVICE_COOKIE_NAME, { ...cookieOptions, maxAge: -1 });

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

  revokeAllSessions: adminProcedure
    .input(z.object({ keepCurrentSession: z.boolean().default(true) }).optional())
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      const user = ctx.user!;
      const nextTokenVersion = (user.tokenVersion ?? 0) + 1;

      await db
        .update(users)
        .set({
          tokenVersion: nextTokenVersion,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, user.id));

      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(TRUSTED_DEVICE_COOKIE_NAME, { ...cookieOptions, maxAge: -1 });

      if (input?.keepCurrentSession !== false) {
        const sessionToken = await createSessionToken(user.openId, {
          name: user.name || "Admin",
          expiresInMs: ADMIN_SESSION_MS,
          tokenVersion: nextTokenVersion,
        });
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ADMIN_SESSION_MS });
      } else {
        ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      }

      return { success: true };
    }),
});
