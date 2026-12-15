import type { Request } from "express";
import { randomUUID } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import geoip from "geoip-lite";
import {
  appSettings,
  auditLogs,
  blogComments,
  blogPosts,
  certificates,
  contactMessages,
  experiences,
  profileSettings,
  projects,
  type User,
} from "../../../drizzle/schema";
import { getDb } from "../models/db";
import { getClientIp } from "../middleware/clientIp";

export const AUDIT_CATEGORIES = [
  "authentication",
  "content",
  "media",
  "messages",
  "backups",
  "access",
  "system",
] as const;
export const AUDIT_SEVERITIES = ["normal", "warning", "dangerous"] as const;
export const AUDIT_OUTCOMES = ["success", "failure"] as const;
export const AUDIT_RETENTION_POLICIES = ["3m", "6m", "1y", "never"] as const;

export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];
export type AuditSeverity = (typeof AUDIT_SEVERITIES)[number];
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];
export type AuditActorType = "authenticated" | "anonymous" | "system";
export type AuditRetentionPolicy = (typeof AUDIT_RETENTION_POLICIES)[number];

const AUDIT_RETENTION_KEY = "audit_log_retention";
const recentAuditEvents = new Map<string, number>();

/** Returns true if an identical event was already recorded within windowMs. */
export function shouldDeduplicateAuditEvent(key: string, windowMs = 15_000, now = Date.now()): boolean {
  if (recentAuditEvents.size > 5_000) {
    recentAuditEvents.forEach((expiresAt, k) => {
      if (expiresAt <= now) recentAuditEvents.delete(k);
    });
  }
  const expiresAt = recentAuditEvents.get(key);
  if (expiresAt && expiresAt > now) return true;
  recentAuditEvents.set(key, now + windowMs);
  return false;
}

export function getAuditRetentionCutoff(policy: AuditRetentionPolicy, now = new Date()): Date | null {
  if (policy === "never") return null;
  const cutoff = new Date(now.getTime());
  const months = policy === "3m" ? 3 : policy === "6m" ? 6 : 12;
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  return cutoff;
}

export async function getAuditRetentionPolicy(dbArg?: Awaited<ReturnType<typeof getDb>>): Promise<AuditRetentionPolicy> {
  const db = dbArg ?? await getDb();
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, AUDIT_RETENTION_KEY))
    .limit(1);
  if (row && (AUDIT_RETENTION_POLICIES as readonly string[]).includes(row.value)) {
    return row.value as AuditRetentionPolicy;
  }
  return "never";
}

export async function setAuditRetentionPolicy(
  policy: AuditRetentionPolicy,
  dbArg?: Awaited<ReturnType<typeof getDb>>,
): Promise<AuditRetentionPolicy> {
  const db = dbArg ?? await getDb();
  const now = new Date().toISOString();
  await db
    .insert(appSettings)
    .values({ key: AUDIT_RETENTION_KEY, value: policy, updatedAt: now })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: policy, updatedAt: now },
    });
  return policy;
}

export async function cleanupExpiredAuditLogs(
  dbArg?: Awaited<ReturnType<typeof getDb>>,
): Promise<{ policy: AuditRetentionPolicy; deletedCount: number }> {
  const db = dbArg ?? await getDb();
  const policy = await getAuditRetentionPolicy(db);
  const cutoff = getAuditRetentionCutoff(policy);
  if (!cutoff) return { policy, deletedCount: 0 };

  const deleted = await db
    .delete(auditLogs)
    .where(lt(auditLogs.occurredAt, cutoff.toISOString()))
    .returning({ id: auditLogs.id });

  if (deleted.length > 0) {
    await writeAuditLog({
      actorType: "system",
      actorName: "Retention Policy",
      action: "audit_log.retention_cleanup",
      category: "system",
      severity: "normal",
      outcome: "success",
      resourceType: "audit_log",
      details: {
        policy,
        cutoff: cutoff.toISOString(),
        deletedCount: deleted.length,
      },
    });
  }

  return { policy, deletedCount: deleted.length };
}

/** Computes only the keys whose values actually changed between beforeData and afterData. */
export function computeChangedFields(
  beforeData: Record<string, unknown> | null | undefined,
  afterData: Record<string, unknown> | null | undefined,
  fallbackKeys: string[] = [],
): string[] | null {
  if (beforeData && afterData) {
    const keys = Array.from(new Set([...Object.keys(beforeData), ...Object.keys(afterData)]));
    const changed = keys.filter(key => {
      if (key === "updatedAt" || key === "createdAt") return false;
      return JSON.stringify(beforeData[key] ?? null) !== JSON.stringify(afterData[key] ?? null);
    });
    return changed;
  }
  return fallbackKeys.length > 0 ? fallbackKeys : null;
}

