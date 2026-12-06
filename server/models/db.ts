import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { sql } from "drizzle-orm";

// Strip sslmode from URL for transaction pool mode
const connectionString = process.env.DATABASE_URL
  .replace(/([?&])sslmode=[^&]*&?/, "$1")
  .replace(/[?&]$/, "");

// Disable prefetch as it is not supported for "Transaction" pool mode
const client = postgres(connectionString, { prepare: false });
const db = drizzle(client);

// Export commonly used functions
export async function getProfile() {
  return await db.select().from(/* your profile table */);
}

export async function getSkills() {
  return await db.select().from(/* your skills table */);
}

export async function getProjects() {
  return await db.select().from(/* your projects table */);
}

export async function getCertificates() {
  return await db.select().from(/* your certificates table */);
}

export async function getBlogPosts() {
  return await db.select().from(/* your blog_posts table */);
}
