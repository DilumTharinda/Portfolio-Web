import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "./routes";
import { createContext } from "./middleware/context";
import { createSessionToken } from "./services/session";
import { buildCloudinaryDeliveryUrl, isValidMediaFolder } from "./services/cloudinary";
import {
  cleanupExpiredAuditLogs,
  getAuditRequestId,
  recordTrpcAuditEvent,
  shouldAuditTrpcRequest,
  shouldDeduplicateAuditEvent,
  writeAuditLog,
} from "./services/audit";
import cors from "cors";
import { Readable } from "node:stream";
import {
  cleanupExpiredRateLimits,
  consumeRateLimit,
  getAllowedOrigins,
  securityHeaders,
  verifyBearerSecret,
} from "./middleware/security";
import { getClientIp } from "./middleware/clientIp";
import { enforceCustomDomain, log405Responses } from "./middleware/hostGuard";

const app = express();
app.set("trust proxy", 1);

app.disable("x-powered-by");
app.use(securityHeaders);
app.use(enforceCustomDomain);
app.use(log405Responses);

// Enable CORS for client (same-origin requests are unaffected)
app.use(cors({
  origin: getAllowedOrigins(),
  credentials: true,
}));

// Health check (liveness) for Nginx/monitoring/Cloudflare re-verify
app.get("/api/health", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  return res.json({ ok: true });
});
app.all("/api/health", (_req, res) => {
  res.setHeader("Allow", "GET");
  return res.status(405).json({ ok: false, error: "Method Not Allowed" });
});

// Readiness check (verifies PostgreSQL connectivity)
app.get("/api/health/ready", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const ip = getClientIp(req);
  if (!consumeRateLimit(`health-ready:${ip}`, 30, 60_000)) {
    return res.status(429).json({ ok: false, error: "Too many requests" });
  }
  try {
    const { getDb } = await import("./models/db");
    const { sql } = await import("drizzle-orm");
    const db = await getDb();
    await db.execute(sql`SELECT 1`);
    return res.status(200).json({ ok: true, db: "connected" });
  } catch {
    return res.status(503).json({ ok: false, db: "unavailable" });
  }
});

// Scheduled cleanup endpoint for Vercel Cron (Authorization: Bearer <CRON_SECRET>)
app.get("/api/cron/cleanup", async (req, res) => {
  if (!process.env.CRON_SECRET) {
    return res.status(503).json({ ok: false, error: "CRON_SECRET not configured" });
  }
  if (!verifyBearerSecret(req.headers.authorization, process.env.CRON_SECRET)) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }
  try {
    const { getDb } = await import("./models/db");
    const { cleanupExpiredTrafficVisits } = await import("./services/trafficAnalytics");
    const db = await getDb();
    await cleanupExpiredTrafficVisits(db);
    await cleanupExpiredRateLimits(db);
    const auditCleanup = await cleanupExpiredAuditLogs(db);
    return res.status(200).json({ ok: true, auditCleanup });
  } catch (err) {
    console.error("[Cron] Cleanup failed:", err);
    return res.status(500).json({ ok: false, error: "Cleanup failed" });
  }
});

// Configure body parser with larger size limit for file uploads
// Uploads go direct to Cloudinary, so a small body limit is enough.
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ limit: "1mb", extended: true }));


