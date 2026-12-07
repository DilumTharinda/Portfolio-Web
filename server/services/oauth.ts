import { COOKIE_NAME, ONE_YEAR_MS, OAUTH_STATE_COOKIE, decodeOAuthState } from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import type { Express, Request, Response } from "express";
import { getUserByOpenId, upsertUser } from "../models/User";
import { getSessionCookieOptions } from "../middleware/cookies";
import { sdk } from "./sdk";
import { getAuditRequestId, writeAuditLog } from "./audit";

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

export function registerOAuthRoutes(app: Express) {
  app.get("/api/oauth/callback", async (req: Request, res: Response) => {
    const requestId = getAuditRequestId(req);
    const recordFailure = (reason: string, severity: "warning" | "dangerous" = "warning") =>
      writeAuditLog({
        req,
        requestId,
        action: "authentication.oauth_login_failed",
        category: "authentication",
        severity,
        outcome: "failure",
        resourceType: "session",
        details: { reason },
      });
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");

    if (!code || !state) {
      await recordFailure("missing_callback_parameters");
      res.status(400).json({ error: "code and state are required" });
      return;
    }

    // CSRF guard: the nonce in `state` must match the one-time cookie that
    // startLogin set in the browser that began this login. An attacker can
    // forge `state`, but cannot plant this cookie in the victim's browser.
    const { nonce } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce) {
      await recordFailure("invalid_oauth_state", "dangerous");
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "none" });

    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);

      if (!userInfo.openId) {
        await recordFailure("missing_user_identifier");
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }

      await upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: new Date().toISOString(),
      });
      const actor = await getUserByOpenId(userInfo.openId);

      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS,
      });

      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });

      await writeAuditLog({
        req,
        requestId,
        user: actor,
        action: "authentication.oauth_login_succeeded",
        category: "authentication",
        outcome: "success",
        resourceType: "session",
      });
      res.redirect(302, "/");
    } catch (error) {
      await recordFailure("oauth_callback_error");
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}
