import { eq } from "drizzle-orm";
import { profileSettings } from "../../drizzle/schema";
import { getDb } from "./db";
import { getDefaultProfile, withDbOrDefault } from "./defaultData";

export async function getProfileSettings() {
  return withDbOrDefault(
    async (db) => {
      const res = await db.select().from(profileSettings).limit(1);
      return res[0] ?? null;
    },
    getDefaultProfile
  );
}

export async function upsertProfileSettings(input: {
  name: string;
  title: string;
  bio: string;
  avatarUrl: string;
  cvUrl?: string | null;
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  twitterUrl?: string | null;
  email?: string | null;
  activeTheme: "devops" | "iot" | "fullstack";
}) {
  const db = await getDb();
  const existing = await db.select().from(profileSettings).limit(1);
  if (existing.length === 0) {
    await db.insert(profileSettings).values(input);
  } else {
    await db.update(profileSettings).set(input).where(eq(profileSettings.id, existing[0].id));
  }
}
