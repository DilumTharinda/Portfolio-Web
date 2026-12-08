// One-time script to baseline an EXISTING Supabase PostgreSQL database with
// drizzle/0000_baseline.sql so you can switch to `npm run db:migrate` and set
// SKIP_SCHEMA_BOOTSTRAP=true in production.
//
// Usage:
//   DATABASE_URL="postgresql://..." node scripts/baseline-drizzle.mjs
import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

const journalPath = path.resolve("drizzle/meta/_journal.json");
const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
const baseline = journal.entries?.[0];
if (!baseline?.tag) {
  console.error("No baseline entry found in drizzle/meta/_journal.json");
  process.exit(1);
}

const sqlPath = path.resolve("drizzle", `${baseline.tag}.sql`);
const hash = crypto.createHash("sha256").update(fs.readFileSync(sqlPath)).digest("hex");

const pool = new pg.Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false },
});

try {
  await pool.query("CREATE SCHEMA IF NOT EXISTS drizzle");
  await pool.query(`
    CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    )
  `);
  // Ensure token_version column exists on existing users table before switching to migrations
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0");

  const existing = await pool.query(
    "SELECT id FROM drizzle.__drizzle_migrations WHERE hash = $1 LIMIT 1",
    [hash]
  );
  if (existing.rows.length > 0) {
    console.log(`Baseline migration (${baseline.tag}) is already recorded.`);
  } else {
    await pool.query(
      "INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ($1, $2)",
      [hash, baseline.when]
    );
    console.log(`Recorded baseline migration (${baseline.tag}). You can now set SKIP_SCHEMA_BOOTSTRAP=true.`);
  }
} finally {
  await pool.end();
}
