import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { skills } from "../../../../drizzle/schema";
import { eq } from "drizzle-orm";
import { clearPublicCache } from "../../services/publicCache";
import { BLOG_CATEGORIES } from "../../../../packages/shared/const";

export const skillsRouter = router({
  upsertSkill: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      name: z.string().trim().min(1, "Skill name is required").max(100),
      level: z.string().trim().max(50).optional().default(""),
      description: z.string().trim().max(1000).optional().default(""),
      category: z.enum(BLOG_CATEGORIES),
      orderIndex: z.number().int().default(0),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (input.id) {
        await db.update(skills).set({
          name: input.name,
          level: input.level || "",
          description: input.description || "",
          category: input.category,
          orderIndex: input.orderIndex,
          updatedAt: new Date().toISOString(),
        }).where(eq(skills.id, input.id));
        clearPublicCache();
        return { success: true, id: input.id };
      }
      const [row] = await db.insert(skills).values({
        name: input.name,
        level: input.level || "",
        description: input.description || "",
        category: input.category,
        orderIndex: input.orderIndex,
      }).returning({ id: skills.id });
      clearPublicCache();
      return { success: true, id: row.id };
    }),

  deleteSkill: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await db.delete(skills).where(eq(skills.id, input.id));
      clearPublicCache();
      return { success: true };
    }),
});
