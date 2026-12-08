import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { blogPosts } from "../../../../drizzle/schema";
import { desc, eq } from "drizzle-orm";
import { deleteFromCloudinaryByUrl } from "../../services/cloudinary";
import { safeUrl } from "./common";

export const blogRouter = router({
  getAdminBlogPosts: adminProcedure.query(async () => {
    const db = await getDb();
    return db.select().from(blogPosts).orderBy(desc(blogPosts.createdAt));
  }),

  upsertBlogPost: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      title: z.string().min(1).max(255),
      slug: z.string().min(1).max(255).regex(/^[a-z0-9-]+$/i),
      summary: z.string().max(2000).optional().nullable(),
      content: z.string().max(200_000),
      category: z.enum(["DevOps", "IoT", "Full Stack", "Architecture"]),
      tags: z.string().max(500).optional().nullable(),
      coverImage: safeUrl.optional().nullable(),
      published: z.boolean().default(true),
      readTime: z.string().max(32).default("5 min read"),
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
});
