import { pgTable, serial, text, varchar, timestamp, boolean, integer } from "drizzle-orm/pg-core";

// Users table (for authentication)
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: varchar("open_id", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("login_method", { length: 64 }),
  role: varchar("role", { length: 16 }).notNull().default("user"),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "string" }).notNull().defaultNow(),
  lastSignedIn: timestamp("last_signed_in", { mode: "string" }).notNull().defaultNow(),
});

// Profile settings table
export const profileSettings = pgTable("profile_settings", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull().default("Alex Chen"),
  title: varchar("title", { length: 255 }).notNull().default("DevOps, IoT & Full Stack Principal Engineer"),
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

// Skills table
export const skills = pgTable("skills", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  level: varchar("level", { length: 64 }).notNull(),
  description: text("description").notNull(),
  category: varchar("category", { length: 32 }).notNull(),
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
  featured: boolean("featured").notNull().default(false),
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "string" }).notNull().defaultNow(),
});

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
  published: boolean("published").notNull().default(true),
  readTime: varchar("read_time", { length: 32 }).notNull().default("5 min read"),
  likes: integer("likes").notNull().default(0),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "string" }).notNull().defaultNow(),
});

// Blog comments table
export const blogComments = pgTable("blog_comments", {
  id: serial("id").primaryKey(),
  blogId: integer("blog_id").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
});

// Contact messages table
export const contactMessages = pgTable("contact_messages", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  subject: varchar("subject", { length: 255 }).notNull(),
  message: text("message").notNull(),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
});

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type ProfileSettings = typeof profileSettings.$inferSelect;
export type Skill = typeof skills.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Certificate = typeof certificates.$inferSelect;
export type BlogPost = typeof blogPosts.$inferSelect;
export type BlogComment = typeof blogComments.$inferSelect;
export type ContactMessage = typeof contactMessages.$inferSelect;
