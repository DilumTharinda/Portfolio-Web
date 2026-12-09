import { z } from "zod";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { adminProcedure, router } from "../../middleware/auth";
import { getDb } from "../../models/db";
import {
  auditLogs,
  blogComments,
  blogPosts,
  certificates,
  contactMessages,
  profileSettings,
  projects,
  skills,
} from "../../../../drizzle/schema";
import {
  createRestoreUploadSignature,
  listCloudinaryMedia,
  MEDIA_FOLDERS,
} from "../../services/cloudinary";

const downloadBackupInputSchema = z
  .object({
    includeContent: z.boolean().default(true),
    includeMessages: z.boolean().default(true),
    includeAuditLogs: z.boolean().default(false),
    includeMediaManifest: z.boolean().default(true),
  })
  .optional();

const restoreProfileSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().min(1).max(255),
  title: z.string().min(1).max(255),
  bio: z.string(),
  avatarUrl: z.string(),
  githubUrl: z.string().nullable().optional(),
  linkedinUrl: z.string().nullable().optional(),
  twitterUrl: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  cvUrl: z.string().nullable().optional(),
  activeTheme: z.string().max(32).default("devops"),
});

const restoreSkillSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().min(1).max(128),
  level: z.string().max(64),
  description: z.string(),
  category: z.string().max(32),
  orderIndex: z.number().int().default(0),
});

const restoreProjectSchema = z.object({
  id: z.number().int().positive().optional(),
  title: z.string().min(1).max(255),
  slug: z.string().min(1).max(255),
  summary: z.string().default(""),
  category: z.string().max(32),
  imageUrl: z.string().default(""),
  githubUrl: z.string().nullable().optional(),
  liveUrl: z.string().nullable().optional(),
  technologies: z.string().nullable().optional(),
  problem: z.string().nullable().optional(),
  architecture: z.string().nullable().optional(),
  impact: z.string().nullable().optional(),
  status: z.string().max(16).default("Published"),
  featured: z.boolean().default(false),
  orderIndex: z.number().int().default(0),
});

const restoreCertificateSchema = z.object({
  id: z.number().int().positive().optional(),
  title: z.string().min(1).max(255),
  issuer: z.string().min(1).max(255),
  credentialId: z.string().nullable().optional(),
  issueDate: z.string().max(64),
  expiryDate: z.string().nullable().optional(),
  verificationUrl: z.string().nullable().optional(),
  badgeUrl: z.string().nullable().optional(),
  category: z.string().max(32).default("General"),
  orderIndex: z.number().int().default(0),
});

const restoreBlogPostSchema = z.object({
  id: z.number().int().positive().optional(),
  title: z.string().min(1).max(255),
  slug: z.string().min(1).max(255),
  summary: z.string().default(""),
  content: z.string().default(""),
  category: z.string().max(32),
  tags: z.string().nullable().optional(),
  coverImage: z.string().nullable().optional(),
  published: z.boolean().default(true),
  readTime: z.string().max(32).default("5 min read"),
  likes: z.number().int().min(0).default(0),
});

const restoreBlogCommentSchema = z.object({
  id: z.number().int().positive().optional(),
  blogId: z.number().int().positive(),
  name: z.string().min(1).max(255),
  content: z.string().min(1),
});

const restoreContactMessageSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().min(1).max(255),
  email: z.string().max(320),
  subject: z.string().max(255),
  message: z.string(),
  read: z.boolean().default(false),
});

export const restoreBackupInputSchema = z.object({
  mode: z.enum(["merge", "replace"]).default("merge"),
  data: z.object({
    profileSettings: z.array(restoreProfileSchema).max(20).optional(),
    skills: z.array(restoreSkillSchema).max(500).optional(),
    projects: z.array(restoreProjectSchema).max(500).optional(),
    certificates: z.array(restoreCertificateSchema).max(500).optional(),
    blogPosts: z.array(restoreBlogPostSchema).max(500).optional(),
    blogComments: z.array(restoreBlogCommentSchema).max(5000).optional(),
    contactMessages: z.array(restoreContactMessageSchema).max(5000).optional(),
  }),
});

