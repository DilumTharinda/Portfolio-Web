import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDb } from "./db";
import { cached } from "../services/publicCache";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readJsonData<T>(filename: string, fallback: T): T {
  const candidates = [
    path.resolve(__dirname, "../data", filename),
    path.resolve(process.cwd(), "apps/api/data", filename),
    path.resolve(process.cwd(), "data", filename),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      try {
        return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
      } catch (err) {
        console.warn(`[DefaultData] Failed to parse ${filePath}:`, err);
      }
    }
  }

  return fallback;
}

export const DEFAULT_PROFILE = {
  name: "Alex Chen",
  title: "DevOps, IoT & Full Stack Principal Engineer",
  bio: "Senior systems and cloud architect specializing in resilient multi-cloud infrastructure, industrial IoT edge telemetry pipelines, and high-throughput web platforms.",
  avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=400&auto=format&fit=crop",
  cvUrl: null as string | null,
  githubUrl: "https://github.com/executive-chen",
  linkedinUrl: "https://linkedin.com/in/alex-chen-devops",
  twitterUrl: "https://twitter.com/alexchen_eng",
  email: "alex.chen@executive-tech.io",
  activeTheme: "devops" as const,
};

export function getDefaultProfile() {
  const profiles = readJsonData<Array<typeof DEFAULT_PROFILE>>("profileSettings.json", []);
  return profiles[0] ?? DEFAULT_PROFILE;
}

export function getDefaultProjects() {
  return readJsonData<any[]>("projects.json", []);
}

export function getDefaultCertificates() {
  return readJsonData<any[]>("certificates.json", []);
}

export function getDefaultBlogPosts() {
  return readJsonData<any[]>("blogPosts.json", []);
}

export function getDefaultExperiences() {
  return readJsonData<any[]>("experiences.json", []);
}

function formatDbError(err: unknown): string {
  const e = err as Error & { code?: string; cause?: Error & { code?: string } };
  const root = e?.cause ?? e;
  const code = root?.code || e?.code;
  const msg = root?.message || e?.message || String(err);
  return code ? `[${code}] ${msg}` : msg;
}

/**
 * Runs a query against Supabase PostgreSQL.
 * If the database connects and the query succeeds, only Supabase data is returned.
 * If the database cannot connect, falls back to the provided default data.
 */
export async function withDbOrDefault<T>(
  queryFn: (db: Awaited<ReturnType<typeof getDb>>) => Promise<T>,
  fallbackFn: () => T | Promise<T>
): Promise<T> {
  try {
    const db = await getDb();
    return await queryFn(db);
  } catch (err) {
    console.warn("[Database] Not connected, loading default data:", formatDbError(err));
    return await fallbackFn();
  }
}

/**
 * Like withDbOrDefault, but successful DB results are cached briefly.
 * Fallback (default) data is never cached, so recovery is immediate.
 */
export async function cachedWithDbOrDefault<T>(
  key: string,
  queryFn: (db: Awaited<ReturnType<typeof getDb>>) => Promise<T>,
  fallbackFn: () => T | Promise<T>
): Promise<T> {
  try {
    return await cached(key, async () => queryFn(await getDb()));
  } catch (err) {
    console.warn("[Database] Not connected, loading default data:", formatDbError(err));
    return await fallbackFn();
  }
}
