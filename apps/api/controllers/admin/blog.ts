import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { blogComments, blogPosts } from "../../../../drizzle/schema";
import { desc, eq, sql } from "drizzle-orm";
import { deleteFromCloudinaryByUrl } from "../../services/cloudinary";
import { clearPublicCache } from "../../services/publicCache";
import { getProfileSettings } from "../../models/ProfileSetting";
import { BLOG_CATEGORIES, normalizeBlogCategory, type BlogAttachment } from "../../../../packages/shared/const";
import { TRPCError } from "@trpc/server";
import { safeUrl } from "./common";

const attachmentSchema = z.object({
  name: z.string().trim().min(1).max(255),
  url: safeUrl,
  mimeType: z.string().trim().max(160).default("application/octet-stream"),
  size: z.number().int().min(0).max(50 * 1024 * 1024).default(0),
  kind: z.enum(["image", "pdf", "word", "excel", "powerpoint", "file"]).default("file"),
});

function slugifyTitle(title: string) {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `post-${Date.now()}`;
}

export const blogRouter = router({
  getAdminBlogPosts: adminProcedure.query(async () => {
    const db = await getDb();
    const [posts, commentCounts] = await Promise.all([
      db.select().from(blogPosts).orderBy(desc(blogPosts.createdAt)),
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
      status: (post.status as "Draft" | "Published" | "Archived") || (post.published ? "Published" : "Draft"),
      externalUrl: post.externalUrl ?? null,
      attachments: Array.isArray(post.attachments) ? post.attachments : ([] as BlogAttachment[]),
      dislikes: post.dislikes ?? 0,
      commentCount: countMap.get(post.id) ?? 0,
    }));
  }),

  upsertBlogPost: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      title: z.string().trim().min(1, "Title is required").max(255),
      slug: z.string().trim().max(255).regex(/^[a-z0-9-]*$/i).optional(),
      summary: z.string().trim().min(1, "Summary is required").max(2000),
      content: z.string().trim().min(1, "Content is required").max(200_000),
      category: z.enum(BLOG_CATEGORIES),
      tags: z.string().max(500).optional().nullable(),
      coverImage: safeUrl.optional().nullable(),
      externalUrl: safeUrl.optional().nullable(),
      attachments: z.array(attachmentSchema).max(15).optional().default([]),
      status: z.enum(["Draft", "Published", "Archived"]).default("Published"),
      published: z.boolean().optional(),
      readTime: z.string().trim().max(32).optional().nullable(),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const status = input.status ?? (input.published === false ? "Draft" : "Published");
      const published = status === "Published";
      const estimatedMins = Math.max(1, Math.ceil(input.content.trim().split(/\s+/).filter(Boolean).length / 200));
      const readTime = input.readTime?.trim() || `${estimatedMins} min read`;
      const attachments: BlogAttachment[] = input.attachments ?? [];

      if (input.id) {
        const [existing] = await db
          .select({
            coverImage: blogPosts.coverImage,
            slug: blogPosts.slug,
            attachments: blogPosts.attachments,
          })
          .from(blogPosts)
          .where(eq(blogPosts.id, input.id))
          .limit(1);
        const slug = input.slug?.trim() || existing?.slug || slugifyTitle(input.title);
        const values = {
          title: input.title,
          slug,
          summary: input.summary,
          content: input.content,
          category: input.category,
          tags: input.tags?.trim() || null,
          coverImage: input.coverImage || null,
          externalUrl: input.externalUrl || null,
          attachments,
          status,
          published,
          readTime,
        };
        await db
          .update(blogPosts)
          .set({ ...values, updatedAt: new Date().toISOString() })
          .where(eq(blogPosts.id, input.id));
        if (existing?.coverImage && existing.coverImage !== values.coverImage) {
          await deleteFromCloudinaryByUrl(existing.coverImage);
        }
        const prevAttachments = Array.isArray(existing?.attachments) ? existing.attachments : [];
        const nextUrlSet = new Set(attachments.map(a => a.url));
        for (const prev of prevAttachments) {
          if (prev?.url && !nextUrlSet.has(prev.url)) {
            await deleteFromCloudinaryByUrl(prev.url);
          }
        }
        clearPublicCache();
        return { success: true, id: input.id };
      }

      // Generate a unique slug for new posts
      const baseSlug = input.slug?.trim() || slugifyTitle(input.title);
      const [slugConflict] = await db
        .select({ id: blogPosts.id })
        .from(blogPosts)
        .where(eq(blogPosts.slug, baseSlug))
        .limit(1);
      const finalSlug = slugConflict ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

      const [row] = await db
        .insert(blogPosts)
        .values({
          title: input.title,
          slug: finalSlug,
          summary: input.summary,
          content: input.content,
          category: input.category,
          tags: input.tags?.trim() || null,
          coverImage: input.coverImage || null,
          externalUrl: input.externalUrl || null,
          attachments,
          status,
          published,
          readTime,
        })
        .returning({ id: blogPosts.id });
      clearPublicCache();
      return { success: true, id: row.id };
    }),

  deleteBlogPost: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const [existing] = await db
        .select({
          coverImage: blogPosts.coverImage,
          attachments: blogPosts.attachments,
        })
        .from(blogPosts)
        .where(eq(blogPosts.id, input.id))
        .limit(1);
      await db.delete(blogComments).where(eq(blogComments.blogId, input.id));
      await db.delete(blogPosts).where(eq(blogPosts.id, input.id));
      await deleteFromCloudinaryByUrl(existing?.coverImage);
      const prevAttachments = Array.isArray(existing?.attachments) ? existing.attachments : [];
      for (const att of prevAttachments) {
        if (att?.url) {
          await deleteFromCloudinaryByUrl(att.url);
        }
      }
      clearPublicCache();
      return { success: true };
    }),

  getAdminBlogComments: adminProcedure
    .input(z.object({ blogId: z.number().int().positive().optional() }).optional())
    .query(async ({ input }) => {
      const db = await getDb();
      const [comments, posts] = await Promise.all([
        input?.blogId
          ? db.select().from(blogComments).where(eq(blogComments.blogId, input.blogId)).orderBy(desc(blogComments.createdAt))
          : db.select().from(blogComments).orderBy(desc(blogComments.createdAt)),
        db.select({ id: blogPosts.id, title: blogPosts.title, slug: blogPosts.slug }).from(blogPosts),
      ]);
      const postMap = new Map(posts.map(p => [p.id, p]));
      return comments.map(c => ({
        ...c,
        likes: c.likes ?? 0,
        dislikes: c.dislikes ?? 0,
        isAuthor: c.isAuthor ?? false,
        postTitle: postMap.get(c.blogId)?.title ?? "Deleted Post",
        postSlug: postMap.get(c.blogId)?.slug ?? null,
      }));
    }),

  addAdminBlogComment: adminProcedure
    .input(z.object({
      blogId: z.number().int().positive(),
      content: z.string().trim().min(2, "Reply cannot be empty").max(1000),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const [post] = await db
        .select({ id: blogPosts.id })
        .from(blogPosts)
        .where(eq(blogPosts.id, input.blogId))
        .limit(1);
      if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "Blog post not found" });
      const profile = await getProfileSettings();
      const authorName = profile?.name?.trim() || "Author";
      const [created] = await db
        .insert(blogComments)
        .values({
          blogId: input.blogId,
          name: authorName,
          content: input.content,
          isAuthor: true,
        })
        .returning({ id: blogComments.id });
      clearPublicCache();
      return { success: true, id: created.id };
    }),

  deleteBlogComment: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await db.delete(blogComments).where(eq(blogComments.id, input.id));
      clearPublicCache();
      return { success: true };
    }),
});
