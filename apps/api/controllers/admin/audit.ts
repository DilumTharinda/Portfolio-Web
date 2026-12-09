import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { auditLogs } from "../../../../drizzle/schema";
import { and, count, desc, eq, gte, ilike, lte, or, sql, type SQL } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import {
  AUDIT_CATEGORIES,
  AUDIT_OUTCOMES,
  AUDIT_RETENTION_POLICIES,
  AUDIT_SEVERITIES,
  cleanupExpiredAuditLogs,
  getAuditRetentionPolicy,
  setAuditRetentionPolicy,
} from "../../services/audit";

const auditFilterSchema = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  category: z.enum(AUDIT_CATEGORIES).optional(),
  severity: z.enum(AUDIT_SEVERITIES).optional(),
  outcome: z.enum(AUDIT_OUTCOMES).optional(),
  search: z.string().trim().max(100).optional(),
});

const auditListSchema = auditFilterSchema.extend({
  page: z.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
});

const auditExportSchema = auditFilterSchema.extend({
  format: z.enum(["json", "csv"]).default("json"),
  maxRows: z.number().int().min(1).max(5000).default(5000),
});

type AuditFilters = z.infer<typeof auditFilterSchema>;

function getAuditWhere(filters: AuditFilters): SQL | undefined {
  const conditions: SQL[] = [];
  if (filters.from) conditions.push(gte(auditLogs.occurredAt, new Date(filters.from).toISOString()));
  if (filters.to) conditions.push(lte(auditLogs.occurredAt, new Date(filters.to).toISOString()));
  if (filters.category) conditions.push(eq(auditLogs.category, filters.category));
  if (filters.severity) conditions.push(eq(auditLogs.severity, filters.severity));
  if (filters.outcome) conditions.push(eq(auditLogs.outcome, filters.outcome));
  if (filters.search) {
    const pattern = `%${filters.search.replace(/[\\%_]/g, "\\$&")}%`;
    const searchCondition = or(
      ilike(auditLogs.action, pattern),
      ilike(auditLogs.actorName, pattern),
      ilike(auditLogs.actorIdentifier, pattern),
      ilike(auditLogs.resourceType, pattern),
      ilike(auditLogs.resourceId, pattern),
      ilike(auditLogs.ipAddress, pattern),
    );
    if (searchCondition) conditions.push(searchCondition);
  }
  return conditions.length ? and(...conditions) : undefined;
}

const auditCsvColumns = [
  "id", "occurredAt", "actorUserId", "actorIdentifier", "actorName", "actorRole",
  "actorType", "action", "category", "severity", "outcome", "resourceType",
  "resourceId", "changedFields", "beforeData", "afterData", "ipAddress",
  "geoCountry", "geoRegion", "geoCity", "userAgent", "requestId", "details",
] as const;

function formatCsvValue(value: unknown) {
  const text = value && typeof value === "object" ? JSON.stringify(value) : String(value ?? "");
  const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export const auditRouter = router({
  getAuditLogs: adminProcedure
    .input(auditListSchema)
    .query(async ({ input }) => {
      const db = await getDb();
      const where = getAuditWhere(input);
      const [rows, [totalRow], [summary]] = await Promise.all([
        db.select({
          id: auditLogs.id,
          occurredAt: auditLogs.occurredAt,
          actorIdentifier: auditLogs.actorIdentifier,
          actorName: auditLogs.actorName,
          actorRole: auditLogs.actorRole,
          actorType: auditLogs.actorType,
          action: auditLogs.action,
          category: auditLogs.category,
          severity: auditLogs.severity,
          outcome: auditLogs.outcome,
          resourceType: auditLogs.resourceType,
          resourceId: auditLogs.resourceId,
          ipAddress: auditLogs.ipAddress,
          geoCountry: auditLogs.geoCountry,
          geoRegion: auditLogs.geoRegion,
          geoCity: auditLogs.geoCity,
        }).from(auditLogs)
          .where(where)
          .orderBy(desc(auditLogs.occurredAt), desc(auditLogs.id))
          .limit(input.pageSize)
          .offset((input.page - 1) * input.pageSize),
        db.select({ total: count() }).from(auditLogs).where(where),
        db.select({
          activeActors: sql<number>`count(distinct coalesce(${auditLogs.actorUserId}::text, ${auditLogs.actorIdentifier}, ${auditLogs.actorType}))`,
          eventTypes: sql<number>`count(distinct ${auditLogs.category})`,
          uniqueLocations: sql<number>`count(distinct coalesce(nullif(concat_ws(', ', ${auditLogs.geoCity}, ${auditLogs.geoRegion}, ${auditLogs.geoCountry}), ''), ${auditLogs.ipAddress}))`,
        }).from(auditLogs).where(where),
      ]);
      return {
        items: rows,
        total: Number(totalRow?.total ?? 0),
        summary: {
          activeActors: Number(summary?.activeActors ?? 0),
          eventTypes: Number(summary?.eventTypes ?? 0),
          uniqueLocations: Number(summary?.uniqueLocations ?? 0),
        },
        page: input.page,
        pageSize: input.pageSize,
      };
    }),

  getAuditLogEntry: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      const db = await getDb();
      const [entry] = await db.select().from(auditLogs)
        .where(eq(auditLogs.id, input.id))
        .limit(1);
      if (!entry) throw new TRPCError({ code: "NOT_FOUND", message: "Audit entry not found" });
      return entry;
    }),

  exportAuditReport: adminProcedure
    .input(auditExportSchema)
    .mutation(async ({ input }) => {
      const db = await getDb();
      const where = getAuditWhere(input);
      const rows = await db.select().from(auditLogs)
        .where(where)
        .orderBy(desc(auditLogs.occurredAt), desc(auditLogs.id))
        .limit(input.maxRows);
      const content = input.format === "json"
        ? JSON.stringify({ exportedAt: new Date().toISOString(), records: rows }, null, 2)
        : [
            auditCsvColumns.join(","),
            ...rows.map(row => auditCsvColumns.map(key => formatCsvValue(row[key])).join(",")),
          ].join("\r\n");
      const fileName = `audit-report-${new Date().toISOString().slice(0, 10)}.${input.format}`;

      return {
        content,
        fileName,
        mimeType: input.format === "json" ? "application/json" : "text/csv",
      };
    }),

  getAuditRetention: adminProcedure.query(async () => {
    const db = await getDb();
    const policy = await getAuditRetentionPolicy(db);
    return { policy };
  }),

  updateAuditRetention: adminProcedure
    .input(z.object({
      policy: z.enum(AUDIT_RETENTION_POLICIES),
      applyNow: z.boolean().default(true),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await setAuditRetentionPolicy(input.policy, db);
      const cleanup = input.applyNow
        ? await cleanupExpiredAuditLogs(db)
        : { policy: input.policy, deletedCount: 0 };
      return {
        policy: input.policy,
        deletedCount: cleanup.deletedCount,
      };
    }),
});
