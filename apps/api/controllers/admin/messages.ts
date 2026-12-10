import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { contactMessages } from "../../../../drizzle/schema";
import { desc, eq } from "drizzle-orm";

export const messagesRouter = router({
  getContactMessages: adminProcedure.query(async () => {
    const db = await getDb();
    return await db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt));
  }),

  updateContactMessageStatus: adminProcedure
    .input(z.object({
      id: z.number().int().positive(),
      read: z.boolean().optional(),
      archived: z.boolean().optional(),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const patch: Partial<{ read: boolean; archived: boolean }> = {};
      if (typeof input.read === "boolean") patch.read = input.read;
      if (typeof input.archived === "boolean") patch.archived = input.archived;
      if (Object.keys(patch).length > 0) {
        await db.update(contactMessages).set(patch).where(eq(contactMessages.id, input.id));
      }
      return { success: true };
    }),

  markAllMessagesRead: adminProcedure.mutation(async () => {
    const db = await getDb();
    await db.update(contactMessages).set({ read: true }).where(eq(contactMessages.read, false));
    return { success: true };
  }),

  deleteContactMessage: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await db.delete(contactMessages).where(eq(contactMessages.id, input.id));
      return { success: true };
    }),
});
