import { eq } from "drizzle-orm";
import { projects } from "../../../drizzle/schema";
import { getDb } from "./db";

export async function getProjects() {
  const db = await getDb();
  return await db.select().from(projects).orderBy(projects.orderIndex);
}

export async function getProjectBySlug(slug: string) {
  const db = await getDb();
  const res = await db.select().from(projects).where(eq(projects.slug, slug)).limit(1);
  return res[0];
}
