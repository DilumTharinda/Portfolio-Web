import { sql } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";

// NOTE: Runtime schema bootstrap (CREATE TABLE IF NOT EXISTS). The long-term plan is to
// replace this with generated Drizzle migrations (see docs/ARCHITECTURE.md). Until the
// production DB is baselined, this keeps fresh environments working.

/**
 * Auto-create all tables if they don't exist.
 * Called once on first successful DB connection.
 */
export async function autoCreateTables(db: ReturnType<typeof drizzle>) {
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
    await db.execute(sql.raw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_enabled BOOLEAN NOT NULL DEFAULT TRUE"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_email VARCHAR(320)"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_login_attempts INT NOT NULL DEFAULT 0"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_otp_hash TEXT"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_otp_expires_at TIMESTAMPTZ"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_otp_purpose VARCHAR(24)"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_otp_attempts INT NOT NULL DEFAULT 0"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_otp_challenge_id VARCHAR(64)"
    ));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS user_sessions (
        id VARCHAR(64) PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        device_label VARCHAR(120) NOT NULL DEFAULT 'Unknown device',
        ip_address VARCHAR(64) NOT NULL DEFAULT 'Unknown',
        status VARCHAR(16) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ
      )
    `));
    await db.execute(sql.raw(
      "CREATE INDEX IF NOT EXISTS user_sessions_user_status_idx ON user_sessions (user_id, status, last_seen_at DESC)"
    ));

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
        external_url TEXT,
        attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
        status VARCHAR(16) NOT NULL DEFAULT 'Published',
        published BOOLEAN NOT NULL DEFAULT TRUE,
        read_time VARCHAR(32) NOT NULL DEFAULT '5 min read',
        likes INT NOT NULL DEFAULT 0,
        dislikes INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));
    await db.execute(sql.raw(
      "ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS dislikes INT NOT NULL DEFAULT 0"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS external_url TEXT"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'Published'"
    ));
    await db.execute(sql.raw(
      "UPDATE blog_posts SET status = 'Draft' WHERE published = FALSE AND status = 'Published'"
    ));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS blog_comments (
        id SERIAL PRIMARY KEY,
        blog_id INT NOT NULL,
        name VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        likes INT NOT NULL DEFAULT 0,
        dislikes INT NOT NULL DEFAULT 0,
        is_author BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));
    await db.execute(sql.raw(
      "ALTER TABLE blog_comments ADD COLUMN IF NOT EXISTS likes INT NOT NULL DEFAULT 0"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE blog_comments ADD COLUMN IF NOT EXISTS dislikes INT NOT NULL DEFAULT 0"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE blog_comments ADD COLUMN IF NOT EXISTS is_author BOOLEAN NOT NULL DEFAULT FALSE"
    ));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS contact_messages (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(320) NOT NULL,
        subject VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        read BOOLEAN NOT NULL DEFAULT FALSE,
        archived BOOLEAN NOT NULL DEFAULT FALSE,
        replies JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));
    await db.execute(sql.raw(
      "ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE"
    ));
    await db.execute(sql.raw(
      "ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS replies JSONB NOT NULL DEFAULT '[]'::jsonb"
    ));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        type VARCHAR(24) NOT NULL DEFAULT 'system',
        title VARCHAR(255) NOT NULL,
        subtitle VARCHAR(255),
        body TEXT,
        target_section VARCHAR(32),
        resource_id VARCHAR(64),
        read BOOLEAN NOT NULL DEFAULT FALSE,
        archived BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));
    await db.execute(sql.raw(
      "CREATE INDEX IF NOT EXISTS notifications_state_created_idx ON notifications (archived, read, created_at DESC)"
    ));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS profile_settings (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL DEFAULT 'Dilum Tharinda',
        title VARCHAR(255) NOT NULL DEFAULT 'Aspiring DevOps Engineer | Full-Stack Developer & IoT Enthusiast',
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
      CREATE TABLE IF NOT EXISTS experiences (
        id SERIAL PRIMARY KEY,
        type VARCHAR(16) NOT NULL DEFAULT 'work',
        role VARCHAR(255) NOT NULL,
        organization VARCHAR(255) NOT NULL,
        location VARCHAR(128),
        start_date VARCHAR(32) NOT NULL,
        end_date VARCHAR(32),
        is_current BOOLEAN NOT NULL DEFAULT FALSE,
        summary TEXT NOT NULL,
        technologies TEXT,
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

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key VARCHAR(64) PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS rate_limits (
        key VARCHAR(160) PRIMARY KEY,
        count INT NOT NULL DEFAULT 1,
        reset_at TIMESTAMPTZ NOT NULL
      )
    `));
    await db.execute(sql.raw(
      "CREATE INDEX IF NOT EXISTS rate_limits_reset_at_idx ON rate_limits (reset_at)"
    ));

    await db.execute(sql.raw(`
      CREATE TABLE IF NOT EXISTS content_reactions (
        key VARCHAR(160) PRIMARY KEY,
        reaction VARCHAR(16) NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `));

    // One-time sample seed for experiences (generated from current portfolio data)
    const seedCheck = await db.execute(sql.raw(`
      SELECT
        (SELECT COUNT(*)::int FROM experiences) AS exp_count,
        (SELECT value FROM app_settings WHERE key = 'experiences_seeded' LIMIT 1) AS seeded
    `));
    const seedRow = (seedCheck.rows?.[0] ?? {}) as { exp_count?: number; seeded?: string | null };
    if (Number(seedRow.exp_count ?? 0) === 0 && seedRow.seeded !== "true") {
      await db.execute(sql.raw(`
        INSERT INTO experiences (type, role, organization, location, start_date, end_date, is_current, summary, technologies, order_index)
        VALUES
          ('work', 'Full Stack & Cloud Engineer', 'Independent & Freelance Projects', 'Remote', '2024-06-01', NULL, TRUE,
           'Architected and deployed cloud-hosted full-stack platforms including Planora (collaborative task management with real-time notifications and analytics) and automated CI/CD pipelines with Vercel, Supabase, and GitHub Actions.',
           'React, TypeScript, Node.js, PostgreSQL, Docker, AWS, GitHub Actions', 0),
          ('work', 'Embedded Systems & Robotics Builder', 'Hardware & IoT Lab Projects', 'Sri Lanka', '2023-08-01', '2024-12-01', FALSE,
           'Designed bare-metal ATmega328P microcontroller circuits with 5V voltage regulation and ISP flashing, and engineered an autonomous maze-solving micromouse robot with real-time sensor feedback.',
           'ATmega328P, Arduino, C++, Embedded C, PCB Prototyping, Sensors', 1),
          ('work', 'Desktop & Web Application Developer', 'Academic & Client Software Projects', 'Sri Lanka', '2022-09-01', '2023-11-01', FALSE,
           'Built a Supermarket Management desktop POS & inventory system in Java Swing + MySQL, an interactive Flappy Bird 2D remake in C++/SFML, and responsive web portals such as Edu Online.',
           'Java, Swing GUI, MySQL, C++, SFML, HTML5, CSS3, JavaScript', 2),
          ('education', 'BSc (Hons) in Software Engineering / Computer Science', 'University Undergraduate Program', 'Sri Lanka', '2022-05-01', NULL, TRUE,
           'Focused on software architecture, distributed cloud systems, embedded electronics, data structures, and full-stack web engineering alongside AWS Cloud Practitioner Essentials certification.',
           'Cloud Computing, Embedded Systems, Software Architecture, Databases, AI', 3)
      `));
      await db.execute(sql.raw(`
        INSERT INTO app_settings (key, value)
        VALUES ('experiences_seeded', 'true')
        ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = CURRENT_TIMESTAMP
      `));
      console.log("[Database] Seeded sample experiences data.");
    }

    console.log("[Database] Auto-created tables (if not existing).");
  } catch (error) {
    console.error("[Database] Auto table creation failed:", error);
  }
}
