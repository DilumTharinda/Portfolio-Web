import { eq, desc } from "drizzle-orm";
import { blogPosts } from "../../../drizzle/schema";
import { getDb } from "./db";

export async function getBlogPosts() {
  const db = await getDb();
  return await db.select().from(blogPosts).orderBy(desc(blogPosts.createdAt));
}

export async function getBlogPostBySlug(slug: string) {
  const db = await getDb();
  const res = await db.select().from(blogPosts).where(eq(blogPosts.slug, slug)).limit(1);
  return res[0];
}
