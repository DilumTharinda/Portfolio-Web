import crypto from "node:crypto";
import { TRPCError } from "@trpc/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  contactMessages,
  profileSettings,
  type ContactMessageAttachment,
  type ContactMessageReply,
} from "../../../../drizzle/schema";
import { adminProcedure, router } from "../../middleware/auth";
import { getDb } from "../../models/db";
import { getPortfolioEmailConfig, sendPortfolioReplyEmail } from "../../services/email";
import { syncInboundEmailReplies } from "../../services/inboundEmail";
import { sanitizeEmailAttachmentUrl } from "../../middleware/security";

const attachmentSchema = z.object({
  name: z.string().trim().min(1).max(255),
  url: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .refine(val => sanitizeEmailAttachmentUrl(val) !== null, {
      message: "Attachment URL must be a valid uploaded media asset",
    }),
  contentType: z.string().trim().max(128).optional(),
  size: z.number().int().nonnegative().optional(),
});

export const messagesRouter = router({
  getContactMessages: adminProcedure.query(async () => {
    const db = await getDb();
    return await db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt));
  }),

  getMessageEmailStatus: adminProcedure.query(() => {
    return getPortfolioEmailConfig();
  }),

  updateContactMessageStatus: adminProcedure
    .input(z.object({
      id: z.number().int().positive(),
      read: z.boolean().optional(),
      archived: z.boolean().optional(),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const patch: Partial<{ read: boolean; archived: boolean }> = {};
      if (typeof input.read === "boolean") patch.read = input.read;
      if (typeof input.archived === "boolean") patch.archived = input.archived;
      if (Object.keys(patch).length > 0) {
        await db.update(contactMessages).set(patch).where(eq(contactMessages.id, input.id));
      }
      return { success: true };
    }),

  markAllMessagesRead: adminProcedure.mutation(async () => {
    const db = await getDb();
    await db.update(contactMessages).set({ read: true }).where(eq(contactMessages.read, false));
    return { success: true };
  }),

  deleteContactMessage: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await db.delete(contactMessages).where(eq(contactMessages.id, input.id));
      return { success: true };
    }),

  replyToContactMessage: adminProcedure
    .input(z.object({
      id: z.number().int().positive(),
      subject: z.string().trim().min(1, "Subject is required").max(255),
      body: z.string().trim().min(1, "Reply message cannot be empty").max(10_000),
      includeOriginal: z.boolean().default(true),
      attachments: z.array(attachmentSchema).max(5).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      const [[msg], [profile]] = await Promise.all([
        db.select().from(contactMessages).where(eq(contactMessages.id, input.id)).limit(1),
        db.select().from(profileSettings).limit(1),
      ]);

      if (!msg) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Contact message not found" });
      }

      const existingReplies = Array.isArray(msg.replies) ? msg.replies : [];
      const previousMsgIds = existingReplies
        .map(r => r.messageId)
        .filter((id): id is string => Boolean(id));
      const lastMessageId = previousMsgIds.length > 0 ? previousMsgIds[previousMsgIds.length - 1] : undefined;

      // Use explicit PORTFOLIO_SITE_URL or production domain (never localhost in outgoing emails)
      const originHeader = ctx.req?.headers?.origin;
      const hostHeader = ctx.req?.headers?.host;
      const portfolioUrl =
        process.env.PORTFOLIO_SITE_URL?.trim() ||
        (typeof originHeader === "string" && /^https?:\/\//i.test(originHeader) && !/localhost|127\.0\.0\.1/i.test(originHeader)
          ? originHeader
          : null) ||
        (process.env.CORS_ORIGIN?.trim() && !/localhost|127\.0\.0\.1/i.test(process.env.CORS_ORIGIN)
          ? process.env.CORS_ORIGIN.split(",")[0].trim()
          : null) ||
        (typeof hostHeader === "string" && !/localhost|127\.0\.0\.1/i.test(hostHeader) ? `https://${hostHeader}` : null) ||
        "https://dilumtharinda.tech/";

      const attachments: ContactMessageAttachment[] = input.attachments ?? [];

      const sendResult = await sendPortfolioReplyEmail({
        contactMessageId: msg.id,
        toEmail: msg.email,
        toName: msg.name,
        subject: input.subject,
        body: input.body,
        includeOriginal: input.includeOriginal,
        originalMessage: msg.message,
        originalDate: msg.createdAt,
        inReplyTo: lastMessageId,
        references: previousMsgIds,
        attachments,
        profile: {
          name: profile?.name,
          title: profile?.title,
          email: profile?.email,
          githubUrl: profile?.githubUrl,
          linkedinUrl: profile?.linkedinUrl,
          twitterUrl: profile?.twitterUrl,
          portfolioUrl,
        },
      });

      if (!sendResult.sent) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: sendResult.error || "Failed to send reply email",
        });
      }

      const replyEntry: ContactMessageReply = {
        id: crypto.randomUUID(),
        direction: "outbound",
        senderName: profile?.name?.trim() || sendResult.fromName,
        senderEmail: sendResult.fromEmail,
        subject: input.subject,
        body: input.body,
        ...(attachments.length > 0 ? { attachments } : {}),
        messageId: sendResult.messageId,
        sentAt: new Date().toISOString(),
      };

      const nextReplies = [...existingReplies, replyEntry];

      await db
        .update(contactMessages)
        .set({
          replies: nextReplies,
          read: true,
        })
        .where(eq(contactMessages.id, msg.id));

      return {
        success: true,
        reply: replyEntry,
      };
    }),

  syncInboundReplies: adminProcedure
    .input(z.object({ force: z.boolean().optional() }).optional())
    .mutation(async ({ input }) => {
      return syncInboundEmailReplies({ force: Boolean(input?.force) });
    }),
});
