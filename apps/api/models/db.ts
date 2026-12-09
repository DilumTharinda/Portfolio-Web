import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { sql } from "drizzle-orm";
import { autoCreateTables } from "./schemaBootstrap";

let _db: ReturnType<typeof drizzle> | null = null;
let _dbPromise: Promise<ReturnType<typeof drizzle>> | null = null;

export async function getDb() {
  if (_db) return _db;
  if (_dbPromise) return _dbPromise;

  if (!process.env.DATABASE_URL) {
    throw new Error("[Database] DATABASE_URL is required. This application uses Supabase PostgreSQL only.");
  }

  _dbPromise = (async () => {
    try {
      console.log("[Database] Attempting PostgreSQL connection...");

      // PostgreSQL connection (Supabase) - Works on local & Vercel
      // Supabase requires SSL - rejectUnauthorized: false needed for Vercel serverless
      // to work with Supabase's self-signed certificates in the free tier
      // Pool configuration optimized for both local and serverless environments
      const pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: {
          rejectUnauthorized: false,
          // Important: On Vercel, connection strings may need this setting
          // to handle self-signed Supabase certificates
        },
        // Connection timeout - 30s local, 15s Vercel serverless
        // Use shorter timeout on Vercel to fail fast
        connectionTimeoutMillis: process.env.VERCEL === "1" ? 15000 : 30000,
        // Maximum number of connections
        // Use smaller pool on Vercel serverless to avoid resource exhaustion
        max: process.env.VERCEL === "1" ? 2 : 5,
        // Idle timeout - release connections after they've been unused
        idleTimeoutMillis: 10000,
        // Queue for connection requests
      });

      const db = drizzle(pool);
      // Test the connection
      await db.execute(sql`SELECT 1`);
      console.log("[Database] PostgreSQL connected successfully.");

      // Auto-create tables unless production has adopted Drizzle migrations
      if (process.env.SKIP_SCHEMA_BOOTSTRAP !== "true") {
        await autoCreateTables(db);
      }

      _db = db;
      return db;
    } catch (error) {
      _dbPromise = null;
      const err = error as Error;
      console.error("[Database] Failed to connect to PostgreSQL:");
      console.error("[Database] Error:", err.message);
      if (err.message.includes("access denied")) {
        console.error("[Database] Hint: Check DATABASE_URL username/password in Vercel env vars");
      }
      if (err.message.includes("connect ECONNREFUSED")) {
        console.error("[Database] Hint: Database server is not running or port is wrong");
      }
      if (err.message.includes("ETIMEDOUT") || err.message.includes("timeout")) {
        console.error("[Database] Hint: Connection timed out - Supabase project may be paused or SSL settings need adjustment");
      }
      if (err.message.includes("Invalid connection string")) {
        console.error("[Database] Hint: DATABASE_URL format is invalid - check for special characters like # or $ in password");
      }
      throw new Error("[Database] Unable to connect to Supabase PostgreSQL.", { cause: error });
    }
  })();

  return _dbPromise;
}
