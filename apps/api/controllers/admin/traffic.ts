import { adminProcedure, router } from "../../middleware/auth";
import { z } from "zod";
import { getDb } from "../../models/db";
import { trafficVisits } from "../../../../drizzle/schema";
import { and, count, desc, gte, isNotNull, sql } from "drizzle-orm";
import { cleanupExpiredTrafficVisits, getTrafficDateFilter } from "../../services/trafficAnalytics";

export const trafficRouter = router({
  getTrafficSources: adminProcedure
    .input(z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(7) }))
    .query(async ({ input }) => {
      const db = await getDb();
      await cleanupExpiredTrafficVisits(db);
      const from = getTrafficDateFilter(input.days);
      const dayGroup = sql`date_trunc('day', ${trafficVisits.occurredAt})`;
      const [dailyRows, sourceRows, campaignRows, [totalRow]] = await Promise.all([
        db.select({
          day: sql<string>`to_char(${dayGroup}, 'YYYY-MM-DD')`,
          visits: count(),
        })
          .from(trafficVisits)
          .where(gte(trafficVisits.occurredAt, from))
          .groupBy(dayGroup)
          .orderBy(dayGroup),
        db.select({
          category: trafficVisits.sourceCategory,
          source: trafficVisits.sourceName,
          visits: count(),
        })
          .from(trafficVisits)
          .where(gte(trafficVisits.occurredAt, from))
          .groupBy(trafficVisits.sourceCategory, trafficVisits.sourceName)
          .orderBy(desc(count()))
          .limit(10),
        db.select({
          campaign: trafficVisits.campaignName,
          source: trafficVisits.campaignSource,
          medium: trafficVisits.campaignMedium,
          visits: count(),
        })
          .from(trafficVisits)
          .where(and(gte(trafficVisits.occurredAt, from), isNotNull(trafficVisits.campaignName)))
          .groupBy(trafficVisits.campaignName, trafficVisits.campaignSource, trafficVisits.campaignMedium)
          .orderBy(desc(count()))
          .limit(8),
        db.select({ total: count() })
          .from(trafficVisits)
          .where(gte(trafficVisits.occurredAt, from)),
      ]);

      return {
        days: input.days,
        total: Number(totalRow?.total ?? 0),
        daily: dailyRows.map(row => ({ day: row.day, visits: Number(row.visits) })),
        sources: sourceRows.map(row => ({
          category: row.category,
          source: row.source,
          visits: Number(row.visits),
        })),
        campaigns: campaignRows.map(row => ({
          campaign: row.campaign,
          source: row.source,
          medium: row.medium,
          visits: Number(row.visits),
        })),
      };
    }),
});
