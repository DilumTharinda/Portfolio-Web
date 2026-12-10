import crypto from "node:crypto";
import { TRPCError } from "@trpc/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { contactMessages, type ContactMessageReply } from "../../../../drizzle/schema";
import { adminProcedure, router } from "../../middleware/auth";
import { getDb } from "../../models/db";
import { getPortfolioEmailConfig, sendPortfolioReplyEmail } from "../../services/email";
import { syncInboundEmailReplies } from "../../services/inboundEmail";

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
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      const [msg] = await db
        .select()
        .from(contactMessages)
        .where(eq(contactMessages.id, input.id))
        .limit(1);

      if (!msg) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Contact message not found" });
      }

      const existingReplies = Array.isArray(msg.replies) ? msg.replies : [];
      const previousMsgIds = existingReplies
        .map(r => r.messageId)
        .filter((id): id is string => Boolean(id));
      const lastMessageId = previousMsgIds.length > 0 ? previousMsgIds[previousMsgIds.length - 1] : undefined;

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
        senderName: sendResult.fromName,
        senderEmail: sendResult.fromEmail,
        subject: input.subject,
        body: input.body,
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
