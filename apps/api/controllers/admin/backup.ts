import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { adminProcedure, router } from "../../middleware/auth";
import { getDb } from "../../models/db";
import { auditLogs } from "../../../../drizzle/schema";
import {
  createRestoreUploadSignature,
  listCloudinaryMedia,
} from "../../services/cloudinary";
import { createNotification } from "../../services/notifications";

const PROTECTED_TABLES = new Set(["users", "user_sessions", "rate_limits", "content_reactions"]);
const RESTORE_PROTECTED_TABLES = new Set(["users", "user_sessions", "rate_limits", "content_reactions", "audit_logs"]);
const HEAVY_LOG_TABLES = new Set(["audit_logs", "traffic_visits"]);
const SAFE_IDENT = /^[a-z_][a-z0-9_]{0,62}$/;
const SAFE_FOLDER_REGEX = /^[a-z0-9_-]{1,64}$/i;
const SENSITIVE_COL = /password|secret|token/i;

// Maps legacy v1/v2 camelCase backup keys to PostgreSQL table names
const LEGACY_TABLE_ALIASES: Record<string, string> = {
  profileSettings: "profile_settings",
  blogPosts: "blog_posts",
  blogComments: "blog_comments",
  contactMessages: "contact_messages",
  auditLogs: "audit_logs",
  trafficVisits: "traffic_visits",
  appSettings: "app_settings",
};

export function formatTableLabel(tableName: string): string {
  return tableName
    .replace(/_/g, " ")
    .replace(/\b\w/g, c => c.toUpperCase());
}

export function isAllowedBackupTable(tableName: string, discoveredTables: Set<string>): boolean {
  if (!SAFE_IDENT.test(tableName)) return false;
  if (PROTECTED_TABLES.has(tableName)) return false;
  return discoveredTables.has(tableName);
}

function camelToSnake(key: string): string {
  return key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
}

type DbClient = Awaited<ReturnType<typeof getDb>>;

