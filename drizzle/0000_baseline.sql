CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_user_id" integer,
	"actor_identifier" varchar(255),
	"actor_name" varchar(255),
	"actor_role" varchar(32),
	"actor_type" varchar(24) NOT NULL,
	"action" varchar(128) NOT NULL,
	"category" varchar(32) NOT NULL,
	"severity" varchar(16) NOT NULL,
	"outcome" varchar(16) NOT NULL,
	"resource_type" varchar(64),
	"resource_id" varchar(128),
	"changed_fields" jsonb,
	"before_data" jsonb,
	"after_data" jsonb,
	"ip_address" varchar(64),
	"geo_country" varchar(128),
	"geo_region" varchar(128),
	"geo_city" varchar(128),
	"user_agent" text,
	"request_id" varchar(128),
	"details" jsonb
);
--> statement-breakpoint
CREATE TABLE "blog_comments" (
	"id" serial PRIMARY KEY NOT NULL,
	"blog_id" integer NOT NULL,
	"name" varchar(255) NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blog_posts" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"summary" text NOT NULL,
	"content" text NOT NULL,
	"category" varchar(32) NOT NULL,
	"tags" text,
	"cover_image" text,
	"published" boolean DEFAULT true NOT NULL,
	"read_time" varchar(32) DEFAULT '5 min read' NOT NULL,
	"likes" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "blog_posts_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "certificates" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"issuer" varchar(255) NOT NULL,
	"credential_id" varchar(255),
	"issue_date" varchar(64) NOT NULL,
	"expiry_date" varchar(64),
	"verification_url" text,
	"badge_url" text,
	"category" varchar(32) DEFAULT 'General' NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contact_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"email" varchar(320) NOT NULL,
	"subject" varchar(255) NOT NULL,
	"message" text NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profile_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) DEFAULT 'Alex Chen' NOT NULL,
	"title" varchar(255) DEFAULT 'DevOps, IoT & Full Stack Principal Engineer' NOT NULL,
	"bio" text NOT NULL,
	"avatar_url" text NOT NULL,
	"github_url" varchar(255),
	"linkedin_url" varchar(255),
	"twitter_url" varchar(255),
	"email" varchar(320),
	"cv_url" text,
	"active_theme" varchar(16) DEFAULT 'devops' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"summary" text NOT NULL,
	"category" varchar(32) NOT NULL,
	"image_url" text NOT NULL,
	"github_url" text,
	"live_url" text,
	"technologies" text,
	"problem" text,
	"architecture" text,
	"impact" text,
	"status" varchar(16) DEFAULT 'Published' NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "projects_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"level" varchar(64) NOT NULL,
	"description" text NOT NULL,
	"category" varchar(32) NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "traffic_visits" (
	"id" serial PRIMARY KEY NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"request_key" varchar(64) NOT NULL,
	"source_category" varchar(16) NOT NULL,
	"source_name" varchar(128) NOT NULL,
	"campaign_source" varchar(100),
	"campaign_medium" varchar(100),
	"campaign_name" varchar(100),
	"landing_page" varchar(128) NOT NULL,
	CONSTRAINT "traffic_visits_request_key_unique" UNIQUE("request_key")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"open_id" varchar(64) NOT NULL,
	"name" text,
	"email" varchar(320),
	"login_method" varchar(64),
	"role" varchar(16) DEFAULT 'user' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"last_signed_in" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_open_id_unique" UNIQUE("open_id")
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_occurred_at_idx" ON "audit_logs" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_user_id_idx" ON "audit_logs" USING btree ("actor_user_id");--> statement-breakpoint
CREATE INDEX "audit_logs_category_severity_idx" ON "audit_logs" USING btree ("category","severity");--> statement-breakpoint
CREATE INDEX "audit_logs_resource_idx" ON "audit_logs" USING btree ("resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "blog_comments_blog_created_idx" ON "blog_comments" USING btree ("blog_id","created_at");--> statement-breakpoint
CREATE INDEX "projects_status_order_idx" ON "projects" USING btree ("status","order_index");--> statement-breakpoint
CREATE INDEX "traffic_visits_occurred_at_idx" ON "traffic_visits" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "traffic_visits_source_idx" ON "traffic_visits" USING btree ("source_category","source_name");