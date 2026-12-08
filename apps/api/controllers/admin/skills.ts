import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { skills } from "../../../../drizzle/schema";
import { eq } from "drizzle-orm";

export const skillsRouter = router({
  upsertSkill: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      name: z.string().min(1).max(100),
      level: z.string().max(50),
      description: z.string().max(1000),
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
});
