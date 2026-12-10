import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "../middleware/cookies";
import { publicProcedure, router } from "../middleware/auth";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getUserByOpenId, incrementUserTokenVersion, upsertUser } from "../models/User";
import { createSessionToken } from "../services/session";
import { assertRateLimit, resetRateLimit, verifyAdminPassword } from "../middleware/security";
import { createNotification } from "../services/notifications";

const ADMIN_SESSION_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const LOGIN_LIMIT = { name: "admin-login", max: 5, windowMs: 15 * 60 * 1000 };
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

export const authRouter = router({
  me: publicProcedure.query(opts => opts.ctx.user),
  logout: publicProcedure.mutation(async ({ ctx }) => {
    if (ctx.user?.openId) {
      await incrementUserTokenVersion(ctx.user.openId).catch(() => {});
    }
    const cookieOptions = getSessionCookieOptions(ctx.req);
    ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
    return { success: true } as const;
  }),
  loginWithPassword: publicProcedure
    .input(z.object({ password: z.string().min(1).max(256) }))
    .mutation(async ({ input, ctx }) => {
      assertRateLimit(ctx.req, LOGIN_LIMIT.name, LOGIN_LIMIT.max, LOGIN_LIMIT.windowMs);
      if (!verifyAdminPassword(input.password)) {
        const ip = ctx.req.ip || ctx.req.socket?.remoteAddress || "unknown IP";
        void createNotification({
          type: "security",
          title: "Failed Admin Login Attempt",
          subtitle: `Blocked login from ${ip}`,
          body: "An invalid password was submitted to the Admin Panel login.",
          targetSection: "audit",
          resourceId: "auth:failed",
        });
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid password" });
      }
      resetRateLimit(ctx.req, LOGIN_LIMIT.name);
      
      // Ensure admin user exists in DB
      let user = await getUserByOpenId("dev-admin-local");
      if (!user) {
        await upsertUser({
          openId: "dev-admin-local",
          name: "Admin",
          email: "admin@local",
          loginMethod: "password",
          role: "admin",
          lastSignedIn: new Date().toISOString()
        });
        user = await getUserByOpenId("dev-admin-local");
      }
      
      // Mint session
      const sessionToken = await createSessionToken("dev-admin-local", {
        name: "Admin",
        expiresInMs: ADMIN_SESSION_MS,
        tokenVersion: user?.tokenVersion ?? 0,
      });
      
      // Set cookie
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ADMIN_SESSION_MS });

      const ip = ctx.req.ip || ctx.req.socket?.remoteAddress || "unknown IP";
      const uaSummary = summarizeUserAgent(
        ctx.req.headers["user-agent"] ? String(ctx.req.headers["user-agent"]) : undefined
      );
      void createNotification({
        type: "security",
        title: "Security Alert: Owner Session",
        subtitle: `New admin sign-in from ${ip}`,
        body: `${uaSummary} (${ip})`,
        targetSection: "audit",
        resourceId: "auth:login",
      });

      return { success: true };
    }),
});
