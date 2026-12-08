import { adminProcedure, router } from "../../middleware/auth";
import { getDb } from "../../models/db";
import { users, projects, certificates, blogPosts, blogComments, contactMessages, profileSettings, skills } from "../../../../drizzle/schema";

export const backupRouter = router({
  downloadBackup: adminProcedure.mutation(async () => {
    const db = await getDb();
    const backup: Record<string, any> = {
      exportedAt: new Date().toISOString(),
      version: "1.0.0",
      source: "supabase-postgresql",
    };

    backup.users = await db.select().from(users);
    backup.projects = await db.select().from(projects);
    backup.certificates = await db.select().from(certificates);
    backup.blogPosts = await db.select().from(blogPosts);
    backup.blogComments = await db.select().from(blogComments);
    backup.contactMessages = await db.select().from(contactMessages);
    backup.profileSettings = await db.select().from(profileSettings);
    backup.skills = await db.select().from(skills);

    return backup;
  }),
});
