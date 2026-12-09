import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { certificates } from "../../../../drizzle/schema";
import { eq } from "drizzle-orm";
import { deleteFromCloudinaryByUrl } from "../../services/cloudinary";
import { clearPublicCache } from "../../services/publicCache";
import { BLOG_CATEGORIES } from "../../../../packages/shared/const";
import { safeUrl } from "./common";

export const certificatesRouter = router({
  upsertCertificate: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      title: z.string().trim().min(1, "Certificate title is required").max(255),
      issuer: z.string().trim().max(255).optional().default(""),
      credentialId: z.string().trim().max(255).optional().nullable(),
      issueDate: z.string().trim().min(1, "Issue date is required").max(64),
      expiryDate: z.string().trim().max(64).optional().nullable(),
      verificationUrl: safeUrl.optional().nullable(),
      badgeUrl: safeUrl.refine(v => v.trim().length > 0, "Certificate file (image or PDF) is required"),
      category: z.enum(BLOG_CATEGORIES),
      orderIndex: z.number().default(0),
    }))
    .mutation(async ({ input }) => {
      const values = {
        title: input.title,
        issuer: input.issuer || "",
        credentialId: input.credentialId || null,
        issueDate: input.issueDate,
        expiryDate: input.expiryDate || null,
        verificationUrl: input.verificationUrl || null,
        badgeUrl: input.badgeUrl,
        category: input.category,
        orderIndex: input.orderIndex,
      };

      const db = await getDb();
      if (input.id) {
        const [existing] = await db
          .select({ badgeUrl: certificates.badgeUrl })
          .from(certificates)
          .where(eq(certificates.id, input.id))
          .limit(1);
        await db.update(certificates).set(values).where(eq(certificates.id, input.id));
        if (existing?.badgeUrl && existing.badgeUrl !== values.badgeUrl) {
          await deleteFromCloudinaryByUrl(existing.badgeUrl);
        }
        clearPublicCache();
        return { success: true, id: input.id };
      }
      const [row] = await db.insert(certificates).values(values).returning({ id: certificates.id });
      clearPublicCache();
      return { success: true, id: row.id };
    }),

  deleteCertificate: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const [existing] = await db
        .select({ badgeUrl: certificates.badgeUrl })
        .from(certificates)
        .where(eq(certificates.id, input.id))
        .limit(1);
      await db.delete(certificates).where(eq(certificates.id, input.id));
      await deleteFromCloudinaryByUrl(existing?.badgeUrl);
      clearPublicCache();
      return { success: true };
    }),
});
