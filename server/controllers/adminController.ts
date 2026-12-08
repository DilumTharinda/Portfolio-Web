import { protectedProcedure, router } from "../middleware/auth";
import { z } from "zod";
import { getDb } from "../models/db";
import { auditLogs, trafficVisits, users, projects, certificates, blogPosts, blogComments, contactMessages, profileSettings, skills } from "../../drizzle/schema";
import { and, count, desc, eq, gte, ilike, isNotNull, lte, or, sql, type SQL } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { upsertProfileSettings } from "../models/ProfileSetting";
import { AUDIT_CATEGORIES, AUDIT_OUTCOMES, AUDIT_SEVERITIES } from "../services/audit";
import { cleanupExpiredTrafficVisits, getTrafficDateFilter } from "../services/trafficAnalytics";
import {
  createUploadSignature,
  deleteFromCloudinaryByUrl,
  MEDIA_FOLDERS,
} from "../services/cloudinary";


// Allow empty, app-relative (/media/...), or http(s)/mailto URLs. Blocks javascript:/data: schemes.
const safeUrl = z.string().max(2048).refine(
  v => v === "" || v.startsWith("/") && !v.startsWith("//") || /^(https?:\/\/|mailto:)/i.test(v),
  { message: "Invalid URL" }
);

// Admin check middleware
const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== 'admin') {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Admin access required' });
  }
  return next({ ctx });
});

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

