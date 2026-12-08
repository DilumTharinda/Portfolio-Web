import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { sql } from "drizzle-orm";

let _db: ReturnType<typeof drizzle> | null = null;
let _dbPromise: Promise<ReturnType<typeof drizzle>> | null = null;

/**
 * Auto-create all tables if they don't exist.
 * Called once on first successful DB connection.
 */
async function autoCreateTables(db: ReturnType<typeof drizzle>) {
  try {
    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        open_id VARCHAR(64) NOT NULL UNIQUE,
        name TEXT,
        email VARCHAR(320),
        login_method VARCHAR(64),
        role VARCHAR(16) NOT NULL DEFAULT 'user',
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        last_signed_in TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS projects (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        slug VARCHAR(255) NOT NULL UNIQUE,
        summary TEXT NOT NULL,
        category VARCHAR(32) NOT NULL,
        image_url TEXT NOT NULL,
        github_url TEXT,
        live_url TEXT,
        technologies TEXT,
        problem TEXT,
        architecture TEXT,
        impact TEXT,
        status VARCHAR(16) NOT NULL DEFAULT 'Published',
        featured BOOLEAN NOT NULL DEFAULT FALSE,
        order_index INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));
    await db.execute(sql.raw(
      "ALTER TABLE projects ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'Published'"
    ));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS certificates (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        issuer VARCHAR(255) NOT NULL,
        credential_id VARCHAR(255),
        issue_date VARCHAR(64) NOT NULL,
        expiry_date VARCHAR(64),
        verification_url TEXT,
        badge_url TEXT,
        category VARCHAR(32) NOT NULL DEFAULT 'General',
        order_index INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS blog_posts (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        slug VARCHAR(255) NOT NULL UNIQUE,
        summary TEXT NOT NULL,
        content TEXT NOT NULL,
        category VARCHAR(32) NOT NULL,
        tags TEXT,
        cover_image TEXT,
        published BOOLEAN NOT NULL DEFAULT TRUE,
        read_time VARCHAR(32) NOT NULL DEFAULT '5 min read',
        likes INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS blog_comments (
        id SERIAL PRIMARY KEY,
        blog_id INT NOT NULL,
        name VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS contact_messages (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(320) NOT NULL,
        subject VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        read BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS profile_settings (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL DEFAULT 'Alex Chen',
        title VARCHAR(255) NOT NULL DEFAULT 'DevOps, IoT & Full Stack Principal Engineer',
        bio TEXT NOT NULL,
        avatar_url TEXT NOT NULL,
        github_url VARCHAR(255),
        linkedin_url VARCHAR(255),
        twitter_url VARCHAR(255),
        email VARCHAR(320),
        cv_url TEXT,
        active_theme VARCHAR(16) NOT NULL DEFAULT 'devops',
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS skills (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        level VARCHAR(64) NOT NULL,
        description TEXT NOT NULL,
        category VARCHAR(32) NOT NULL,
        order_index INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id SERIAL PRIMARY KEY,
        occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actor_user_id INT REFERENCES users(id) ON DELETE SET NULL,
        actor_identifier VARCHAR(255),
        actor_name VARCHAR(255),
        actor_role VARCHAR(32),
        actor_type VARCHAR(24) NOT NULL,
        action VARCHAR(128) NOT NULL,
        category VARCHAR(32) NOT NULL,
        severity VARCHAR(16) NOT NULL,
        outcome VARCHAR(16) NOT NULL,
        resource_type VARCHAR(64),
        resource_id VARCHAR(128),
        changed_fields JSONB,
        before_data JSONB,
        after_data JSONB,
        ip_address VARCHAR(64),
        geo_country VARCHAR(128),
        geo_region VARCHAR(128),
        geo_city VARCHAR(128),
        user_agent TEXT,
        request_id VARCHAR(128),
        details JSONB
      )
    `));
    await db.execute(sql.raw("CREATE INDEX IF NOT EXISTS audit_logs_occurred_at_idx ON audit_logs (occurred_at DESC)"));
    await db.execute(sql.raw("CREATE INDEX IF NOT EXISTS audit_logs_actor_user_id_idx ON audit_logs (actor_user_id)"));
    await db.execute(sql.raw("CREATE INDEX IF NOT EXISTS audit_logs_category_severity_idx ON audit_logs (category, severity)"));
    await db.execute(sql.raw("CREATE INDEX IF NOT EXISTS audit_logs_resource_idx ON audit_logs (resource_type, resource_id)"));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS traffic_visits (
        id SERIAL PRIMARY KEY,
        occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        request_key VARCHAR(64) NOT NULL UNIQUE,
        source_category VARCHAR(16) NOT NULL,
        source_name VARCHAR(128) NOT NULL,
        campaign_source VARCHAR(100),
        campaign_medium VARCHAR(100),
        campaign_name VARCHAR(100),
        landing_page VARCHAR(128) NOT NULL
      )
    `));
    await db.execute(sql.raw("CREATE INDEX IF NOT EXISTS traffic_visits_occurred_at_idx ON traffic_visits (occurred_at DESC)"));
    await db.execute(sql.raw("CREATE INDEX IF NOT EXISTS traffic_visits_source_idx ON traffic_visits (source_category, source_name)"));

    await db.execute(sql.raw("CREATE INDEX IF NOT EXISTS projects_status_order_idx ON projects (status, order_index)"));
    await db.execute(sql.raw("CREATE INDEX IF NOT EXISTS blog_comments_blog_created_idx ON blog_comments (blog_id, created_at DESC)"));

    console.log("[Database] Auto-created tables (if not existing).");
  } catch (error) {
    console.error("[Database] Auto table creation failed:", error);
  }
}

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

      // Auto-create tables
      await autoCreateTables(db);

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
      throw new Error("[Database] Unable to connect to Supabase PostgreSQL.");
    }
  })();

  return _dbPromise;
}
