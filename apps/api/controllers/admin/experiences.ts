import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { experiences } from "../../../../drizzle/schema";
import { asc, desc, eq } from "drizzle-orm";
import { clearPublicCache } from "../../services/publicCache";

export const experiencesRouter = router({
  getAdminExperiences: adminProcedure.query(async () => {
    const db = await getDb();
    return db
      .select()
      .from(experiences)
      .orderBy(asc(experiences.orderIndex), desc(experiences.startDate));
  }),

  upsertExperience: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      type: z.enum(["work", "education"]).default("work"),
      role: z.string().trim().min(1, "Role or degree is required").max(255),
      organization: z.string().trim().min(1, "Organization is required").max(255),
      location: z.string().trim().max(128).optional().nullable(),
      startDate: z.string().trim().min(1, "Start date is required").max(32),
      endDate: z.string().trim().max(32).optional().nullable(),
      isCurrent: z.boolean().default(false),
      summary: z.string().trim().max(3000).optional().default(""),
      technologies: z.string().trim().max(500).optional().nullable(),
      orderIndex: z.number().int().default(0),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const values = {
        type: input.type,
        role: input.role,
        organization: input.organization,
        location: input.location || null,
        startDate: input.startDate,
        endDate: input.isCurrent ? null : input.endDate || null,
        isCurrent: input.isCurrent,
        summary: input.summary,
        technologies: input.technologies || null,
        orderIndex: input.orderIndex,
      };

      if (input.id) {
        await db
          .update(experiences)
          .set({ ...values, updatedAt: new Date().toISOString() })
          .where(eq(experiences.id, input.id));
        clearPublicCache();
        return { success: true, id: input.id };
      }

      const [row] = await db.insert(experiences).values(values).returning({ id: experiences.id });
      clearPublicCache();
      return { success: true, id: row.id };
    }),

  deleteExperience: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await db.delete(experiences).where(eq(experiences.id, input.id));
      clearPublicCache();
      return { success: true };
    }),
});
