import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { notifications } from "../../../../drizzle/schema";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  getNotificationSettings,
  isEmailServiceConfigured,
  saveNotificationSettings,
  sendTestAlertEmail,
} from "../../services/notifications";
import { TRPCError } from "@trpc/server";

export const notificationsRouter = router({
  getNotifications: adminProcedure
    .input(
      z
        .object({
          filter: z.enum(["unread", "all", "archived"]).default("all"),
          type: z.enum(["all", "message", "comment", "security", "system"]).default("all"),
          limit: z.number().int().min(1).max(200).default(100),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const db = await getDb();
      const filter = input?.filter ?? "all";
      const type = input?.type ?? "all";
      const limit = input?.limit ?? 100;

      const conditions = [];
      if (filter === "archived") {
        conditions.push(eq(notifications.archived, true));
      } else if (filter === "unread") {
        conditions.push(eq(notifications.archived, false), eq(notifications.read, false));
      } else {
        conditions.push(eq(notifications.archived, false));
      }
      if (type !== "all") {
        conditions.push(eq(notifications.type, type));
      }

      const [items, counts] = await Promise.all([
        db
          .select()
          .from(notifications)
          .where(and(...conditions))
          .orderBy(desc(notifications.createdAt))
          .limit(limit),
        db
          .select({
            unread: sql<number>`count(*) filter (where ${notifications.read} = false and ${notifications.archived} = false)::int`,
            total: sql<number>`count(*) filter (where ${notifications.archived} = false)::int`,
          })
          .from(notifications),
      ]);

      return {
        items,
        unreadCount: Number(counts[0]?.unread ?? 0),
        totalCount: Number(counts[0]?.total ?? 0),
      };
    }),

  markNotificationsRead: adminProcedure
    .input(z.object({
      ids: z.array(z.number().int().positive()).min(1).max(200),
      read: z.boolean().default(true),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await db
        .update(notifications)
        .set({ read: input.read })
        .where(inArray(notifications.id, input.ids));
      return { success: true };
    }),

  markAllNotificationsRead: adminProcedure.mutation(async () => {
    const db = await getDb();
    await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.read, false), eq(notifications.archived, false)));
    return { success: true };
  }),

  archiveNotifications: adminProcedure
    .input(z.object({
      ids: z.array(z.number().int().positive()).min(1).max(200),
      archived: z.boolean().default(true),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await db
        .update(notifications)
        .set({ archived: input.archived, read: input.archived ? true : undefined })
        .where(inArray(notifications.id, input.ids));
      return { success: true };
    }),

  deleteNotifications: adminProcedure
    .input(z.object({
      ids: z.array(z.number().int().positive()).min(1).max(200),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      await db.delete(notifications).where(inArray(notifications.id, input.ids));
      return { success: true };
    }),

  getNotificationSettings: adminProcedure.query(async () => {
    const settings = await getNotificationSettings();
    return {
      settings,
      emailConfigured: isEmailServiceConfigured(),
    };
  }),

  updateNotificationSettings: adminProcedure
    .input(z.object({
      alertEmail: z.string().trim().max(320).refine(v => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address"),
      emailEnabled: z.boolean(),
      events: z.object({
        message: z.boolean(),
        comment: z.boolean(),
        security: z.boolean(),
        system: z.boolean(),
      }),
    }))
    .mutation(async ({ input }) => {
      const saved = await saveNotificationSettings(input);
      return {
        settings: saved,
        emailConfigured: isEmailServiceConfigured(),
      };
    }),

  sendTestNotificationEmail: adminProcedure
    .input(z.object({
      email: z.string().trim().email("Enter a valid email address"),
    }))
    .mutation(async ({ input }) => {
      const result = await sendTestAlertEmail(input.email);
      if (!result.sent) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: result.error || "Could not send test email.",
        });
      }
      return { success: true };
    }),
});
