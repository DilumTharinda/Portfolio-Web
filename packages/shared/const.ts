export const COOKIE_NAME = "app_session_id";
export const ONE_YEAR_MS = 1000 * 60 * 60 * 24 * 365;
export const UNAUTHED_ERR_MSG = "Please login (10001)";
export const NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";

export const BLOG_CATEGORIES = [
  "DevOps & Cloud",
  "IoT & Embedded",
  "Software Development",
  "AI",
  "UI/UX",
  "Other",
] as const;

export type BlogCategory = (typeof BLOG_CATEGORIES)[number];

const LEGACY_BLOG_CATEGORY_MAP: Record<string, BlogCategory> = {
  devops: "DevOps & Cloud",
  cloud: "DevOps & Cloud",
  "devops & cloud": "DevOps & Cloud",
  iot: "IoT & Embedded",
  "iot & embedded": "IoT & Embedded",
  "full stack": "Software Development",
  architecture: "Software Development",
  "software development": "Software Development",
  ai: "AI",
  "ui/ux": "UI/UX",
  general: "Other",
  other: "Other",
};

export function normalizeBlogCategory(raw: string | null | undefined): BlogCategory {
  if (!raw) return "Other";
  const mapped = LEGACY_BLOG_CATEGORY_MAP[raw.trim().toLowerCase()];
  return mapped ?? "Other";
}

export type BlogAttachmentKind = "image" | "pdf" | "word" | "excel" | "powerpoint" | "file";

export type BlogAttachment = {
  name: string;
  url: string;
  mimeType: string;
  size: number;
  kind: BlogAttachmentKind;
};