export type AuditRequestContext = {
  req?: Request;
  requestId?: string;
  user?: User | null;
};

export type AuditEventInput = AuditRequestContext & {
  action: string;
  category: AuditCategory;
  severity?: AuditSeverity;
  outcome: AuditOutcome;
  resourceType?: string;
  resourceId?: string | number | null;
  changedFields?: string[];
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
  details?: Record<string, unknown>;
  actorType?: AuditActorType;
  actorIdentifier?: string;
  actorName?: string;
  actorRole?: string;
};

const SECRET_KEY = /password|token|secret|signature|cookie|authorization|api.?key|access.?key/i;
const REQUEST_ID_PATTERN = /^[a-zA-Z0-9._:-]{1,128}$/;

export function getAuditRequestId(req?: Request) {
  const suppliedId = req?.header?.("x-request-id");
  return suppliedId && REQUEST_ID_PATTERN.test(suppliedId) ? suppliedId : randomUUID();
}

export function shouldAuditTrpcRequest(path: string, type: string) {
  // Never audit automatic background read queries (e.g. Home page initial load or Admin list refetches)
  // or telemetry/self-auditing endpoints. Intentional visitor reads (CV download, project/blog modal opens)
  // are logged explicitly with deduplication instead.
  if (type !== "mutation") return false;
  if (
    path === "portfolio.recordTrafficVisit" ||
    path === "portfolio.recordContentOpen"
  ) {
    return false;
  }
  return true;
}

export function sanitizeAuditValue(
  value: unknown,
  depth = 0,
  redactContactMessage = false,
): unknown {
  if (depth > 6) return "[truncated]";
  if (typeof value === "string") return value.length > 5000 ? `${value.slice(0, 5000)}[truncated]` : value;
  if (value === null || typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    return value.slice(0, 100).map(item => sanitizeAuditValue(item, depth + 1, redactContactMessage));
  }
  if (typeof value !== "object") return String(value);

  const clean: Record<string, unknown> = {};
  for (const [key, nestedValue] of Object.entries(value)) {
    if (SECRET_KEY.test(key)) continue;
    if (key.toLowerCase() === "email") continue;
    if (redactContactMessage && key.toLowerCase() === "message") continue;
    if (/url$/i.test(key) && typeof nestedValue === "string") {
      clean[key] = stripUrlQuery(nestedValue);
      continue;
    }
    clean[key] = sanitizeAuditValue(nestedValue, depth + 1, redactContactMessage);
  }
  return clean;
}

function stripUrlQuery(value: string) {
  try {
    const url = new URL(value, "https://audit.invalid");
    if (url.protocol !== "http:" && url.protocol !== "https:") return "[redacted]";
    return `${url.origin === "https://audit.invalid" ? "" : url.origin}${url.pathname}`;
  } catch {
    return "[redacted]";
  }
}

function extractHeader(req: Request | undefined, name: string): string | undefined {
  if (!req) return undefined;
  const fromGet = req.get?.(name);
  if (typeof fromGet === "string" && fromGet.trim()) return fromGet.trim();
  const raw = req.headers?.[name.toLowerCase()];
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  if (Array.isArray(raw) && raw[0]?.trim()) return raw[0].trim();
  return undefined;
}

