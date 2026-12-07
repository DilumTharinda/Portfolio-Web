import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./services/oauth";
import { appRouter } from "./routes";
import { createContext } from "./middleware/context";
import { sdk } from "./services/sdk";
import { buildCloudinaryDeliveryUrl, MEDIA_FOLDERS, MediaFolder } from "./services/cloudinary";
import { getAuditRequestId, recordTrpcAuditEvent, shouldAuditTrpcRequest, writeAuditLog } from "./services/audit";
import cors from "cors";

const app = express();
app.set("trust proxy", 1);

// Enable CORS for client
app.use(cors({
  origin: process.env.CORS_ORIGIN?.split(",") ?? "http://localhost:5173",
  credentials: true,
}));

// Health check for Nginx/monitoring
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Configure body parser with larger size limit for file uploads
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

registerOAuthRoutes(app);

// Clean media route: /media/<folder>/<file> -> stream from Cloudinary CDN
app.get(/^\/media\/([^/]+)\/(.+)$/, async (req, res) => {
  const folder = req.params[0] as MediaFolder;
  const filePath = req.params[1];

  if (!MEDIA_FOLDERS.includes(folder) || !filePath) {
    return res.status(404).send("Media not found");
  }

  const rtParam = req.query.rt;
  const resourceType =
    rtParam === "raw" || rtParam === "video" || rtParam === "image" ? rtParam : "image";

  try {
    const targetUrl = buildCloudinaryDeliveryUrl(folder, filePath, resourceType);
    const upstream = await fetch(targetUrl);
    if (!upstream.ok) {
      return res.status(upstream.status).send("Media not found");
    }

    const contentType = upstream.headers.get("content-type");
    if (contentType) res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("Cache-Control", "public, max-age=3600");

    const buffer = Buffer.from(await upstream.arrayBuffer());
    return res.status(200).send(buffer);
  } catch (err) {
    console.error("[Media] Proxy failed:", err);
    return res.status(502).send("Media fetch failed");
  }
});

// --- Local Dev Admin Login (bypasses Manus OAuth) ---
if (process.env.NODE_ENV === "development") {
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
      const sessionToken = await sdk.createSessionToken(devOpenId, {
        name: "Local Admin",
        expiresInMs: 1000 * 60 * 60 * 24 * 365, // 1 year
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
      res.status(500).json({ error: "Dev login failed", details: String(error) });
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