export const adminRouter = router({
  getAdminProjects: adminProcedure.query(async () => {
    const db = await getDb();
    return db.select().from(projects).orderBy(projects.orderIndex, desc(projects.updatedAt));
  }),

  getTrafficSources: adminProcedure
    .input(z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(7) }))
    .query(async ({ input }) => {
      const db = await getDb();
      await cleanupExpiredTrafficVisits(db);
      const from = getTrafficDateFilter(input.days);
      const dayGroup = sql`date_trunc('day', ${trafficVisits.occurredAt})`;
      const [dailyRows, sourceRows, campaignRows, [totalRow]] = await Promise.all([
        db.select({
          day: sql<string>`to_char(${dayGroup}, 'YYYY-MM-DD')`,
          visits: count(),
        })
          .from(trafficVisits)
          .where(gte(trafficVisits.occurredAt, from))
          .groupBy(dayGroup)
          .orderBy(dayGroup),
        db.select({
          category: trafficVisits.sourceCategory,
          source: trafficVisits.sourceName,
          visits: count(),
        })
          .from(trafficVisits)
          .where(gte(trafficVisits.occurredAt, from))
          .groupBy(trafficVisits.sourceCategory, trafficVisits.sourceName)
          .orderBy(desc(count()))
          .limit(10),
        db.select({
          campaign: trafficVisits.campaignName,
          source: trafficVisits.campaignSource,
          medium: trafficVisits.campaignMedium,
          visits: count(),
        })
          .from(trafficVisits)
          .where(and(gte(trafficVisits.occurredAt, from), isNotNull(trafficVisits.campaignName)))
          .groupBy(trafficVisits.campaignName, trafficVisits.campaignSource, trafficVisits.campaignMedium)
          .orderBy(desc(count()))
          .limit(8),
        db.select({ total: count() })
          .from(trafficVisits)
          .where(gte(trafficVisits.occurredAt, from)),
      ]);

      return {
        days: input.days,
        total: Number(totalRow?.total ?? 0),
        daily: dailyRows.map(row => ({ day: row.day, visits: Number(row.visits) })),
        sources: sourceRows.map(row => ({
          category: row.category,
          source: row.source,
          visits: Number(row.visits),
        })),
        campaigns: campaignRows.map(row => ({
          campaign: row.campaign,
          source: row.source,
          medium: row.medium,
          visits: Number(row.visits),
        })),
      };
    }),

  getMediaUploadSignature: adminProcedure
    .input(z.object({ folder: z.enum(MEDIA_FOLDERS) }))
    .mutation(({ input }) => {
      return createUploadSignature(input.folder);
    }),

  deleteMediaByUrl: adminProcedure
    .input(z.object({ url: z.string().min(1) }))
    .mutation(async ({ input }) => {
      return await deleteFromCloudinaryByUrl(input.url);
    }),

  getContactMessages: adminProcedure.query(async () => {
    const db = await getDb();
    return await db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt));
  }),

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

  upsertSkill: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      name: z.string().min(1).max(100),
      level: z.string().max(50),
      description: z.string().max(1000),
      category: z.enum(["DevOps", "IoT", "Full Stack"]),
      orderIndex: z.number().default(0),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (input.id) {
        await db.update(skills).set({
          name: input.name,
          level: input.level,
          description: input.description,
          category: input.category,
          orderIndex: input.orderIndex,
        }).where(eq(skills.id, input.id));
        return { success: true, id: input.id };
      }
      const [row] = await db.insert(skills).values({
          name: input.name,
          level: input.level,
          description: input.description,
          category: input.category,
          orderIndex: input.orderIndex,
        }).returning({ id: skills.id });
      return { success: true, id: row.id };
    }),

  deleteSkill: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await db.delete(skills).where(eq(skills.id, input.id));
      return { success: true };
    }),

  upsertProject: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      title: z.string().min(1).max(255),
      slug: z.string().min(1).max(255).regex(/^[a-z0-9-]+$/i),
      summary: z.string().optional().nullable(),
      category: z.enum(["DevOps", "IoT", "Full Stack"]),
      imageUrl: safeUrl,
      githubUrl: safeUrl.optional().nullable(),
      liveUrl: safeUrl.optional().nullable(),
      technologies: z.string().optional().nullable(),
      problem: z.string().optional().nullable(),
      architecture: z.string().optional().nullable(),
      impact: z.string().optional().nullable(),
      status: z.enum(["Draft", "Published", "Archived"]).optional(),
      featured: z.boolean().default(false),
      orderIndex: z.number().default(0),
    }))
    .mutation(async ({ input }) => {
      const values = {
        title: input.title,
        slug: input.slug,
        summary: input.summary || "",
        category: input.category,
        imageUrl: input.imageUrl,
        githubUrl: input.githubUrl || null,
        liveUrl: input.liveUrl || null,
        technologies: input.technologies || null,
        problem: input.problem || null,
        architecture: input.architecture || null,
        impact: input.impact || null,
        status: input.status,
        featured: input.featured,
        orderIndex: input.orderIndex,
        updatedAt: new Date().toISOString(),
      };

      const db = await getDb();
      if (input.id) {
        const [existing] = await db
          .select({ imageUrl: projects.imageUrl })
          .from(projects)
          .where(eq(projects.id, input.id))
          .limit(1);
        await db.update(projects).set(values).where(eq(projects.id, input.id));
        let oldImageDeleteFailed = false;
        if (existing?.imageUrl && existing.imageUrl !== values.imageUrl) {
          const result = await deleteFromCloudinaryByUrl(existing.imageUrl);
          oldImageDeleteFailed = "reason" in result && result.reason === "error";
        }
        return { success: true, id: input.id, oldImageDeleteFailed };
      }
      const [row] = await db.insert(projects).values(values).returning({ id: projects.id });
      return { success: true, id: row.id, oldImageDeleteFailed: false };
    }),

  deleteProject: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const [existing] = await db
        .select({ imageUrl: projects.imageUrl })
        .from(projects)
        .where(eq(projects.id, input.id))
        .limit(1);
      await db.delete(projects).where(eq(projects.id, input.id));
      await deleteFromCloudinaryByUrl(existing?.imageUrl);
      return { success: true };
    }),

  upsertCertificate: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      title: z.string().min(1).max(255),
      issuer: z.string(),
      credentialId: z.string().optional().nullable(),
      issueDate: z.string(),
      expiryDate: z.string().optional().nullable(),
      verificationUrl: safeUrl.optional().nullable(),
      badgeUrl: safeUrl.optional().nullable(),
      category: z.enum(["DevOps", "IoT", "Full Stack", "General"]).default("General"),
      orderIndex: z.number().default(0),
    }))
    .mutation(async ({ input }) => {
      const values = {
        title: input.title,
        issuer: input.issuer,
        credentialId: input.credentialId || null,
        issueDate: input.issueDate,
        expiryDate: input.expiryDate || null,
        verificationUrl: input.verificationUrl || null,
        badgeUrl: input.badgeUrl || null,
        category: input.category,
        orderIndex: input.orderIndex,
      };

      const db = await getDb();
      if (input.id) {
        const [existing] = await db
          .select({ badgeUrl: certificates.badgeUrl })
          .from(certificates)
          .where(eq(certificates.id, input.id))
          .limit(1);
        await db.update(certificates).set(values).where(eq(certificates.id, input.id));
        if (existing?.badgeUrl && existing.badgeUrl !== values.badgeUrl) {
          await deleteFromCloudinaryByUrl(existing.badgeUrl);
        }
        return { success: true, id: input.id };
      }
      const [row] = await db.insert(certificates).values(values).returning({ id: certificates.id });
      return { success: true, id: row.id };
    }),

  deleteCertificate: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const [existing] = await db
        .select({ badgeUrl: certificates.badgeUrl })
        .from(certificates)
        .where(eq(certificates.id, input.id))
        .limit(1);
      await db.delete(certificates).where(eq(certificates.id, input.id));
      await deleteFromCloudinaryByUrl(existing?.badgeUrl);
      return { success: true };
    }),

  upsertBlogPost: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      title: z.string().min(1).max(255),
      slug: z.string().min(1).max(255).regex(/^[a-z0-9-]+$/i),
      summary: z.string().optional().nullable(),
      content: z.string(),
      category: z.enum(["DevOps", "IoT", "Full Stack", "Architecture"]),
      tags: z.string().optional().nullable(),
      coverImage: z.string().optional().nullable(),
      published: z.boolean().default(true),
      readTime: z.string().default("5 min read"),
    }))
    .mutation(async ({ input }) => {
      const values = {
        title: input.title,
        slug: input.slug,
        summary: input.summary || "",
        content: input.content,
        category: input.category,
        tags: input.tags || null,
        coverImage: input.coverImage || null,
        published: input.published,
        readTime: input.readTime,
      };

      const db = await getDb();
      if (input.id) {
        const [existing] = await db
          .select({ coverImage: blogPosts.coverImage })
          .from(blogPosts)
          .where(eq(blogPosts.id, input.id))
          .limit(1);
        await db.update(blogPosts).set(values).where(eq(blogPosts.id, input.id));
        if (existing?.coverImage && existing.coverImage !== values.coverImage) {
          await deleteFromCloudinaryByUrl(existing.coverImage);
        }
        return { success: true, id: input.id };
      }
      const [row] = await db.insert(blogPosts).values(values).returning({ id: blogPosts.id });
      return { success: true, id: row.id };
    }),

  deleteBlogPost: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const [existing] = await db
        .select({ coverImage: blogPosts.coverImage })
        .from(blogPosts)
        .where(eq(blogPosts.id, input.id))
        .limit(1);
      await db.delete(blogPosts).where(eq(blogPosts.id, input.id));
      await deleteFromCloudinaryByUrl(existing?.coverImage);
      return { success: true };
    }),

  updateProfile: adminProcedure
    .input(z.object({
      name: z.string().min(2),
      title: z.string().min(2),
      bio: z.string().min(5),
      avatarUrl: safeUrl,
      cvUrl: safeUrl.optional().nullable(),
      githubUrl: safeUrl.optional().nullable(),
      linkedinUrl: safeUrl.optional().nullable(),
      twitterUrl: safeUrl.optional().nullable(),
      email: z.string().email().optional().nullable(),
      activeTheme: z.enum(["devops", "iot", "fullstack"]),
    }))
    .mutation(async ({ input }) => {
      await upsertProfileSettings(input);
      return { success: true };
    }),

  downloadBackup: adminProcedure.mutation(async () => {
    const db = await getDb();
    const backup: Record<string, any> = {
      exportedAt: new Date().toISOString(),
      version: "1.0.0",
      source: "supabase-postgresql",
    };

    backup.users = await db.select().from(users);
    backup.projects = await db.select().from(projects);
    backup.certificates = await db.select().from(certificates);
    backup.blogPosts = await db.select().from(blogPosts);
    backup.blogComments = await db.select().from(blogComments);
    backup.contactMessages = await db.select().from(contactMessages);
    backup.profileSettings = await db.select().from(profileSettings);
    backup.skills = await db.select().from(skills);

    return backup;
  }),
});