function buildEnrichedUserAgent(req?: Request): string | null {
  const ua = extractHeader(req, "user-agent");
  if (!ua) return null;

  // Chromium browsers (Brave, Edge, Opera, Vivaldi) often mask their brand in User-Agent
  // but expose it in the Sec-CH-UA client hint header.
  const chUa = extractHeader(req, "sec-ch-ua") || "";
  let brandHint = "";
  if (/Brave/i.test(chUa) && !/Brave/i.test(ua)) brandHint = "Brave";
  else if (/Microsoft Edge/i.test(chUa) && !/Edg\//i.test(ua)) brandHint = "Edge";
  else if (/Opera/i.test(chUa) && !/OPR\//i.test(ua)) brandHint = "Opera";
  else if (/Vivaldi/i.test(chUa) && !/Vivaldi/i.test(ua)) brandHint = "Vivaldi";

  const enriched = brandHint ? `[${brandHint}] ${ua}` : ua;
  return enriched.slice(0, 2000);
}

export function getAuditRequestMetadata(req?: Request) {
  const rawIp = req ? getClientIp(req) : undefined;
  const ipAddress = rawIp && rawIp !== "unknown" ? rawIp.replace(/^::ffff:/, "").slice(0, 64) : null;
  const geo = ipAddress ? geoip.lookup(ipAddress) : null;

  return {
    ipAddress,
    geoCountry: geo?.country ?? null,
    geoRegion: geo?.region || null,
    geoCity: geo?.city || null,
    userAgent: buildEnrichedUserAgent(req),
  };
}

function classifyAction(path: string, input: unknown, outcome: AuditOutcome, isRead = false) {
  const parts = path.split(".");
  const procedure = parts.at(-1) ?? path;
  const normalized = procedure.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`).replace(/^_/, "");
  const recordId =
    input && typeof input === "object" && "id" in input
      ? String((input as { id: unknown }).id)
      : undefined;

  const resourceByProcedure: Record<string, { resource: string; category: AuditCategory }> = {
    getProjects: { resource: "projects", category: "access" },
    getProjectBySlug: { resource: "project", category: "access" },
    getCertificates: { resource: "certificates", category: "access" },
    getBlogPosts: { resource: "blog_posts", category: "access" },
    getBlogPostBySlug: { resource: "blog_post", category: "access" },
    getBlogComments: { resource: "blog_comments", category: "access" },
    getSkills: { resource: "skills", category: "access" },
    getProfile: { resource: "profile", category: "access" },
    upsertProject: { resource: "project", category: "content" },
    deleteProject: { resource: "project", category: "content" },
    upsertSkill: { resource: "skill", category: "content" },
    deleteSkill: { resource: "skill", category: "content" },
    upsertCertificate: { resource: "certificate", category: "content" },
    deleteCertificate: { resource: "certificate", category: "content" },
    upsertBlogPost: { resource: "blog_post", category: "content" },
    deleteBlogPost: { resource: "blog_post", category: "content" },
    updateProfile: { resource: "profile", category: "content" },
    submitContact: { resource: "contact_message", category: "messages" },
    addBlogComment: { resource: "blog_comment", category: "content" },
    likeBlogPost: { resource: "blog_post", category: "content" },
    getMediaUploadSignature: { resource: "media", category: "media" },
    getMediaRestoreSignature: { resource: "media", category: "media" },
    deleteMediaByUrl: { resource: "media", category: "media" },
    downloadBackup: { resource: "database_backup", category: "backups" },
    restoreBackup: { resource: "database_backup", category: "backups" },
    logout: { resource: "session", category: "authentication" },
    loginWithPassword: { resource: "session", category: "authentication" },
    getContactMessages: { resource: "contact_messages", category: "messages" },
    getAuditLogs: { resource: "audit_log", category: "access" },
    getAuditLogEntry: { resource: "audit_log", category: "access" },
    exportAuditReport: { resource: "audit_report", category: "access" },
    updateAuditRetention: { resource: "audit_retention", category: "system" },
  };

  const mapping = resourceByProcedure[procedure] ?? {
    resource: procedure.replace(/^(get|list|search)/, "") || "record",
    category: isRead
      ? "access" as const
      : parts[0] === "auth" ? "authentication" as const : "system" as const,
  };
  const isDelete = procedure.toLowerCase().startsWith("delete");
  const isUpsert = procedure.toLowerCase().startsWith("upsert");
  const verb = isRead
    ? "viewed"
    : isDelete
    ? "deleted"
    : isUpsert
      ? recordId ? "updated" : "created"
      : procedure === "loginWithPassword"
        ? outcome === "success" ? "login_succeeded" : "login_failed"
        : procedure === "logout"
          ? "logged_out"
          : normalized;
  const severity: AuditSeverity = isDelete
    ? "dangerous"
    : outcome === "failure"
      ? "warning"
      : "normal";

  return {
    action: `${mapping.resource}.${verb}`.slice(0, 128),
    category: mapping.category,
    severity,
    resourceType: mapping.resource,
    resourceId:
      recordId ??
      (procedure === "deleteMediaByUrl" &&
      input &&
      typeof input === "object" &&
      "url" in input
        ? stripUrlQuery(String((input as { url: unknown }).url)).slice(-128)
        : undefined),
  };
}

type SnapshotTable = typeof projects | typeof experiences | typeof certificates | typeof blogPosts | typeof contactMessages | typeof blogComments;

function getSnapshotTable(path: string): SnapshotTable | undefined {
  const procedure = path.split(".").at(-1);
  if (procedure?.toLowerCase().includes("project")) return projects;
  if (procedure?.toLowerCase().includes("experience")) return experiences;
  if (procedure?.toLowerCase().includes("certificate")) return certificates;
  if (procedure?.toLowerCase().includes("blogpost")) return blogPosts;
  if (procedure?.toLowerCase().includes("blogcomment")) return blogComments;
  if (procedure === "getContactMessages" || procedure === "submitContact") return contactMessages;
  return undefined;
}

async function getResourceSnapshot(
  path: string,
  id: number,
  redactContactMessage: boolean,
) {
  const table = getSnapshotTable(path);
  if (!table) return null;
  const db = await getDb();
  const [record] = await db.select().from(table).where(eq(table.id, id)).limit(1);
  if (!record) return null;

  const safeRecord = { ...record } as Record<string, unknown>;
  if (redactContactMessage) delete safeRecord.message;
  return sanitizeAuditValue(safeRecord) as Record<string, unknown>;
}

export async function writeAuditLog(event: AuditEventInput) {
  const actorType = event.actorType ?? (event.user ? "authenticated" : "anonymous");
  const requestMetadata = getAuditRequestMetadata(event.req);
  const row = {
    actorUserId: event.user?.id ?? null,
    actorIdentifier: event.actorIdentifier ?? event.user?.openId ?? null,
    actorName: event.actorName ?? event.user?.name ?? null,
    actorRole: event.actorRole ?? event.user?.role ?? null,
    actorType,
    action: event.action,
    category: event.category,
    severity: event.severity ?? (event.outcome === "failure" ? "warning" : "normal"),
    outcome: event.outcome,
    resourceType: event.resourceType ?? null,
    resourceId: event.resourceId == null ? null : String(event.resourceId).slice(0, 128),
    changedFields: event.changedFields ?? null,
    beforeData: event.beforeData ? sanitizeAuditValue(event.beforeData) as Record<string, unknown> : null,
    afterData: event.afterData ? sanitizeAuditValue(event.afterData) as Record<string, unknown> : null,
    ...requestMetadata,
    requestId: event.requestId ?? null,
    details: event.details ? sanitizeAuditValue(event.details) as Record<string, unknown> : null,
  };

  try {
    const db = await getDb();
    await db.insert(auditLogs).values(row);
  } catch (error) {
    console.error("[Audit] Failed to persist audit event", {
      action: event.action,
      requestId: event.requestId,
      error,
    });
  }
}

export async function recordTrpcAuditEvent({
  path,
  input,
  outcome,
  errorCode,
  context,
  result,
  beforeData,
  isRead,
}: {
  path: string;
  input: unknown;
  outcome: AuditOutcome;
  errorCode?: string;
  context: AuditRequestContext;
  result?: unknown;
  beforeData?: Record<string, unknown> | null;
  isRead?: boolean;
}) {
  const inputObject = input && typeof input === "object" && !Array.isArray(input)
    ? input as Record<string, unknown>
    : {};
  const classification = classifyAction(path, input, outcome, isRead);
  const isContactSubmission = path.endsWith(".submitContact");
  const safeInput = sanitizeAuditValue(inputObject, 0, isContactSubmission) as Record<string, unknown>;
  const table = getSnapshotTable(path);
  let afterData: Record<string, unknown> | null = null;
  let resourceId = classification.resourceId;

  const outputObject = result && typeof result === "object"
    ? result as Record<string, unknown>
    : {};
  const returnedId = typeof outputObject.id === "number" ? outputObject.id : undefined;
  if (!resourceId && returnedId !== undefined) resourceId = String(returnedId);

  const isDelete = path.split(".").at(-1)?.toLowerCase().startsWith("delete") ?? false;
  if (outcome === "success" && !isDelete && table && returnedId !== undefined) {
    try {
      afterData = await getResourceSnapshot(path, returnedId, isContactSubmission);
    } catch (error) {
      console.error("[Audit] Failed to read after snapshot", { path, id: returnedId, error });
    }
  } else if (outcome === "success" && !isDelete && classification.category === "content" && Object.keys(safeInput).length) {
    afterData = safeInput;
  }

  const changedFields = isRead || isDelete
    ? null
    : computeChangedFields(beforeData, afterData, Object.keys(safeInput));

  await writeAuditLog({
    ...context,
    ...classification,
    resourceId,
    outcome,
    beforeData,
    afterData,
    changedFields: changedFields ?? undefined,
    details: {
      input: safeInput,
      ...(errorCode ? { errorCode } : {}),
    },
  });
}

export async function captureTrpcBeforeSnapshot(path: string, input: unknown) {
  if (!path.startsWith("portfolio.") || !input || typeof input !== "object") return null;
  const procedure = path.split(".").at(-1);

  if (procedure === "updateProfile") {
    try {
      const db = await getDb();
      const [record] = await db.select().from(profileSettings).limit(1);
      return record ? sanitizeAuditValue({ ...record }) as Record<string, unknown> : null;
    } catch (error) {
      console.error("[Audit] Failed to capture profile before snapshot", { path, error });
      return null;
    }
  }

  if (!procedure?.toLowerCase().startsWith("upsert") && !procedure?.toLowerCase().startsWith("delete")) {
    return null;
  }
  const inputObject = input as Record<string, unknown>;
  if (inputObject.id === undefined || typeof inputObject.id !== "number") return null;
  const id = inputObject.id;

  try {
    return await getResourceSnapshot(path, id, false);
  } catch (error) {
    console.error("[Audit] Failed to capture before snapshot", { path, id, error });
    return null;
  }
}
