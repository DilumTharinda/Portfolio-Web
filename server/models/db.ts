import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { drizzle as drizzleMySQL } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { sql } from "drizzle-orm";
import { jsonDb } from "./jsonDb";

let _db: ReturnType<typeof drizzle> | ReturnType<typeof drizzle> | null = null;
let _dbAttempted = false;
let _usingJsonFallback = false;

// Detect database type from connection string
function getDbType(url: string): "mysql" | "postgres" {
  if (url.startsWith("mysql://") || url.startsWith("mysql2://")) return "mysql";
  if (url.startsWith("postgresql://") || url.startsWith("postgres://")) return "postgres";
  return "postgres";
}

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

  // Only attempt connection once to avoid repeated timeout delays
  if (_dbAttempted) return null;
  _dbAttempted = true;

  if (!process.env.DATABASE_URL) {
    console.warn("[Database] DATABASE_URL not set. Using JSON file storage fallback.");
    _usingJsonFallback = true;
    return null;
  }

  const dbType = getDbType(process.env.DATABASE_URL);
  console.log(`[Database] Detected database type: ${dbType}`);

  try {
    console.log(`[Database] Attempting ${dbType} connection...`);

    let db: any;
    if (dbType === "mysql") {
      // MySQL connection with SSL for Aiven
      const isAiven = process.env.DATABASE_URL.includes("aiven") || 
                      process.env.DATABASE_URL.includes("aivencloud.com") || 
                      process.env.DATABASE_URL.includes("avns");
      
      const pool = mysql.createPool({
        uri: process.env.DATABASE_URL,
        ssl: isAiven ? { rejectUnauthorized: false } : undefined,
      });
      
      db = drizzleMySQL(pool);
      console.log(`[Database] MySQL connected successfully${isAiven ? " (Aiven SSL)" : ""}.`);
    } else {
      // PostgreSQL connection (Supabase)
      const pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false },
      });
      
      db = drizzle(pool);
      console.log("[Database] PostgreSQL connected successfully.");
    }

    // Test the connection
    await db.execute(sql`SELECT 1`);
    console.log(`[Database] ${dbType} connected successfully.`);
    
    // Auto-create tables
    await autoCreateTables(db, dbType === "mysql" ? "mysql" : "postgres");
    
    _db = db;
    return db;
  } catch (error) {
    const err = error as Error;
    console.error(`[Database] Failed to connect to ${dbType}:`);
    console.error("[Database] Error:", err.message);
    if (err.message.includes("access denied")) {
      console.error("[Database] Hint: Check DATABASE_URL username/password in .env");
    }
    if (err.message.includes("connect ECONNREFUSED")) {
      console.error("[Database] Hint: Database server is not running or port is wrong");
    }
    console.warn("[Database] Falling back to JSON file storage.");
    _usingJsonFallback = true;
    _db = null;
    return null;
  }
}

/**
 * Check if we are using JSON file fallback instead of PostgreSQL.
 */
export function isUsingJsonFallback(): boolean {
  return _usingJsonFallback;
}

/**
 * Get the JSON DB instance (always available).
 */
export function getJsonDb() {
  return jsonDb;
}
