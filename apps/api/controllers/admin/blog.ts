import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { blogComments, blogPosts } from "../../../../drizzle/schema";
import { desc, eq, sql } from "drizzle-orm";
import { deleteFromCloudinaryByUrl } from "../../services/cloudinary";
import { clearPublicCache } from "../../services/publicCache";
import { getProfileSettings } from "../../models/ProfileSetting";
import { BLOG_CATEGORIES, normalizeBlogCategory } from "../../../../packages/shared/const";
import { TRPCError } from "@trpc/server";
import { safeUrl } from "./common";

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
      dislikes: post.dislikes ?? 0,
      commentCount: countMap.get(post.id) ?? 0,
    }));
  }),

  upsertBlogPost: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      title: z.string().trim().min(1).max(255),
      slug: z.string().trim().min(1).max(255).regex(/^[a-z0-9-]+$/i),
      summary: z.string().trim().max(2000).optional().nullable(),
      content: z.string().max(200_000),
      category: z.enum(BLOG_CATEGORIES),
      tags: z.string().max(500).optional().nullable(),
      coverImage: safeUrl.optional().nullable(),
      published: z.boolean().default(true),
      readTime: z.string().trim().max(32).default("5 min read"),
    }))
    .mutation(async ({ input }) => {
      const values = {
        title: input.title,
        slug: input.slug,
        summary: input.summary || "",
        content: input.content,
        category: input.category,
        tags: input.tags?.trim() || null,
        coverImage: input.coverImage || null,
        published: input.published,
        readTime: input.readTime || "5 min read",
      };

      const db = await getDb();
      if (input.id) {
        const [existing] = await db
          .select({ coverImage: blogPosts.coverImage })
          .from(blogPosts)
          .where(eq(blogPosts.id, input.id))
          .limit(1);
        await db
          .update(blogPosts)
          .set({ ...values, updatedAt: new Date().toISOString() })
          .where(eq(blogPosts.id, input.id));
        if (existing?.coverImage && existing.coverImage !== values.coverImage) {
          await deleteFromCloudinaryByUrl(existing.coverImage);
        }
        clearPublicCache();
        return { success: true, id: input.id };
      }
      const [row] = await db.insert(blogPosts).values(values).returning({ id: blogPosts.id });
      clearPublicCache();
      return { success: true, id: row.id };
    }),

  deleteBlogPost: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const [existing] = await db
        .select({ coverImage: blogPosts.coverImage })
        .from(blogPosts)
        .where(eq(blogPosts.id, input.id))
        .limit(1);
      await db.delete(blogComments).where(eq(blogComments.blogId, input.id));
      await db.delete(blogPosts).where(eq(blogPosts.id, input.id));
      await deleteFromCloudinaryByUrl(existing?.coverImage);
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
