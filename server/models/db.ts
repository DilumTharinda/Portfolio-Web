import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { sql } from "drizzle-orm";

let _db: ReturnType<typeof drizzle> | null = null;

/**
 * Auto-create all tables if they don't exist.
 * Called once on first successful DB connection.
 */
async function autoCreateTables(db: ReturnType<typeof drizzle>) {
  try {
    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        openId VARCHAR(64) NOT NULL UNIQUE,
        name TEXT,
        email VARCHAR(320),
        loginMethod VARCHAR(64),
        role VARCHAR(16) NOT NULL DEFAULT 'user',
        createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        lastSignedIn TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS projects (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        slug VARCHAR(255) NOT NULL UNIQUE,
        summary TEXT NOT NULL,
        category VARCHAR(32) NOT NULL,
        imageUrl TEXT NOT NULL,
        githubUrl TEXT,
        liveUrl TEXT,
        technologies TEXT,
        problem TEXT,
        architecture TEXT,
        impact TEXT,
        featured BOOLEAN NOT NULL DEFAULT FALSE,
        orderIndex INT NOT NULL DEFAULT 0,
        createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS certificates (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        issuer VARCHAR(255) NOT NULL,
        credentialId VARCHAR(255),
        issueDate VARCHAR(64) NOT NULL,
        expiryDate VARCHAR(64),
        verificationUrl TEXT,
        badgeUrl TEXT,
        category VARCHAR(32) NOT NULL DEFAULT 'General',
        orderIndex INT NOT NULL DEFAULT 0,
        createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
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
        coverImage TEXT,
        published BOOLEAN NOT NULL DEFAULT TRUE,
        readTime VARCHAR(32) NOT NULL DEFAULT '5 min read',
        likes INT NOT NULL DEFAULT 0,
        createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS blog_comments (
        id SERIAL PRIMARY KEY,
        blogId INT NOT NULL,
        name VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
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
        createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS profile_settings (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL DEFAULT 'Alex Chen',
        title VARCHAR(255) NOT NULL DEFAULT 'DevOps, IoT & Full Stack Principal Engineer',
        bio TEXT NOT NULL,
        avatarUrl TEXT NOT NULL,
        githubUrl VARCHAR(255),
        linkedinUrl VARCHAR(255),
        twitterUrl VARCHAR(255),
        email VARCHAR(320),
        cvUrl TEXT,
        activeTheme VARCHAR(16) NOT NULL DEFAULT 'devops',
        updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS skills (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        level VARCHAR(64) NOT NULL,
        description TEXT NOT NULL,
        category VARCHAR(32) NOT NULL,
        orderIndex INT NOT NULL DEFAULT 0,
        createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    console.log("[Database] Auto-created tables (if not existing).");
  } catch (error) {
    console.error("[Database] Auto table creation failed:", error);
  }
}

export async function getDb() {
  if (_db) return _db;

  if (!process.env.DATABASE_URL) {
    throw new Error("[Database] DATABASE_URL is required. This application uses Supabase PostgreSQL only.");
  }

  try {
    console.log("[Database] Attempting PostgreSQL connection...");

    // PostgreSQL connection (Supabase) - Optimized for quick connections
    // Supabase requires SSL - rejectUnauthorized: false needed for Vercel serverless
    // to work with Supabase's self-signed certificates in the free tier
    // Pool configuration optimized for serverless/low-latency connections
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: {
        rejectUnauthorized: false,
      },
      // Connection timeout for Vercel serverless environment (15 seconds)
      connectionTimeoutMillis: 15000,
      // Maximum number of connections in pool - limited for serverless
      max: 2,
      // How long a connection can be idle before being released
      idleTimeoutMillis: 10000,
      // Connection acquisition timeout
      waitForConnections: true,
      // Queue for connections (how many connection requests can wait)
      connectionLimit: 2,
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
}
