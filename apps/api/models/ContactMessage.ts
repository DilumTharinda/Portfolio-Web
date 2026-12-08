import { desc } from "drizzle-orm";
import { contactMessages } from "../../../drizzle/schema";
import { getDb } from "./db";

export async function getContactMessages() {
  const db = await getDb();
  return await db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt));
}
