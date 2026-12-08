import { eq } from "drizzle-orm";
import { profileSettings } from "../../../drizzle/schema";
import { getDb } from "./db";
import { DEFAULT_PROFILE, getDefaultProfile, withDbOrDefault } from "./defaultData";
import { deleteFromCloudinaryByUrl } from "../services/cloudinary";

export async function getProfileSettings() {
  return withDbOrDefault<typeof profileSettings.$inferSelect | typeof DEFAULT_PROFILE | null>(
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
    const prev = existing[0];
    await db.update(profileSettings).set(input).where(eq(profileSettings.id, prev.id));

    if (prev.avatarUrl && prev.avatarUrl !== input.avatarUrl) {
      await deleteFromCloudinaryByUrl(prev.avatarUrl);
    }
    if (prev.cvUrl && prev.cvUrl !== (input.cvUrl ?? null)) {
      await deleteFromCloudinaryByUrl(prev.cvUrl);
    }
  }
}
