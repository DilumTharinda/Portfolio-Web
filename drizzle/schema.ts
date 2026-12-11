import { pgTable, serial, text, varchar, timestamp, boolean, integer, jsonb, index } from "drizzle-orm/pg-core";
import type { BlogAttachment } from "../packages/shared/const";

// Users table (for authentication — excluded from Backup & Restore)
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: varchar("open_id", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  passwordHash: text("password_hash"),
  twoFactorEnabled: boolean("two_factor_enabled").notNull().default(true),
  otpEmail: varchar("otp_email", { length: 320 }),
  failedLoginAttempts: integer("failed_login_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { mode: "string", withTimezone: true }),
  pendingOtpHash: text("pending_otp_hash"),
  pendingOtpExpiresAt: timestamp("pending_otp_expires_at", { mode: "string", withTimezone: true }),
  pendingOtpPurpose: varchar("pending_otp_purpose", { length: 24 }),
  pendingOtpAttempts: integer("pending_otp_attempts").notNull().default(0),
  pendingOtpChallengeId: varchar("pending_otp_challenge_id", { length: 64 }),
  loginMethod: varchar("login_method", { length: 64 }),
  role: varchar("role", { length: 16 }).notNull().default("user"),
  tokenVersion: integer("token_version").notNull().default(0),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "string" }).notNull().defaultNow(),
  lastSignedIn: timestamp("last_signed_in", { mode: "string" }).notNull().defaultNow(),
});

// Active & historical admin login sessions (excluded from Backup & Restore)
export const userSessions = pgTable("user_sessions", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  deviceLabel: varchar("device_label", { length: 120 }).notNull().default("Unknown device"),
  ipAddress: varchar("ip_address", { length: 64 }).notNull().default("Unknown"),
  status: varchar("status", { length: 16 }).notNull().default("active"),
  createdAt: timestamp("created_at", { mode: "string", withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { mode: "string", withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { mode: "string", withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { mode: "string", withTimezone: true }),
}, table => [
  index("user_sessions_user_status_idx").on(table.userId, table.status, table.lastSeenAt),
]);

// Profile settings table
export const profileSettings = pgTable("profile_settings", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull().default("Dilum Tharinda"),
  title: varchar("title", { length: 255 }).notNull().default("Aspiring DevOps Engineer | Full-Stack Developer & IoT Enthusiast"),
  bio: text("bio").notNull(),
  avatarUrl: text("avatar_url").notNull(),
  githubUrl: varchar("github_url", { length: 255 }),
  linkedinUrl: varchar("linkedin_url", { length: 255 }),
  twitterUrl: varchar("twitter_url", { length: 255 }),
  email: varchar("email", { length: 320 }),
  cvUrl: text("cv_url"),
  activeTheme: varchar("active_theme", { length: 16 }).notNull().default("devops"),
  updatedAt: timestamp("updated_at", { mode: "string" }).notNull().defaultNow(),
});

// Experience & Education timeline table
export const experiences = pgTable("experiences", {
  id: serial("id").primaryKey(),
  type: varchar("type", { length: 16 }).notNull().default("work"),
  role: varchar("role", { length: 255 }).notNull(),
  organization: varchar("organization", { length: 255 }).notNull(),
  location: varchar("location", { length: 128 }),
  startDate: varchar("start_date", { length: 32 }).notNull(),
  endDate: varchar("end_date", { length: 32 }),
  isCurrent: boolean("is_current").notNull().default(false),
  summary: text("summary").notNull(),
  technologies: text("technologies"),
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "string" }).notNull().defaultNow(),
});

// Projects table
export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  summary: text("summary").notNull(),
  category: varchar("category", { length: 32 }).notNull(),
  imageUrl: text("image_url").notNull(),
  githubUrl: text("github_url"),
  liveUrl: text("live_url"),
  technologies: text("technologies"),
  problem: text("problem"),
  architecture: text("architecture"),
  impact: text("impact"),
  status: varchar("status", { length: 16 }).notNull().default("Published"),
  featured: boolean("featured").notNull().default(false),
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "string" }).notNull().defaultNow(),
}, (table) => [
  index("projects_status_order_idx").on(table.status, table.orderIndex),
]);

// Certificates table
export const certificates = pgTable("certificates", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  issuer: varchar("issuer", { length: 255 }).notNull(),
  credentialId: varchar("credential_id", { length: 255 }),
  issueDate: varchar("issue_date", { length: 64 }).notNull(),
  expiryDate: varchar("expiry_date", { length: 64 }),
  verificationUrl: text("verification_url"),
  badgeUrl: text("badge_url"),
  category: varchar("category", { length: 32 }).notNull().default("General"),
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
});

// Blog posts table
export const blogPosts = pgTable("blog_posts", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  summary: text("summary").notNull(),
  content: text("content").notNull(),
  category: varchar("category", { length: 32 }).notNull(),
  tags: text("tags"),
  coverImage: text("cover_image"),
  externalUrl: text("external_url"),
  attachments: jsonb("attachments").$type<BlogAttachment[]>().notNull().default([]),
  status: varchar("status", { length: 16 }).notNull().default("Published"),
  published: boolean("published").notNull().default(true),
  readTime: varchar("read_time", { length: 32 }).notNull().default("5 min read"),
  likes: integer("likes").notNull().default(0),
  dislikes: integer("dislikes").notNull().default(0),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "string" }).notNull().defaultNow(),
});

// Blog comments table
export const blogComments = pgTable("blog_comments", {
  id: serial("id").primaryKey(),
  blogId: integer("blog_id").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  content: text("content").notNull(),
  likes: integer("likes").notNull().default(0),
  dislikes: integer("dislikes").notNull().default(0),
  isAuthor: boolean("is_author").notNull().default(false),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
}, (table) => [
  index("blog_comments_blog_created_idx").on(table.blogId, table.createdAt),
]);

