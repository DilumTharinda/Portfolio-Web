import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { sql } from "drizzle-orm";
import { autoCreateTables } from "./schemaBootstrap";

let _db: ReturnType<typeof drizzle> | null = null;
let _dbPromise: Promise<ReturnType<typeof drizzle>> | null = null;
let _lastFailAt = 0;
let _lastFailError: Error | null = null;
const DB_RETRY_COOLDOWN_MS = 15_000;

export async function getDb() {
  if (_db) return _db;
  if (_dbPromise) return _dbPromise;

  if (!process.env.DATABASE_URL) {
    throw new Error("[Database] DATABASE_URL is required. This application uses Supabase PostgreSQL only.");
  }

  // Prevent batched requests from hanging sequentially when the DB is unreachable
  if (_lastFailError && Date.now() - _lastFailAt < DB_RETRY_COOLDOWN_MS) {
    throw _lastFailError;
  }

  _dbPromise = (async () => {
    let pool: Pool | null = null;
    try {
      console.log("[Database] Attempting PostgreSQL connection...");

      // PostgreSQL connection (Supabase) - Works on local & Vercel
      // Supabase requires SSL - rejectUnauthorized: false needed for Vercel serverless
      // to work with Supabase's self-signed certificates in the free tier
      // Pool configuration optimized for both local and serverless environments
      pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: {
          rejectUnauthorized: false,
          // Important: On Vercel, connection strings may need this setting
          // to handle self-signed Supabase certificates
        },
        keepAlive: true,
        // Give Supabase pooler enough time on cold start without freezing forever
        connectionTimeoutMillis: 15000,
        // Maximum number of connections
        // Use smaller pool on Vercel serverless to avoid resource exhaustion
        max: process.env.VERCEL === "1" ? 3 : 10,
        // Idle timeout - release connections after they've been unused
        idleTimeoutMillis: 20000,
      });

      pool.on("error", (poolErr) => {
        console.warn("[Database] Idle pool client error:", poolErr.message);
      });

      const db = drizzle(pool);
      // Test the connection
      await db.execute(sql`SELECT 1`);
      console.log("[Database] PostgreSQL connected successfully.");

      // Auto-create tables in local dev unless explicitly skipped; skip by default in production/Vercel
      const shouldSkipBootstrap =
        process.env.SKIP_SCHEMA_BOOTSTRAP === "true" ||
        (process.env.SKIP_SCHEMA_BOOTSTRAP !== "false" &&
          (process.env.VERCEL === "1" || process.env.NODE_ENV === "production"));
      if (!shouldSkipBootstrap) {
        await autoCreateTables(db);
      }

      _db = db;
      _lastFailAt = 0;
      _lastFailError = null;
      return db;
    } catch (error) {
      _dbPromise = null;
      if (pool) {
        await pool.end().catch(() => {});
      }
      const err = error as Error & { code?: string; cause?: Error & { code?: string } };
      const rootCause = err.cause ?? err;
      const rootMessage = rootCause?.message || err.message || "Unknown error";
      const rootCode = rootCause?.code || err.code;
      console.error("[Database] Failed to connect to PostgreSQL:");
      console.error("[Database] Error:", rootCode ? `[${rootCode}] ${rootMessage}` : rootMessage);
      if (/password authentication failed|access denied/i.test(rootMessage)) {
        console.error("[Database] Hint: Check DATABASE_URL username/password (URL-encode special characters like @, #, %, :, /)");
      } else if (/tenant or user not found/i.test(rootMessage)) {
        console.error("[Database] Hint: Check Supabase pooler username format (postgres.<project-ref>) and region host");
      } else if (/ECONNREFUSED/i.test(rootMessage)) {
        console.error("[Database] Hint: Database server is not running or port is wrong");
      } else if (/ENOTFOUND|EAI_AGAIN/i.test(rootMessage)) {
        console.error("[Database] Hint: DNS lookup failed — check your internet connection and DATABASE_URL host");
      } else if (/ETIMEDOUT|timeout/i.test(rootMessage)) {
        console.error("[Database] Hint: Connection timed out — check if your Supabase project is paused or network/firewall blocks port 6543/5432");
      } else if (/Invalid connection string|Invalid URL/i.test(rootMessage)) {
        console.error("[Database] Hint: DATABASE_URL format is invalid — URL-encode special characters in the password");
      }
      const wrapped = new Error("[Database] Unable to connect to Supabase PostgreSQL.", { cause: error });
      _lastFailAt = Date.now();
      _lastFailError = wrapped;
      throw wrapped;
    }
  })();

  return _dbPromise;
}
