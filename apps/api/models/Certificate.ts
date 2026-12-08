import { certificates } from "../../../drizzle/schema";
import { getDb } from "./db";

export async function getCertificates() {
  const db = await getDb();
  return await db.select().from(certificates).orderBy(certificates.orderIndex);
}