// Clean media route: /media/<folder>/<file> -> stream from media storage under app domain
app.get(/^\/media\/([^/]+)\/(.+)$/, async (req, res) => {
  const ip = getClientIp(req);
  if (!consumeRateLimit(`media:${ip}`, 120, 60_000)) {
    return res.status(429).send("Too many requests");
  }

  const folder = req.params[0];
  const filePath = req.params[1];

  let decodedFilePath: string;
  try {
    decodedFilePath = decodeURIComponent(filePath);
  } catch {
    return res.status(400).send("Invalid media path");
  }

  if (
    !isValidMediaFolder(folder) ||
    !filePath ||
    filePath.includes("..") ||
    decodedFilePath.includes("..") ||
    decodedFilePath.includes("\\") ||
    decodedFilePath.includes("\0")
  ) {
    return res.status(404).send("Media not found");
  }

  const rtParam = req.query.rt;
  const resourceType =
    rtParam === "raw" || rtParam === "video" || rtParam === "image" ? rtParam : "image";
  const wantsPreview = req.query.preview === "1";

  try {
    const targetUrl = buildCloudinaryDeliveryUrl(folder, filePath, resourceType, wantsPreview);
    const upstream = await fetch(targetUrl, { signal: AbortSignal.timeout(10_000) });
    if (!upstream.ok) {
      return res.status(upstream.status).send("Media not found");
    }

    const contentType = upstream.headers.get("content-type");
    if (contentType) res.setHeader("Content-Type", contentType);
    const ct = (contentType ?? "").toLowerCase();
    const inlineOk = ct.startsWith("image/") || ct.startsWith("video/") || ct.startsWith("application/pdf");
    res.setHeader("X-Content-Type-Options", "nosniff");
    // Neutralise scripts in SVG/other active content served from our origin.
    if (!ct.startsWith("application/pdf")) {
      res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox");
    }
    res.setHeader("Content-Disposition", inlineOk ? "inline" : "attachment");
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400");
    const len = upstream.headers.get("content-length");
    if (len) res.setHeader("Content-Length", len);

    if (!upstream.body) return res.status(502).send("Media fetch failed");

    // Log intentional CV downloads once (ignore PDF viewer follow-up byte-range requests)
    if (folder === "cv") {
      const rangeHeader = req.headers.range;
      const isInitialRequest = !rangeHeader || rangeHeader.startsWith("bytes=0-");
      const ip = getClientIp(req);
      if (isInitialRequest && !shouldDeduplicateAuditEvent(`cv:${ip}:${filePath}`, 15_000)) {
        void writeAuditLog({
          req,
          requestId: getAuditRequestId(req),
          actorType: "anonymous",
          action: "cv.downloaded",
          category: "access",
          severity: "normal",
          outcome: "success",
          resourceType: "cv",
          resourceId: filePath.slice(-128),
        });
      }
    }

    res.status(200);
    Readable.fromWeb(upstream.body as import("node:stream/web").ReadableStream).on("error", () => res.destroy()).pipe(res);
    return;
  } catch (err) {
    console.error("[Media] Proxy failed:", err);
    return res.status(502).send("Media fetch failed");
  }
});

// --- Local Dev Admin Login (opt-in via ENABLE_DEV_LOGIN=true) ---
if (
  process.env.NODE_ENV === "development" &&
  process.env.ENABLE_DEV_LOGIN === "true" &&
  process.env.VERCEL !== "1"
) {
  app.get("/api/dev-login", async (req, res) => {
    const requestId = getAuditRequestId(req);
    try {
      const { getUserByOpenId, upsertUser } = await import("./models/User");
      const devOpenId = "dev-admin-local";

      // Ensure the dev admin user exists in the database
      await upsertUser({
        openId: devOpenId,
        name: "Local Admin",
        email: "admin@localhost",
        loginMethod: "dev",
        role: "admin",
        lastSignedIn: new Date().toISOString(),
      });
      const actor = await getUserByOpenId(devOpenId);

      // Create a session token
      const sessionToken = await createSessionToken(devOpenId, {
        name: "Local Admin",
        expiresInMs: 1000 * 60 * 60 * 24 * 365, // 1 year
        tokenVersion: actor?.tokenVersion ?? 0,
      });

      // Set the session cookie
      res.cookie("app_session_id", sessionToken, {
        httpOnly: true,
        path: "/",
        sameSite: "lax",
        secure: false,
        maxAge: 1000 * 60 * 60 * 24 * 365,
      });

      await writeAuditLog({
        req,
        requestId,
        user: actor,
        action: "authentication.dev_login_succeeded",
        category: "authentication",
        outcome: "success",
        resourceType: "session",
      });
      console.log("[Dev] Admin session created for dev-admin-local");
      res.redirect(302, "/admin");
    } catch (error) {
      await writeAuditLog({
        req,
        requestId,
        action: "authentication.dev_login_failed",
        category: "authentication",
        severity: "warning",
        outcome: "failure",
        resourceType: "session",
        details: { reason: "dev_login_error" },
      });
      console.error("[Dev] Dev login failed:", error);
      res.status(500).json({ error: "Dev login failed" });
    }
  });
  console.log("[Dev] Dev login available at /api/dev-login");
}

// tRPC API
app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext,
    onError: async ({ ctx, path, type, input, error }) => {
      if (!path || !shouldAuditTrpcRequest(path, type)) return;
      await recordTrpcAuditEvent({
        path,
        input,
        outcome: "failure",
        isRead: type === "query",
        errorCode: error.code,
        context: {
          req: ctx?.req,
          requestId: ctx?.requestId,
          user: ctx?.user,
        },
      }).catch(auditError => {
        console.error("[Audit] Failed to record tRPC error", { path, error: auditError });
      });
    },
  })
);

// Only listen locally — Vercel provides its own HTTP layer
if (process.env.VERCEL !== "1") {
  const port = parseInt(process.env.PORT || "3001");
  app.listen(port, () => console.log(`Server running on http://localhost:${port}/`));
}

export default app;
