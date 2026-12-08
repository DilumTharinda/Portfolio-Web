import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { upsertProfileSettings } from "../../models/ProfileSetting";
import { safeUrl } from "./common";

export const profileRouter = router({
  updateProfile: adminProcedure
    .input(z.object({
      name: z.string().min(2).max(120),
      title: z.string().min(2).max(200),
      bio: z.string().min(5).max(5000),
      avatarUrl: safeUrl,
      cvUrl: safeUrl.optional().nullable(),
      githubUrl: safeUrl.optional().nullable(),
      linkedinUrl: safeUrl.optional().nullable(),
      twitterUrl: safeUrl.optional().nullable(),
      email: z.string().email().max(320).optional().nullable(),
      activeTheme: z.enum(["devops", "iot", "fullstack"]),
    }))
    .mutation(async ({ input }) => {
      await upsertProfileSettings(input);
      return { success: true };
    }),
});