export const backupRouter = router({
  getBackupOverview: adminProcedure.query(async () => {
    const db = await getDb();
    const [
      [profileCount],
      [skillsCount],
      [projectsCount],
      [certificatesCount],
      [blogPostsCount],
      [blogCommentsCount],
      [messagesCount],
      [auditLogsCount],
      [lastBackupRow],
      media,
    ] = await Promise.all([
      db.select({ total: count() }).from(profileSettings),
      db.select({ total: count() }).from(skills),
      db.select({ total: count() }).from(projects),
      db.select({ total: count() }).from(certificates),
      db.select({ total: count() }).from(blogPosts),
      db.select({ total: count() }).from(blogComments),
      db.select({ total: count() }).from(contactMessages),
      db.select({ total: count() }).from(auditLogs),
      db
        .select({ occurredAt: auditLogs.occurredAt, action: auditLogs.action })
        .from(auditLogs)
        .where(and(eq(auditLogs.category, "backups"), eq(auditLogs.outcome, "success")))
        .orderBy(desc(auditLogs.occurredAt))
        .limit(1),
      listCloudinaryMedia(),
    ]);

    const counts = {
      profileSettings: Number(profileCount?.total ?? 0),
      skills: Number(skillsCount?.total ?? 0),
      projects: Number(projectsCount?.total ?? 0),
      certificates: Number(certificatesCount?.total ?? 0),
      blogPosts: Number(blogPostsCount?.total ?? 0),
      blogComments: Number(blogCommentsCount?.total ?? 0),
      contactMessages: Number(messagesCount?.total ?? 0),
      auditLogs: Number(auditLogsCount?.total ?? 0),
    };

    const totalContentRecords =
      counts.profileSettings +
      counts.skills +
      counts.projects +
      counts.certificates +
      counts.blogPosts +
      counts.blogComments +
      counts.contactMessages;

    return {
      counts,
      totalContentRecords,
      lastBackupAt: lastBackupRow?.occurredAt ?? null,
      media: {
        configured: media.configured,
        count: media.items.length,
        totalBytes: media.totalBytes,
      },
    };
  }),

  downloadBackup: adminProcedure
    .input(downloadBackupInputSchema)
    .mutation(async ({ input }) => {
      const opts = {
        includeContent: input?.includeContent ?? true,
        includeMessages: input?.includeMessages ?? true,
        includeAuditLogs: input?.includeAuditLogs ?? false,
        includeMediaManifest: input?.includeMediaManifest ?? true,
      };

      const db = await getDb();
      const [
        profileRows,
        skillRows,
        projectRows,
        certificateRows,
        blogPostRows,
        blogCommentRows,
        messageRows,
        auditRows,
        media,
      ] = await Promise.all([
        opts.includeContent ? db.select().from(profileSettings) : Promise.resolve([]),
        opts.includeContent ? db.select().from(skills) : Promise.resolve([]),
        opts.includeContent ? db.select().from(projects) : Promise.resolve([]),
        opts.includeContent ? db.select().from(certificates) : Promise.resolve([]),
        opts.includeContent ? db.select().from(blogPosts) : Promise.resolve([]),
        opts.includeContent ? db.select().from(blogComments) : Promise.resolve([]),
        opts.includeMessages ? db.select().from(contactMessages) : Promise.resolve([]),
        opts.includeAuditLogs
          ? db.select().from(auditLogs).orderBy(desc(auditLogs.occurredAt)).limit(5000)
          : Promise.resolve([]),
        opts.includeMediaManifest
          ? listCloudinaryMedia()
          : Promise.resolve({ configured: false, items: [], totalBytes: 0 }),
      ]);

      return {
        exportedAt: new Date().toISOString(),
        version: "2.0.0",
        source: "supabase-postgresql",
        options: opts,
        // Note: `users` table is intentionally excluded from browser backups for security.
        profileSettings: profileRows,
        skills: skillRows,
        projects: projectRows,
        certificates: certificateRows,
        blogPosts: blogPostRows,
        blogComments: blogCommentRows,
        contactMessages: messageRows,
        auditLogs: auditRows,
        mediaManifest: media.items,
      };
    }),

  getMediaRestoreSignature: adminProcedure
    .input(
      z.object({
        folder: z.enum(MEDIA_FOLDERS),
        publicId: z.string().min(1).max(255),
        resourceType: z.enum(["image", "raw", "video"]),
        overwrite: z.boolean().default(false),
      })
    )
    .mutation(({ input }) => {
      return createRestoreUploadSignature(input);
    }),

  restoreBackup: adminProcedure
    .input(restoreBackupInputSchema)
    .mutation(async ({ input }) => {
      const db = await getDb();
      const { mode, data } = input;
      const counts = {
        profileSettings: 0,
        skills: 0,
        projects: 0,
        certificates: 0,
        blogPosts: 0,
        blogComments: 0,
        contactMessages: 0,
      };

      await db.transaction(async tx => {
        if (data.profileSettings) {
          if (mode === "replace") await tx.delete(profileSettings);
          for (const row of data.profileSettings) {
            const values = {
              name: row.name,
              title: row.title,
              bio: row.bio,
              avatarUrl: row.avatarUrl,
              githubUrl: row.githubUrl ?? null,
              linkedinUrl: row.linkedinUrl ?? null,
              twitterUrl: row.twitterUrl ?? null,
              email: row.email ?? null,
              cvUrl: row.cvUrl ?? null,
              activeTheme: row.activeTheme,
              updatedAt: new Date().toISOString(),
            };
            if (row.id) {
              await tx
                .insert(profileSettings)
                .values({ id: row.id, ...values })
                .onConflictDoUpdate({ target: profileSettings.id, set: values });
            } else {
              await tx.insert(profileSettings).values(values);
            }
            counts.profileSettings += 1;
          }
        }

        if (data.skills) {
          if (mode === "replace") await tx.delete(skills);
          for (const row of data.skills) {
            const values = {
              name: row.name,
              level: row.level,
              description: row.description,
              category: row.category,
              orderIndex: row.orderIndex,
            };
            if (row.id) {
              await tx
                .insert(skills)
                .values({ id: row.id, ...values })
                .onConflictDoUpdate({ target: skills.id, set: values });
            } else {
              await tx.insert(skills).values(values);
            }
            counts.skills += 1;
          }
        }

        if (data.projects) {
          if (mode === "replace") await tx.delete(projects);
          for (const row of data.projects) {
            const values = {
              title: row.title,
              slug: row.slug,
              summary: row.summary,
              category: row.category,
              imageUrl: row.imageUrl,
              githubUrl: row.githubUrl ?? null,
              liveUrl: row.liveUrl ?? null,
              technologies: row.technologies ?? null,
              problem: row.problem ?? null,
              architecture: row.architecture ?? null,
              impact: row.impact ?? null,
              status: row.status,
              featured: row.featured,
              orderIndex: row.orderIndex,
              updatedAt: new Date().toISOString(),
            };
            await tx
              .insert(projects)
              .values(row.id ? { id: row.id, ...values } : values)
              .onConflictDoUpdate({ target: projects.slug, set: values });
            counts.projects += 1;
          }
        }

        if (data.certificates) {
          if (mode === "replace") await tx.delete(certificates);
          for (const row of data.certificates) {
            const values = {
              title: row.title,
              issuer: row.issuer,
              credentialId: row.credentialId ?? null,
              issueDate: row.issueDate,
              expiryDate: row.expiryDate ?? null,
              verificationUrl: row.verificationUrl ?? null,
              badgeUrl: row.badgeUrl ?? null,
              category: row.category,
              orderIndex: row.orderIndex,
            };
            if (row.id) {
              await tx
                .insert(certificates)
                .values({ id: row.id, ...values })
                .onConflictDoUpdate({ target: certificates.id, set: values });
            } else {
              await tx.insert(certificates).values(values);
            }
            counts.certificates += 1;
          }
        }

        if (data.blogPosts) {
          if (mode === "replace") await tx.delete(blogPosts);
          for (const row of data.blogPosts) {
            const values = {
              title: row.title,
              slug: row.slug,
              summary: row.summary,
              content: row.content,
              category: row.category,
              tags: row.tags ?? null,
              coverImage: row.coverImage ?? null,
              published: row.published,
              readTime: row.readTime,
              likes: row.likes,
              updatedAt: new Date().toISOString(),
            };
            await tx
              .insert(blogPosts)
              .values(row.id ? { id: row.id, ...values } : values)
              .onConflictDoUpdate({ target: blogPosts.slug, set: values });
            counts.blogPosts += 1;
          }
        }

        if (data.blogComments) {
          if (mode === "replace") await tx.delete(blogComments);
          for (const row of data.blogComments) {
            const values = {
              blogId: row.blogId,
              name: row.name,
              content: row.content,
            };
            if (row.id) {
              await tx
                .insert(blogComments)
                .values({ id: row.id, ...values })
                .onConflictDoUpdate({ target: blogComments.id, set: values });
            } else {
              await tx.insert(blogComments).values(values);
            }
            counts.blogComments += 1;
          }
        }

        if (data.contactMessages) {
          if (mode === "replace") await tx.delete(contactMessages);
          for (const row of data.contactMessages) {
            const values = {
              name: row.name,
              email: row.email,
              subject: row.subject,
              message: row.message,
              read: row.read,
            };
            if (row.id) {
              await tx
                .insert(contactMessages)
                .values({ id: row.id, ...values })
                .onConflictDoUpdate({ target: contactMessages.id, set: values });
            } else {
              await tx.insert(contactMessages).values(values);
            }
            counts.contactMessages += 1;
          }
        }

        // Resync serial sequences so future inserts never collide with restored IDs
        const tablesToResync = [
          "profile_settings",
          "skills",
          "projects",
          "certificates",
          "blog_posts",
          "blog_comments",
          "contact_messages",
        ];
        for (const tbl of tablesToResync) {
          await tx.execute(
            sql.raw(
              `SELECT setval(pg_get_serial_sequence('${tbl}', 'id'), COALESCE((SELECT MAX(id) FROM ${tbl}), 1), (SELECT COUNT(*) > 0 FROM ${tbl}))`
            )
          );
        }
      });

      return { success: true, mode, counts };
    }),
});