// Email attachment stored on a contact message reply
export type ContactMessageAttachment = {
  name: string;
  url: string;
  contentType?: string;
  size?: number;
};

// Contact message reply thread item (outbound from portfolio or inbound visitor reply)
export type ContactMessageReply = {
  id: string;
  direction: "outbound" | "inbound";
  senderName: string;
  senderEmail: string;
  subject: string;
  body: string;
  attachments?: ContactMessageAttachment[];
  messageId?: string;
  sentAt: string;
};

// Contact messages table
export const contactMessages = pgTable("contact_messages", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  subject: varchar("subject", { length: 255 }).notNull(),
  message: text("message").notNull(),
  read: boolean("read").notNull().default(false),
  archived: boolean("archived").notNull().default(false),
  replies: jsonb("replies").$type<ContactMessageReply[]>().notNull().default([]),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
});

// Admin notifications table
export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  type: varchar("type", { length: 24 }).notNull().default("system"),
  title: varchar("title", { length: 255 }).notNull(),
  subtitle: varchar("subtitle", { length: 255 }),
  body: text("body"),
  targetSection: varchar("target_section", { length: 32 }),
  resourceId: varchar("resource_id", { length: 64 }),
  read: boolean("read").notNull().default(false),
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at", { mode: "string", withTimezone: true }).notNull().defaultNow(),
}, table => [
  index("notifications_state_created_idx").on(table.archived, table.read, table.createdAt),
]);

// Append-only activity history. Updates and deletes are not exposed by the app.
export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  occurredAt: timestamp("occurred_at", { mode: "string", withTimezone: true }).notNull().defaultNow(),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "set null" }),
  actorIdentifier: varchar("actor_identifier", { length: 255 }),
  actorName: varchar("actor_name", { length: 255 }),
  actorRole: varchar("actor_role", { length: 32 }),
  actorType: varchar("actor_type", { length: 24 }).notNull(),
  action: varchar("action", { length: 128 }).notNull(),
  category: varchar("category", { length: 32 }).notNull(),
  severity: varchar("severity", { length: 16 }).notNull(),
  outcome: varchar("outcome", { length: 16 }).notNull(),
  resourceType: varchar("resource_type", { length: 64 }),
  resourceId: varchar("resource_id", { length: 128 }),
  changedFields: jsonb("changed_fields").$type<string[]>(),
  beforeData: jsonb("before_data").$type<Record<string, unknown> | null>(),
  afterData: jsonb("after_data").$type<Record<string, unknown> | null>(),
  ipAddress: varchar("ip_address", { length: 64 }),
  geoCountry: varchar("geo_country", { length: 128 }),
  geoRegion: varchar("geo_region", { length: 128 }),
  geoCity: varchar("geo_city", { length: 128 }),
  userAgent: text("user_agent"),
  requestId: varchar("request_id", { length: 128 }),
  details: jsonb("details").$type<Record<string, unknown>>(),
}, table => [
  index("audit_logs_occurred_at_idx").on(table.occurredAt),
  index("audit_logs_actor_user_id_idx").on(table.actorUserId),
  index("audit_logs_category_severity_idx").on(table.category, table.severity),
  index("audit_logs_resource_idx").on(table.resourceType, table.resourceId),
]);

// Short-lived, privacy-conscious visit attribution; never stores visitor IPs or user agents.
export const trafficVisits = pgTable("traffic_visits", {
  id: serial("id").primaryKey(),
  occurredAt: timestamp("occurred_at", { mode: "string", withTimezone: true }).notNull().defaultNow(),
  requestKey: varchar("request_key", { length: 64 }).notNull().unique(),
  sourceCategory: varchar("source_category", { length: 16 }).notNull(),
  sourceName: varchar("source_name", { length: 128 }).notNull(),
  campaignSource: varchar("campaign_source", { length: 100 }),
  campaignMedium: varchar("campaign_medium", { length: 100 }),
  campaignName: varchar("campaign_name", { length: 100 }),
  landingPage: varchar("landing_page", { length: 128 }).notNull(),
}, table => [
  index("traffic_visits_occurred_at_idx").on(table.occurredAt),
  index("traffic_visits_source_idx").on(table.sourceCategory, table.sourceName),
]);

// App settings table (key-value store for admin/system configuration like audit retention)
export const appSettings = pgTable("app_settings", {
  key: varchar("key", { length: 64 }).primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { mode: "string" }).notNull().defaultNow(),
});

// Distributed rate-limit buckets backed by PostgreSQL (safe across Vercel serverless instances)
export const rateLimits = pgTable("rate_limits", {
  key: varchar("key", { length: 160 }).primaryKey(),
  count: integer("count").notNull().default(1),
  resetAt: timestamp("reset_at", { mode: "string", withTimezone: true }).notNull(),
}, table => [
  index("rate_limits_reset_at_idx").on(table.resetAt),
]);

// Server-side visitor reaction deduplication (prevents client-controlled like/dislike inflation)
export const contentReactions = pgTable("content_reactions", {
  key: varchar("key", { length: 160 }).primaryKey(),
  reaction: varchar("reaction", { length: 16 }).notNull(),
  updatedAt: timestamp("updated_at", { mode: "string", withTimezone: true }).notNull().defaultNow(),
});

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type ProfileSettings = typeof profileSettings.$inferSelect;
export type Experience = typeof experiences.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Certificate = typeof certificates.$inferSelect;
export type BlogPost = typeof blogPosts.$inferSelect;
export type BlogComment = typeof blogComments.$inferSelect;
export type ContactMessage = typeof contactMessages.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
export type TrafficVisit = typeof trafficVisits.$inferSelect;
