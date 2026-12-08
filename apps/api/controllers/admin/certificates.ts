import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { certificates } from "../../../../drizzle/schema";
import { eq } from "drizzle-orm";
import { deleteFromCloudinaryByUrl } from "../../services/cloudinary";
import { safeUrl } from "./common";

export const certificatesRouter = router({
  upsertCertificate: adminProcedure
    .input(z.object({
      id: z.number().optional(),
      title: z.string().min(1).max(255),
      issuer: z.string().min(1).max(255),
      credentialId: z.string().max(255).optional().nullable(),
      issueDate: z.string().min(1).max(64),
      expiryDate: z.string().max(64).optional().nullable(),
      verificationUrl: safeUrl.optional().nullable(),
      badgeUrl: safeUrl.optional().nullable(),
      category: z.enum(["DevOps", "IoT", "Full Stack", "General"]).default("General"),
      orderIndex: z.number().default(0),
    }))
    .mutation(async ({ input }) => {
      const values = {
        title: input.title,
        issuer: input.issuer,
        credentialId: input.credentialId || null,
        issueDate: input.issueDate,
        expiryDate: input.expiryDate || null,
        verificationUrl: input.verificationUrl || null,
        badgeUrl: input.badgeUrl || null,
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
        return { success: true, id: input.id };
      }
      const [row] = await db.insert(certificates).values(values).returning({ id: certificates.id });
      return { success: true, id: row.id };
    }),

  deleteCertificate: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const [existing] = await db
        .select({ badgeUrl: certificates.badgeUrl })
        .from(certificates)
        .where(eq(certificates.id, input.id))
        .limit(1);
      await db.delete(certificates).where(eq(certificates.id, input.id));
      await deleteFromCloudinaryByUrl(existing?.badgeUrl);
      return { success: true };
    }),
});
