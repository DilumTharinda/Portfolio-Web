import { adminProcedure, router } from "../../middleware/auth";
import { getDb } from "../../models/db";
import { contactMessages } from "../../../../drizzle/schema";
import { desc } from "drizzle-orm";

export const messagesRouter = router({
  getContactMessages: adminProcedure.query(async () => {
    const db = await getDb();
    return await db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt));
  }),
});
