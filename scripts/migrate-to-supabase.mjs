/**
 * Migration Script: MySQL/JSON Backup → Supabase PostgreSQL
 *
 * Usage:
 *   1. Download your backup from the admin panel (Database Backup tab)
 *   2. Set up Supabase project and get DATABASE_URL
 *   3. Run:
 *      DATABASE_URL="postgresql://postgres:PASSWORD@db.xxx.supabase.co:5432/postgres" \
 *      node scripts/migrate-to-supabase.mjs portfolio-backup-2026-12-05.json
 *
 * This script reads the backup JSON and inserts all records into Supabase.
 * Tables are inserted in dependency order (users first, then projects, etc.)
 */

import pg from "pg";
const { Pool } = pg;
import { readFile } from "fs/promises";

const TABLE_ORDER = [
  "users",
  "projects",
  "certificates",
  "blogPosts",
  "blogComments",
  "contactMessages",
  "profileSettings",
  "skills",
];

// Map backup JSON keys to actual PostgreSQL table names
const TABLE_NAME_MAP = {
  users: "users",
  projects: "projects",
  certificates: "certificates",
  blogPosts: "blog_posts",
  blogComments: "blog_comments",
  contactMessages: "contact_messages",
  profileSettings: "profile_settings",
  skills: "skills",
};

const POSTGRES_TABLES = Object.values(TABLE_NAME_MAP);

async function migrate(backupPath) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("❌ DATABASE_URL environment variable is required");
    process.exit(1);
  }

  console.log("📖 Reading backup file:", backupPath);
  const raw = await readFile(backupPath, "utf-8");
  const backup = JSON.parse(raw);

  console.log("📦 Backup version:", backup.version);
  console.log("📅 Exported at:", backup.exportedAt);
  console.log("🔗 Source:", backup.source);

  const replaceExisting = process.argv.includes("--replace");

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  });

  try {
    // Test connection
    await pool.query("SELECT 1");
    console.log("✅ Connected to Supabase PostgreSQL");

    if (replaceExisting) {
      console.log("🗑️  Replacing current portfolio data with the backup data...");
      await pool.query(`TRUNCATE TABLE ${POSTGRES_TABLES.join(", ")} RESTART IDENTITY CASCADE`);
    }

    for (const key of TABLE_ORDER) {
      const tableName = TABLE_NAME_MAP[key];
      const rows = backup[key] || [];

      if (rows.length === 0) {
        console.log(`⏭️  ${tableName}: 0 rows, skipping`);
        continue;
      }

      // Get column names from first row and convert camelCase JSON keys to snake_case DB columns
      const keys = Object.keys(rows[0]);
      const columns = keys.map((k) => k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`));
      const colList = columns.map((c) => `"${c}"`).join(", ");
      // PostgreSQL uses $1, $2, $3... placeholders
      const placeholders = keys.map((_, i) => `$${i + 1}`).join(", ");

      let inserted = 0;
      for (const row of rows) {
        const values = keys.map((k) => row[k] ?? null);
        try {
          await pool.query(
            `INSERT INTO ${tableName} (${colList}) VALUES (${placeholders})`,
            values
          );
          inserted++;
        } catch (err) {
          console.warn(`⚠️  ${tableName}: skipped row (${err.message})`);
        }
      }

      // Reset sequence so future inserts get correct IDs
      await pool.query(
        `SELECT setval('${tableName}_id_seq', COALESCE((SELECT MAX(id) FROM ${tableName}), 1))`
      );

      console.log(`✅ ${tableName}: ${inserted}/${rows.length} rows imported`);
    }

    console.log("\n🎉 Migration complete!");
  } catch (err) {
    console.error("❌ Migration failed:", err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

const backupPath = process.argv[2];
if (!backupPath) {
  console.error("Usage: node scripts/migrate-to-supabase.mjs <backup-file.json> [--replace]");
  process.exit(1);
}

migrate(backupPath);