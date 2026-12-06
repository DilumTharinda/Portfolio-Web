import { publicProcedure, router } from "../middleware/auth";
import { z } from "zod";
import { getDb } from "../models/db";
import { projects, certificates, blogPosts, contactMessages, skills, blogComments } from "../../drizzle/schema";
import { eq, desc } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { getProfileSettings } from "../models/ProfileSetting";
import {
  getDefaultBlogPosts,
  getDefaultCertificates,
  getDefaultProjects,
  withDbOrDefault,
} from "../models/defaultData";

export const portfolioRouter = router({
  // Public getters
  getProjects: publicProcedure.query(async () => {
    return withDbOrDefault(
      (db) => db.select().from(projects).orderBy(projects.orderIndex),
      getDefaultProjects
    );
  }),

  getProjectBySlug: publicProcedure.input(z.object({ slug: z.string() })).query(async ({ input }) => {
    return withDbOrDefault(
      async (db) => {
        const res = await db.select().from(projects).where(eq(projects.slug, input.slug)).limit(1);
        return res[0] || null;
      },
      () => getDefaultProjects().find((p) => p.slug === input.slug) ?? null
    );
  }),

  getCertificates: publicProcedure.query(async () => {
    return withDbOrDefault(
      (db) => db.select().from(certificates).orderBy(certificates.orderIndex),
      getDefaultCertificates
    );
  }),

  getBlogPosts: publicProcedure.query(async () => {
    return withDbOrDefault(
      (db) => db.select().from(blogPosts).orderBy(desc(blogPosts.createdAt)),
      getDefaultBlogPosts
    );
  }),

  getBlogPostBySlug: publicProcedure.input(z.object({ slug: z.string() })).query(async ({ input }) => {
    return withDbOrDefault(
      async (db) => {
        const res = await db.select().from(blogPosts).where(eq(blogPosts.slug, input.slug)).limit(1);
        return res[0] || null;
      },
      () => getDefaultBlogPosts().find((p) => p.slug === input.slug) ?? null
    );
  }),

  likeBlogPost: publicProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => {
    const db = await getDb();
    const post = await db.select().from(blogPosts).where(eq(blogPosts.id, input.id)).limit(1);
    if (!post[0]) throw new TRPCError({ code: 'NOT_FOUND' });
    await db.update(blogPosts)
      .set({ likes: post[0].likes + 1 })
      .where(eq(blogPosts.id, input.id));
    return { success: true, likes: post[0].likes + 1 };
  }),

  getBlogComments: publicProcedure.input(z.object({ blogId: z.number() })).query(async ({ input }) => {
    return withDbOrDefault(
      (db) => db.select().from(blogComments).where(eq(blogComments.blogId, input.blogId)).orderBy(desc(blogComments.createdAt)),
      () => []
    );
  }),

  addBlogComment: publicProcedure
    .input(z.object({
      blogId: z.number(),
      name: z.string().min(2, "Name is required").max(100),
      content: z.string().min(2, "Comment is required").max(1000),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await db.insert(blogComments).values({
        blogId: input.blogId,
        name: input.name,
        content: input.content,
      });
      return { success: true };
    }),

  getSkills: publicProcedure.query(async () => {
    return withDbOrDefault(
      (db) => db.select().from(skills).orderBy(skills.orderIndex),
      () => []
    );
  }),

  getProfile: publicProcedure.query(async () => {
    return await getProfileSettings();
  }),

  // Contact form submission
  submitContact: publicProcedure
    .input(z.object({
      name: z.string().min(2, "Name is required"),
      email: z.string().email("Valid email is required"),
      subject: z.string().min(3, "Subject is required"),
      message: z.string().min(10, "Message must be at least 10 characters"),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await db.insert(contactMessages).values({
        name: input.name,
        email: input.email,
        subject: input.subject,
        message: input.message,
      });
      return { success: true };
    }),
});
