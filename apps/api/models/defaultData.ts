import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDb } from "./db";
import { cached } from "../services/publicCache";
import type { BlogPost, Certificate, Experience, Project } from "../../../drizzle/schema";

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
  name: "Dilum Tharinda",
  title: "Aspiring DevOps Engineer | Full-Stack Developer & IoT Enthusiast",
  bio: "IT undergraduate at the University of Kelaniya (Department of Industrial Management), passionate about modern software architecture, systems automation, cloud ecosystems, and full-stack web development. Experienced with the MERN stack, MySQL, and microcontrollers (Arduino/ESP32), with a focus on DevOps and hardware integration.",
  avatarUrl: "",
  cvUrl: null as string | null,
  githubUrl: "https://github.com/DilumTharinda",
  linkedinUrl: "https://www.linkedin.com/in/dilumtharinda/",
  twitterUrl: "https://www.youtube.com/@TechnicalBroSL",
  email: "",
  activeTheme: "devops" as const,
};

export function getDefaultProfile() {
  const profiles = readJsonData<Array<typeof DEFAULT_PROFILE>>("profileSettings.json", []);
  return profiles[0] ?? DEFAULT_PROFILE;
}

export function getDefaultProjects() {
  return readJsonData<Project[]>("projects.json", []);
}

export function getDefaultCertificates() {
  return readJsonData<Certificate[]>("certificates.json", []);
}

export function getDefaultBlogPosts() {
  return readJsonData<BlogPost[]>("blogPosts.json", []);
}

export function getDefaultExperiences() {
  return readJsonData<Experience[]>("experiences.json", []);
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
