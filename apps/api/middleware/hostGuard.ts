import type { NextFunction, Request, Response } from "express";

function hostFromUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Hostnames that may reach the API when ENFORCE_CUSTOM_DOMAIN=true (apex + www variants). */
export function getAllowedHosts(): Set<string> {
  const hosts = new Set<string>();
  const sources = [
    process.env.PORTFOLIO_SITE_URL,
    ...(process.env.CORS_ORIGIN ?? "").split(","),
    ...(process.env.ALLOWED_HOSTS ?? "").split(",").map(h => (h.includes("://") ? h : `https://${h}`)),
  ];
  for (const source of sources) {
    const host = hostFromUrl(source);
    if (!host) continue;
    hosts.add(host);
    hosts.add(host.startsWith("www.") ? host.slice(4) : `www.${host}`);
  }
  hosts.add("localhost");
  hosts.add("127.0.0.1");
  return hosts;
}

const ALWAYS_ALLOWED_PREFIXES = ["/api/cron/", "/api/health"];

/**
 * Optional lock (ENFORCE_CUSTOM_DOMAIN=true): requests that bypass Cloudflare by calling the
 * *.vercel.app hostname directly are rejected. Vercel Cron and health checks stay allowed.
 */
export function enforceCustomDomain(req: Request, res: Response, next: NextFunction) {
  if (process.env.ENFORCE_CUSTOM_DOMAIN !== "true") return next();
  if (ALWAYS_ALLOWED_PREFIXES.some(prefix => req.path.startsWith(prefix))) return next();

  const host = (req.headers.host ?? "").split(":")[0].toLowerCase();
  if (host && getAllowedHosts().has(host)) return next();

  return res.status(403).json({ ok: false, error: "Forbidden host" });
}

/** Logs 405 responses with the details needed to diagnose Cloudflare / redirect issues. */
export function log405Responses(req: Request, res: Response, next: NextFunction) {
  res.on("finish", () => {
    if (res.statusCode !== 405) return;
    console.warn("[HTTP 405]", {
      method: req.method,
      path: req.path,
      host: req.headers.host,
      cfRay: req.headers["cf-ray"],
      cfMitigated: req.headers["cf-mitigated"],
      xForwardedProto: req.headers["x-forwarded-proto"],
      referer: req.headers.referer,
    });
  });
  next();
}
