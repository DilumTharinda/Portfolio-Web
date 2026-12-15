import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { lt } from "drizzle-orm";
import type { Request } from "express";
import { trafficVisits } from "../../../drizzle/schema";
import { getDb } from "../models/db";

export const TRAFFIC_RETENTION_DAYS = 90;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 120;
const MAX_RATE_LIMIT_ENTRIES = 20_000;
const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

const searchEngines: Record<string, string> = {
  "google.com": "Google",
  "google.co.uk": "Google",
  "google.ca": "Google",
  "google.co.in": "Google",
  "google.de": "Google",
  "google.co.jp": "Google",
  "bing.com": "Bing",
  "duckduckgo.com": "DuckDuckGo",
  "search.yahoo.com": "Yahoo",
  "yandex.com": "Yandex",
  "yandex.ru": "Yandex",
  "baidu.com": "Baidu",
};

const socialNetworks: Record<string, string> = {
  "facebook.com": "Facebook",
  "instagram.com": "Instagram",
  "linkedin.com": "LinkedIn",
  "x.com": "X",
  "twitter.com": "X",
  "reddit.com": "Reddit",
  "youtube.com": "YouTube",
  "tiktok.com": "TikTok",
  "pinterest.com": "Pinterest",
  "whatsapp.com": "WhatsApp",
};

type TrafficAttributionInput = {
  referrerHost?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
};

type RateLimitWindow = {
  startedAt: number;
  count: number;
};

const rateLimitWindows = new Map<string, RateLimitWindow>();
let lastRetentionCleanupAt = 0;

function cleanLabel(value: string | undefined) {
  const cleaned = value
  // eslint-disable-next-line no-control-regex
    ?.replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted]")
    .replace(/https?:\/\/\S+/gi, "[redacted]")
    .trim()
    .slice(0, 100);
  return cleaned || null;
}

function isHostOrSubdomain(host: string, domain: string) {
  return host === domain || host.endsWith(`.${domain}`);
}

export function classifyTrafficSource(input: TrafficAttributionInput) {
  const referrerHost = input.referrerHost?.trim().toLowerCase().replace(/^www\./, "");
  const utmSource = cleanLabel(input.utmSource);
  const utmMedium = cleanLabel(input.utmMedium)?.toLowerCase() ?? null;
  const campaignName = cleanLabel(input.utmCampaign);

  if (utmMedium === "email") {
    return {
      category: "email" as const,
      sourceName: utmSource ?? "Email",
      campaignSource: utmSource,
      campaignMedium: utmMedium,
      campaignName,
    };
  }

  if (utmSource || utmMedium || campaignName) {
    return {
      category: "campaign" as const,
      sourceName: utmSource ?? "Campaign",
      campaignSource: utmSource,
      campaignMedium: utmMedium,
      campaignName,
    };
  }

  if (referrerHost) {
    const searchEngine = Object.entries(searchEngines)
      .find(([domain]) => isHostOrSubdomain(referrerHost, domain));
    if (searchEngine) {
      return {
        category: "search" as const,
        sourceName: searchEngine[1],
        campaignSource: null,
        campaignMedium: null,
        campaignName: null,
      };
    }

    const socialNetwork = Object.entries(socialNetworks)
      .find(([domain]) => isHostOrSubdomain(referrerHost, domain));
    if (socialNetwork) {
      return {
        category: "social" as const,
        sourceName: socialNetwork[1],
        campaignSource: null,
        campaignMedium: null,
        campaignName: null,
      };
    }

    if (/^(?:localhost|127(?:\.\d{1,3}){3}|\[?::1\]?)$/.test(referrerHost)) {
      return {
        category: "unknown" as const,
        sourceName: "Unknown",
        campaignSource: null,
        campaignMedium: null,
        campaignName: null,
      };
    }

    return {
      category: "referral" as const,
      sourceName: referrerHost.slice(0, 128),
      campaignSource: null,
      campaignMedium: null,
      campaignName: null,
    };
  }

  return {
    category: "direct" as const,
    sourceName: "Direct",
    campaignSource: null,
    campaignMedium: null,
    campaignName: null,
  };
}

export function consumeTrafficRateLimit(key: string, now = Date.now()) {
  const hashedKey = createHash("sha256").update(key).digest("hex");
  const current = rateLimitWindows.get(hashedKey);

  if (!current || now - current.startedAt >= RATE_LIMIT_WINDOW_MS) {
    rateLimitWindows.set(hashedKey, { startedAt: now, count: 1 });
    if (rateLimitWindows.size > MAX_RATE_LIMIT_ENTRIES) {
      rateLimitWindows.forEach((window, entryKey) => {
        if (now - window.startedAt >= RATE_LIMIT_WINDOW_MS) rateLimitWindows.delete(entryKey);
      });
      while (rateLimitWindows.size > MAX_RATE_LIMIT_ENTRIES) {
        const oldestKey = rateLimitWindows.keys().next().value;
        if (!oldestKey) break;
        rateLimitWindows.delete(oldestKey);
      }
    }
    return true;
  }

  if (current.count >= RATE_LIMIT_MAX_REQUESTS) return false;
  current.count += 1;
  return true;
}

export async function recordTrafficVisit(input: TrafficAttributionInput & {
  requestKey: string;
  landingPage: string;
}) {
  const db = await getDb();
  await cleanupExpiredTrafficVisits(db);

  const attribution = classifyTrafficSource(input);
  await db.insert(trafficVisits).values({
    requestKey: input.requestKey,
    sourceCategory: attribution.category,
    sourceName: attribution.sourceName,
    campaignSource: attribution.campaignSource,
    campaignMedium: attribution.campaignMedium,
    campaignName: attribution.campaignName,
    landingPage: input.landingPage,
  }).onConflictDoNothing({ target: trafficVisits.requestKey });
}

export async function cleanupExpiredTrafficVisits(
  db: Awaited<ReturnType<typeof getDb>>,
  now = Date.now(),
) {
  if (now - lastRetentionCleanupAt < CLEANUP_INTERVAL_MS) return;
  const retentionCutoff = new Date(now - TRAFFIC_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await db.delete(trafficVisits).where(lt(trafficVisits.occurredAt, retentionCutoff));
  lastRetentionCleanupAt = now;
}

import { getClientIp } from "../middleware/clientIp";

export function getTrafficRateLimitKey(req: Request) {
  return getClientIp(req);
}

export function assertTrafficRateLimit(req: Request) {
  if (!consumeTrafficRateLimit(getTrafficRateLimitKey(req))) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many analytics events. Please try again later.",
    });
  }
}

export function getTrafficDateFilter(days: number) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start.toISOString();
}
