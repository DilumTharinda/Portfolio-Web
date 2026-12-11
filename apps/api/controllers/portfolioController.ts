import crypto from "node:crypto";
import { publicProcedure, router } from "../middleware/auth";
import { z } from "zod";
import { getDb } from "../models/db";
import { projects, certificates, blogPosts, contactMessages, blogComments, experiences, contentReactions } from "../../../drizzle/schema";
import { and, asc, eq, desc, sql } from "drizzle-orm";
import { assertDbRateLimit } from "../middleware/security";
import { cached, clearPublicCache } from "../services/publicCache";
import { shouldDeduplicateAuditEvent, writeAuditLog } from "../services/audit";
import { TRPCError } from "@trpc/server";
import { getProfileSettings } from "../models/ProfileSetting";
import { assertTrafficRateLimit, recordTrafficVisit } from "../services/trafficAnalytics";
import { createNotification } from "../services/notifications";
import { normalizeBlogCategory } from "../../../packages/shared/const";
import {
  getDefaultBlogPosts,
  getDefaultCertificates,
  getDefaultExperiences,
  getDefaultProjects,
  withDbOrDefault,
  cachedWithDbOrDefault,
} from "../models/defaultData";

function buildReactionKey(req: { ip?: string; socket?: { remoteAddress?: string }; headers?: Record<string, unknown> }, kind: "blog" | "comment", id: number): string {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const ua = typeof req.headers?.["user-agent"] === "string" ? req.headers["user-agent"] : "";
  const visitorHash = crypto.createHash("sha256").update(`${ip}|${ua}`).digest("hex").slice(0, 32);
  return `${kind}:${id}:${visitorHash}`;
}

async function getDbOrUnavailable() {
  try {
    return await getDb();
  } catch {
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Service temporarily unavailable. Please try again later.",
    });
  }
}

