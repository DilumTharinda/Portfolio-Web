import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { createUploadSignature, deleteFromCloudinaryByUrl, MEDIA_FOLDERS } from "../../services/cloudinary";

export const mediaRouter = router({
  getMediaUploadSignature: adminProcedure
    .input(z.object({ folder: z.enum(MEDIA_FOLDERS) }))
    .mutation(({ input }) => {
      return createUploadSignature(input.folder);
    }),

  deleteMediaByUrl: adminProcedure
    .input(z.object({ url: z.string().min(1) }))
    .mutation(async ({ input }) => {
      return await deleteFromCloudinaryByUrl(input.url);
    }),
});
