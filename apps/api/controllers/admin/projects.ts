import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { projects } from "../../../../drizzle/schema";
import { desc, eq } from "drizzle-orm";
import { deleteFromCloudinaryByUrl } from "../../services/cloudinary";
import { safeUrl } from "./common";

export const projectsRouter = router({
  getAdminProjects: adminProcedure.query(async () => {
    const db = await getDb();
    return db.select().from(projects).orderBy(projects.orderIndex, desc(projects.updatedAt));
  }),

  upsertProject: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      title: z.string().min(1).max(255),
      slug: z.string().min(1).max(255).regex(/^[a-z0-9-]+$/i),
      summary: z.string().max(5000).optional().nullable(),
      category: z.enum(["DevOps", "IoT", "Full Stack"]),
      imageUrl: safeUrl,
      githubUrl: safeUrl.optional().nullable(),
      liveUrl: safeUrl.optional().nullable(),
      technologies: z.string().max(1000).optional().nullable(),
      problem: z.string().max(10_000).optional().nullable(),
      architecture: z.string().max(10_000).optional().nullable(),
      impact: z.string().max(10_000).optional().nullable(),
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
});