export const portfolioRouter = router({
  recordTrafficVisit: publicProcedure
    .input(z.object({
      requestKey: z.string().uuid(),
      landingPage: z.string().max(128).regex(/^\/(?:#[A-Za-z0-9_-]{1,64})?$/),
      referrerHost: z.string().max(253).regex(/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i).optional(),
      utmSource: z.string().max(100).optional(),
      utmMedium: z.string().max(100).optional(),
      utmCampaign: z.string().max(100).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user?.role === "admin") return { recorded: false };
      assertTrafficRateLimit(ctx.req);
      await recordTrafficVisit(input);
      return { recorded: true };
    }),

  recordContentOpen: publicProcedure
    .input(z.object({
      type: z.enum(["project", "blog_post"]),
      id: z.number().int().positive(),
      title: z.string().trim().max(255).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      await assertDbRateLimit(ctx.req, "content-open", 30, 60_000);
      const ip = ctx.req.ip || ctx.req.socket?.remoteAddress || "unknown";
      if (shouldDeduplicateAuditEvent(`open:${ip}:${input.type}:${input.id}`, 15_000)) {
        return { recorded: false };
      }
      await writeAuditLog({
        req: ctx.req,
        requestId: ctx.requestId,
        user: ctx.user,
        action: `${input.type}.opened`,
        category: "access",
        severity: "normal",
        outcome: "success",
        resourceType: input.type,
        resourceId: input.id,
        details: input.title ? { title: input.title } : undefined,
      });
      return { recorded: true };
    }),

  // Public getters
  getProjects: publicProcedure.query(async () => {
    return cachedWithDbOrDefault(
      "projects",
      (db) => db.select().from(projects).where(eq(projects.status, "Published")).orderBy(projects.orderIndex),
      () => getDefaultProjects().filter((project) => !project.status || project.status === "Published")
    );
  }),

  getProjectBySlug: publicProcedure.input(z.object({ slug: z.string().max(255) })).query(async ({ input }) => {
    return withDbOrDefault(
      async (db) => {
        const res = await db.select().from(projects).where(and(eq(projects.slug, input.slug), eq(projects.status, "Published"))).limit(1);
        return res[0] || null;
      },
      () => getDefaultProjects().find((project) => project.slug === input.slug && (!project.status || project.status === "Published")) ?? null
    );
  }),

  getCertificates: publicProcedure.query(async () => {
    return cachedWithDbOrDefault(
      "certificates",
      async (db) => {
        const rows = await db.select().from(certificates).orderBy(certificates.orderIndex);
        return rows.map(c => ({ ...c, category: normalizeBlogCategory(c.category) }));
      },
      () => getDefaultCertificates().map(c => ({ ...c, category: normalizeBlogCategory(c.category) }))
    );
  }),

  getBlogPosts: publicProcedure.query(async () => {
    return cachedWithDbOrDefault(
      "blogPosts",
      async (db) => {
        const [posts, commentCounts] = await Promise.all([
          db
            .select()
            .from(blogPosts)
            .where(and(eq(blogPosts.published, true), eq(blogPosts.status, "Published")))
            .orderBy(desc(blogPosts.createdAt)),
          db
            .select({
              blogId: blogComments.blogId,
              count: sql<number>`count(*)::int`,
            })
            .from(blogComments)
            .groupBy(blogComments.blogId),
        ]);
        const countMap = new Map<number, number>();
        for (const row of commentCounts) {
          countMap.set(row.blogId, Number(row.count) || 0);
        }
        return posts.map(post => ({
          ...post,
          category: normalizeBlogCategory(post.category),
          externalUrl: post.externalUrl ?? null,
          attachments: Array.isArray(post.attachments) ? post.attachments : [],
          dislikes: post.dislikes ?? 0,
          commentCount: countMap.get(post.id) ?? 0,
        }));
      },
      () =>
        getDefaultBlogPosts()
          .filter((post) => post.published !== false && (!post.status || post.status === "Published"))
          .map((post) => ({
            ...post,
            category: normalizeBlogCategory(post.category),
            externalUrl: post.externalUrl ?? null,
            attachments: Array.isArray(post.attachments) ? post.attachments : [],
            dislikes: post.dislikes ?? 0,
            commentCount: 0,
          }))
    );
  }),

  getBlogPostBySlug: publicProcedure.input(z.object({ slug: z.string().max(255) })).query(async ({ input }) => {
    return withDbOrDefault(
      async (db) => {
        const res = await db
          .select()
          .from(blogPosts)
          .where(and(eq(blogPosts.slug, input.slug), eq(blogPosts.published, true), eq(blogPosts.status, "Published")))
          .limit(1);
        const post = res[0];
        if (!post) return null;
        return {
          ...post,
          category: normalizeBlogCategory(post.category),
          externalUrl: post.externalUrl ?? null,
          attachments: Array.isArray(post.attachments) ? post.attachments : [],
          dislikes: post.dislikes ?? 0,
        };
      },
      () => {
        const post = getDefaultBlogPosts().find(
          p => p.slug === input.slug && p.published !== false && (!p.status || p.status === "Published")
        );
        if (!post) return null;
        return {
          ...post,
          category: normalizeBlogCategory(post.category),
          externalUrl: post.externalUrl ?? null,
          attachments: Array.isArray(post.attachments) ? post.attachments : [],
          dislikes: post.dislikes ?? 0,
        };
      }
    );
  }),

  reactToBlogPost: publicProcedure
    .input(z.object({
      id: z.number().int().positive(),
      action: z.enum(["like", "dislike", "none"]),
      previous: z.enum(["like", "dislike"]).nullable().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      await assertDbRateLimit(ctx.req, "blog-react", 40, 60 * 60 * 1000);
      await assertDbRateLimit(ctx.req, `blog-react:${input.id}`, 10, 60 * 60 * 1000);
      const db = await getDbOrUnavailable();
      const reactionKey = buildReactionKey(ctx.req, "blog", input.id);

      const [existingReaction] = await db
        .select({ reaction: contentReactions.reaction })
        .from(contentReactions)
        .where(eq(contentReactions.key, reactionKey))
        .limit(1);

      const prev = existingReaction?.reaction === "like" || existingReaction?.reaction === "dislike"
        ? existingReaction.reaction
        : null;
      const likeDelta = (input.action === "like" ? 1 : 0) - (prev === "like" ? 1 : 0);
      const dislikeDelta = (input.action === "dislike" ? 1 : 0) - (prev === "dislike" ? 1 : 0);

      if (likeDelta === 0 && dislikeDelta === 0) {
        const [existing] = await db
          .select({ likes: blogPosts.likes, dislikes: blogPosts.dislikes })
          .from(blogPosts)
          .where(and(eq(blogPosts.id, input.id), eq(blogPosts.published, true), eq(blogPosts.status, "Published")))
          .limit(1);
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Blog post not found" });
        return { success: true, likes: existing.likes, dislikes: existing.dislikes };
      }

      const [row] = await db.update(blogPosts)
        .set({
          likes: sql`GREATEST(0, ${blogPosts.likes} + ${likeDelta})`,
          dislikes: sql`GREATEST(0, ${blogPosts.dislikes} + ${dislikeDelta})`,
        })
        .where(and(eq(blogPosts.id, input.id), eq(blogPosts.published, true), eq(blogPosts.status, "Published")))
        .returning({ likes: blogPosts.likes, dislikes: blogPosts.dislikes });
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Blog post not found" });

      if (input.action === "none") {
        await db.delete(contentReactions).where(eq(contentReactions.key, reactionKey));
      } else {
        await db
          .insert(contentReactions)
          .values({ key: reactionKey, reaction: input.action, updatedAt: new Date().toISOString() })
          .onConflictDoUpdate({
            target: contentReactions.key,
            set: { reaction: input.action, updatedAt: new Date().toISOString() },
          });
      }

      clearPublicCache();
      return { success: true, likes: row.likes, dislikes: row.dislikes };
    }),

  getBlogComments: publicProcedure.input(z.object({ blogId: z.number() })).query(async ({ input }) => {
    return withDbOrDefault(
      (db) => db.select().from(blogComments).where(eq(blogComments.blogId, input.blogId)).orderBy(desc(blogComments.createdAt)),
      () => []
    );
  }),

  addBlogComment: publicProcedure
    .input(z.object({
      blogId: z.number().int().positive(),
      name: z.string().trim().min(2, "Name is required").max(100),
      content: z.string().trim().min(2, "Comment is required").max(1000),
      website: z.string().max(200).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      // Invisible honeypot: silently drop automated bot submissions
      if (input.website?.trim()) {
        return { success: true };
      }
      await assertDbRateLimit(ctx.req, "blog-comment", 5, 10 * 60 * 1000);
      const db = await getDbOrUnavailable();
      const [post] = await db
        .select({ id: blogPosts.id, title: blogPosts.title })
        .from(blogPosts)
        .where(and(eq(blogPosts.id, input.blogId), eq(blogPosts.published, true)))
        .limit(1);
      if (!post) throw new TRPCError({ code: 'NOT_FOUND', message: "Blog post not found" });
      await db.insert(blogComments).values({
        blogId: input.blogId,
        name: input.name,
        content: input.content,
        isAuthor: false,
      });
      clearPublicCache();
      void createNotification({
        type: "comment",
        title: `New Comment on ${post.title}`,
        subtitle: input.name,
        body: input.content,
        targetSection: "blog",
        resourceId: post.id,
      });
      return { success: true };
    }),

  reactToBlogComment: publicProcedure
    .input(z.object({
      commentId: z.number().int().positive(),
      action: z.enum(["like", "dislike", "none"]),
      previous: z.enum(["like", "dislike"]).nullable().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      await assertDbRateLimit(ctx.req, "comment-react", 40, 60 * 60 * 1000);
      await assertDbRateLimit(ctx.req, `comment-react:${input.commentId}`, 10, 60 * 60 * 1000);
      const db = await getDbOrUnavailable();
      const reactionKey = buildReactionKey(ctx.req, "comment", input.commentId);

      const [existingReaction] = await db
        .select({ reaction: contentReactions.reaction })
        .from(contentReactions)
        .where(eq(contentReactions.key, reactionKey))
        .limit(1);

      const prev = existingReaction?.reaction === "like" || existingReaction?.reaction === "dislike"
        ? existingReaction.reaction
        : null;
      const likeDelta = (input.action === "like" ? 1 : 0) - (prev === "like" ? 1 : 0);
      const dislikeDelta = (input.action === "dislike" ? 1 : 0) - (prev === "dislike" ? 1 : 0);

      if (likeDelta === 0 && dislikeDelta === 0) {
        const [existing] = await db
          .select({ likes: blogComments.likes, dislikes: blogComments.dislikes })
          .from(blogComments)
          .where(eq(blogComments.id, input.commentId))
          .limit(1);
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Comment not found" });
        return { success: true, likes: existing.likes, dislikes: existing.dislikes };
      }

      const [row] = await db.update(blogComments)
        .set({
          likes: sql`GREATEST(0, ${blogComments.likes} + ${likeDelta})`,
          dislikes: sql`GREATEST(0, ${blogComments.dislikes} + ${dislikeDelta})`,
        })
        .where(eq(blogComments.id, input.commentId))
        .returning({ likes: blogComments.likes, dislikes: blogComments.dislikes });
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Comment not found" });

      if (input.action === "none") {
        await db.delete(contentReactions).where(eq(contentReactions.key, reactionKey));
      } else {
        await db
          .insert(contentReactions)
          .values({ key: reactionKey, reaction: input.action, updatedAt: new Date().toISOString() })
          .onConflictDoUpdate({
            target: contentReactions.key,
            set: { reaction: input.action, updatedAt: new Date().toISOString() },
          });
      }

      return { success: true, likes: row.likes, dislikes: row.dislikes };
    }),

  getExperiences: publicProcedure.query(async () => {
    return cachedWithDbOrDefault(
      "experiences",
      async (db) =>
        db
          .select()
          .from(experiences)
          .orderBy(desc(experiences.isCurrent), asc(experiences.orderIndex), desc(experiences.startDate)),
      getDefaultExperiences
    );
  }),

  getProfile: publicProcedure.query(async () => {
    return cached("profile", getProfileSettings);
  }),

  // Contact form submission
  submitContact: publicProcedure
    .input(z.object({
      name: z.string().trim().min(2, "Name is required").max(100),
      email: z.string().trim().email("Valid email is required").max(320),
      subject: z.string().trim().min(3, "Subject is required").max(200),
      message: z.string().trim().min(10, "Message must be at least 10 characters").max(5000),
      website: z.string().max(200).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      // Invisible honeypot: silently drop automated bot submissions
      if (input.website?.trim()) {
        return { success: true };
      }
      await assertDbRateLimit(ctx.req, "contact", 5, 60 * 60 * 1000);
      const db = await getDbOrUnavailable();
      const [inserted] = await db
        .insert(contactMessages)
        .values({
          name: input.name,
          email: input.email,
          subject: input.subject,
          message: input.message,
        })
        .returning({ id: contactMessages.id });
      void createNotification({
        type: "message",
        title: `New Contact Message: ${input.subject}`,
        subtitle: `${input.name} (${input.email})`,
        body: input.message,
        targetSection: "messages",
        resourceId: inserted?.id,
      });
      return { success: true };
    }),
});
