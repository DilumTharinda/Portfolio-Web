import { protectedProcedure, router } from "../middleware/auth";
import { z } from "zod";
import { getDb } from "../models/db";
import { users, projects, certificates, blogPosts, blogComments, contactMessages, profileSettings, skills } from "../../drizzle/schema";
import { eq, desc } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { upsertProfileSettings } from "../models/ProfileSetting";
import {
  createUploadSignature,
  deleteFromCloudinaryByUrl,
  MEDIA_FOLDERS,
} from "../services/cloudinary";

// Admin check middleware
const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== 'admin') {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Admin access required' });
  }
  return next({ ctx });
});

export const adminRouter = router({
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

  upsertSkill: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      name: z.string(),
      level: z.string(),
      description: z.string(),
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
      title: z.string(),
      slug: z.string(),
      summary: z.string().optional().nullable(),
      category: z.enum(["DevOps", "IoT", "Full Stack"]),
      imageUrl: z.string(),
      githubUrl: z.string().optional().nullable(),
      liveUrl: z.string().optional().nullable(),
      technologies: z.string().optional().nullable(),
      problem: z.string().optional().nullable(),
      architecture: z.string().optional().nullable(),
      impact: z.string().optional().nullable(),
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
        featured: input.featured,
        orderIndex: input.orderIndex,
      };

      const db = await getDb();
      if (input.id) {
        const [existing] = await db
          .select({ imageUrl: projects.imageUrl })
          .from(projects)
          .where(eq(projects.id, input.id))
          .limit(1);
        await db.update(projects).set(values).where(eq(projects.id, input.id));
        if (existing?.imageUrl && existing.imageUrl !== values.imageUrl) {
          await deleteFromCloudinaryByUrl(existing.imageUrl);
        }
        return { success: true, id: input.id };
      }
      const [row] = await db.insert(projects).values(values).returning({ id: projects.id });
      return { success: true, id: row.id };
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
      title: z.string(),
      issuer: z.string(),
      credentialId: z.string().optional().nullable(),
      issueDate: z.string(),
      expiryDate: z.string().optional().nullable(),
      verificationUrl: z.string().optional().nullable(),
      badgeUrl: z.string().optional().nullable(),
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
      title: z.string(),
      slug: z.string(),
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
      avatarUrl: z.string(),
      cvUrl: z.string().optional().nullable(),
      githubUrl: z.string().optional().nullable(),
      linkedinUrl: z.string().optional().nullable(),
      twitterUrl: z.string().optional().nullable(),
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