async function discoverPublicTables(db: DbClient): Promise<string[]> {
  const result = await db.execute(sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
    ORDER BY table_name ASC
  `);
  const rows = (result.rows ?? []) as Array<{ table_name?: unknown }>;
  return rows
    .map(r => String(r.table_name ?? ""))
    .filter(name => SAFE_IDENT.test(name) && !PROTECTED_TABLES.has(name));
}

async function getTableColumns(db: DbClient, tableName: string): Promise<Array<{ name: string; dataType: string }>> {
  const result = await db.execute(sql`
    SELECT column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = ${tableName}
    ORDER BY ordinal_position ASC
  `);
  const rows = (result.rows ?? []) as Array<{ column_name?: unknown; data_type?: unknown }>;
  return rows
    .map(r => ({
      name: String(r.column_name ?? ""),
      dataType: String(r.data_type ?? ""),
    }))
    .filter(c => SAFE_IDENT.test(c.name));
}

async function getPrimaryKeyColumns(db: DbClient, tableName: string): Promise<string[]> {
  const result = await db.execute(sql`
    SELECT kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
     AND tc.table_schema = kcu.table_schema
    WHERE tc.constraint_type = 'PRIMARY KEY'
      AND tc.table_schema = 'public'
      AND tc.table_name = ${tableName}
    ORDER BY kcu.ordinal_position ASC
  `);
  const rows = (result.rows ?? []) as Array<{ column_name?: unknown }>;
  return rows.map(r => String(r.column_name ?? "")).filter(name => SAFE_IDENT.test(name));
}

export const restoreBackupInputSchema = z.object({
  mode: z.enum(["merge", "replace"]).default("merge"),
  tables: z.record(z.string().min(1).max(64), z.array(z.record(z.string(), z.unknown())).max(10_000)),
});

export const backupRouter = router({
  getBackupOverview: adminProcedure.query(async () => {
    const db = await getDb();
    const [tableNames, [lastBackupRow], media] = await Promise.all([
      discoverPublicTables(db),
      db
        .select({ occurredAt: auditLogs.occurredAt })
        .from(auditLogs)
        .where(and(eq(auditLogs.category, "backups"), eq(auditLogs.outcome, "success")))
        .orderBy(desc(auditLogs.occurredAt))
        .limit(1),
      listCloudinaryMedia(),
    ]);

    const tables = await Promise.all(
      tableNames.map(async name => {
        const res = await db.execute(sql.raw(`SELECT COUNT(*)::int AS total FROM "public"."${name}"`));
        const total = Number((res.rows?.[0] as { total?: unknown } | undefined)?.total ?? 0);
        return {
          name,
          label: formatTableLabel(name),
          count: total,
          defaultSelected: !HEAVY_LOG_TABLES.has(name),
        };
      })
    );

    const totalRecords = tables.reduce((sum, t) => sum + t.count, 0);

    return {
      tables,
      totalRecords,
      lastBackupAt: lastBackupRow?.occurredAt ?? null,
      media: {
        configured: media.configured,
        totalFiles: media.items.length,
        totalBytes: media.totalBytes,
        folders: media.folders,
      },
    };
  }),

  previewBackupTable: adminProcedure
    .input(
      z.object({
        table: z.string().min(1).max(64),
        limit: z.number().int().min(1).max(100).default(50),
      })
    )
    .query(async ({ input }) => {
      const db = await getDb();
      const discovered = new Set(await discoverPublicTables(db));
      if (!isAllowedBackupTable(input.table, discovered)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid or protected table" });
      }

      const columns = await getTableColumns(db, input.table);
      const safeCols = columns.filter(c => !SENSITIVE_COL.test(c.name));
      const orderCol = safeCols.some(c => c.name === "id")
        ? '"id" DESC'
        : safeCols.some(c => c.name === "updated_at")
          ? '"updated_at" DESC'
          : safeCols.some(c => c.name === "occurred_at")
            ? '"occurred_at" DESC'
            : null;

      const selectList = safeCols.map(c => `"${c.name}"`).join(", ");
      const orderClause = orderCol ? ` ORDER BY ${orderCol}` : "";
      const [rowsRes, countRes] = await Promise.all([
        db.execute(
          sql.raw(`SELECT ${selectList} FROM "public"."${input.table}"${orderClause} LIMIT ${input.limit}`)
        ),
        db.execute(sql.raw(`SELECT COUNT(*)::int AS total FROM "public"."${input.table}"`)),
      ]);

      return {
        table: input.table,
        label: formatTableLabel(input.table),
        columns: safeCols.map(c => ({
          name: c.name,
          label: formatTableLabel(c.name),
        })),
        rows: (rowsRes.rows ?? []) as Record<string, unknown>[],
        totalCount: Number((countRes.rows?.[0] as { total?: unknown } | undefined)?.total ?? 0),
      };
    }),

  downloadBackup: adminProcedure
    .input(
      z
        .object({
          tables: z.array(z.string().min(1).max(64)).max(100).optional(),
          mediaFolders: z.array(z.string().regex(SAFE_FOLDER_REGEX)).max(100).optional(),
        })
        .optional()
    )
    .mutation(async ({ input }) => {
      const db = await getDb();
      const discoveredList = await discoverPublicTables(db);
      const discoveredSet = new Set(discoveredList);

      const requestedTables = input?.tables
        ? input.tables.filter(t => isAllowedBackupTable(t, discoveredSet))
        : discoveredList.filter(t => !HEAVY_LOG_TABLES.has(t));

      const tablesData: Record<string, Record<string, unknown>[]> = {};
      for (const tableName of requestedTables) {
        const columns = await getTableColumns(db, tableName);
        const safeCols = columns.filter(c => !SENSITIVE_COL.test(c.name));
        if (!safeCols.length) continue;
        const selectList = safeCols.map(c => `"${c.name}"`).join(", ");
        const limitClause = HEAVY_LOG_TABLES.has(tableName)
          ? ` ORDER BY "${safeCols.some(c => c.name === "occurred_at") ? "occurred_at" : safeCols[0].name}" DESC LIMIT 5000`
          : "";
        const res = await db.execute(sql.raw(`SELECT ${selectList} FROM "public"."${tableName}"${limitClause}`));
        tablesData[tableName] = (res.rows ?? []) as Record<string, unknown>[];
      }

      const media = await listCloudinaryMedia();
      const folderSet = input?.mediaFolders ? new Set(input.mediaFolders) : null;
      const mediaManifest = folderSet
        ? media.items.filter(item => folderSet.has(item.folder))
        : media.items;

      const totalRows = Object.values(tablesData).reduce((sum, rows) => sum + rows.length, 0);
      await createNotification({
        type: "system",
        title: "Database Backup Exported",
        body: `Exported ${requestedTables.length} table${requestedTables.length === 1 ? "" : "s"} (${totalRows} records) and ${mediaManifest.length} media file${mediaManifest.length === 1 ? "" : "s"}.`,
        targetSection: "database",
      });

      return {
        exportedAt: new Date().toISOString(),
        version: "3.0.0",
        tables: tablesData,
        tableLabels: Object.fromEntries(requestedTables.map(t => [t, formatTableLabel(t)])),
        mediaManifest,
      };
    }),

  getMediaRestoreSignature: adminProcedure
    .input(
      z.object({
        folder: z.string().regex(SAFE_FOLDER_REGEX, "Invalid media folder"),
        publicId: z.string().min(1).max(255),
        resourceType: z.enum(["image", "raw", "video"]),
        overwrite: z.boolean().default(false),
      })
    )
    .mutation(({ input }) => {
      return createRestoreUploadSignature(input);
    }),

  restoreBackup: adminProcedure
    .input(restoreBackupInputSchema)
    .mutation(async ({ input }) => {
      const db = await getDb();
      const discoveredSet = new Set(await discoverPublicTables(db));
      const { mode, tables } = input;
      const counts: Record<string, number> = {};

      // Normalize any legacy camelCase keys (e.g. blogPosts -> blog_posts) and drop protected tables
      const normalizedEntries: Array<[string, Record<string, unknown>[]]> = [];
      for (const [rawName, rows] of Object.entries(tables)) {
        const tableName = LEGACY_TABLE_ALIASES[rawName] ?? rawName;
        if (RESTORE_PROTECTED_TABLES.has(tableName)) continue;
        if (!isAllowedBackupTable(tableName, discoveredSet)) continue;
        normalizedEntries.push([tableName, rows]);
      }

      if (normalizedEntries.length === 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "No valid tables found to restore" });
      }

      await db.transaction(async tx => {
        for (const [tableName, rows] of normalizedEntries) {
          const tableCols = await getTableColumns(tx as unknown as DbClient, tableName);
          const colTypeByName = new Map(tableCols.map(c => [c.name, c.dataType]));
          const pkCols = await getPrimaryKeyColumns(tx as unknown as DbClient, tableName);

          if (mode === "replace") {
            await tx.execute(sql.raw(`DELETE FROM "public"."${tableName}"`));
          }

          // Group rows by identical column signature and batch inserts (100 rows/query) for serverless speed
          const RESTORE_BATCH_SIZE = 100;
          const groups = new Map<string, { cols: string[]; rows: unknown[][] }>();
          for (const rawRow of rows) {
            const entries: Array<[string, unknown]> = [];
            for (const [rawCol, rawVal] of Object.entries(rawRow)) {
              const colName = colTypeByName.has(rawCol) ? rawCol : camelToSnake(rawCol);
              if (!colTypeByName.has(colName) || SENSITIVE_COL.test(colName)) continue;
              const dataType = colTypeByName.get(colName) ?? "";
              const val =
                (dataType === "json" || dataType === "jsonb") && rawVal !== null && typeof rawVal === "object"
                  ? JSON.stringify(rawVal)
                  : rawVal;
              entries.push([colName, val]);
            }
            if (entries.length === 0) continue;
            entries.sort((a, b) => a[0].localeCompare(b[0]));
            const cols = entries.map(([c]) => c);
            const sig = cols.join(",");
            const group = groups.get(sig) ?? { cols, rows: [] };
            group.rows.push(entries.map(([, v]) => v));
            groups.set(sig, group);
          }

          let restored = 0;
          for (const { cols, rows: groupRows } of Array.from(groups.values())) {
            const colList = cols.map(c => `"${c}"`).join(", ");
            const hasAllPk = pkCols.length > 0 && pkCols.every(pk => cols.includes(pk));
            const nonPkCols = cols.filter(c => !pkCols.includes(c));
            const conflictTarget = pkCols.map(c => `"${c}"`).join(", ");
            const updateSet = nonPkCols.map(c => `"${c}" = EXCLUDED."${c}"`).join(", ");

            for (let offset = 0; offset < groupRows.length; offset += RESTORE_BATCH_SIZE) {
              const batch = groupRows.slice(offset, offset + RESTORE_BATCH_SIZE);
              const tupleSqls = batch.map(rowVals => {
                const valueChunks = rowVals.map((v, idx) => {
                  const dt = colTypeByName.get(cols[idx]) ?? "";
                  if ((dt === "json" || dt === "jsonb") && typeof v === "string") {
                    return sql`${v}::jsonb`;
                  }
                  return sql`${v}`;
                });
                return sql`(${sql.join(valueChunks, sql`, `)})`;
              });
              const valuesSql = sql.join(tupleSqls, sql`, `);

              if (hasAllPk && nonPkCols.length > 0) {
                await tx.execute(
                  sql`INSERT INTO ${sql.raw(`"public"."${tableName}" (${colList})`)} VALUES ${valuesSql} ON CONFLICT (${sql.raw(conflictTarget)}) DO UPDATE SET ${sql.raw(updateSet)}`
                );
              } else if (hasAllPk) {
                await tx.execute(
                  sql`INSERT INTO ${sql.raw(`"public"."${tableName}" (${colList})`)} VALUES ${valuesSql} ON CONFLICT (${sql.raw(conflictTarget)}) DO NOTHING`
                );
              } else {
                await tx.execute(
                  sql`INSERT INTO ${sql.raw(`"public"."${tableName}" (${colList})`)} VALUES ${valuesSql} ON CONFLICT DO NOTHING`
                );
              }
              restored += batch.length;
            }
          }

          // Resync serial sequence if table has an integer/bigint `id` column with a sequence
          if (colTypeByName.has("id")) {
            await tx.execute(
              sql.raw(`
                DO $$
                DECLARE seq_name text;
                BEGIN
                  seq_name := pg_get_serial_sequence('public.${tableName}', 'id');
                  IF seq_name IS NOT NULL THEN
                    EXECUTE format(
                      'SELECT setval(%L, COALESCE((SELECT MAX(id) FROM "public"."${tableName}"), 1), (SELECT COUNT(*) > 0 FROM "public"."${tableName}"))',
                      seq_name
                    );
                  END IF;
                END $$;
              `)
            );
          }

          counts[tableName] = restored;
        }
      });

      const totalRestored = Object.values(counts).reduce((sum, c) => sum + c, 0);
      await createNotification({
        type: "system",
        title: "Database Restore Completed",
        body: `Restored ${totalRestored} record${totalRestored === 1 ? "" : "s"} across ${Object.keys(counts).length} table${Object.keys(counts).length === 1 ? "" : "s"} (${mode} mode).`,
        targetSection: "database",
      });

      return { success: true, mode, counts };
    }),
});
