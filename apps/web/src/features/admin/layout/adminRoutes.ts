import type { ComponentType } from "react";
import {
  Award,
  Bell,
  Database,
  FileText,
  FolderGit2,
  History,
  LayoutDashboard,
  Mail,
  Milestone,
  Shield,
  UserRound,
} from "lucide-react";

export type AdminNavItem = {
  value: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  groupHeader?: string;
};

export type AdminSearchMatch = {
  id: string;
  label: string;
  detail: string;
  section: string;
};

export const SECTION_TO_SLUG: Record<string, string> = {
  overview: "dashboard",
  profile: "profile",
  skills: "milestones",
  projects: "projects",
  certificates: "certificates",
  blog: "blog",
  messages: "messages",
  audit: "audit",
  database: "backup",
  notifications: "notifications",
  account: "account",
};

export const SLUG_TO_SECTION: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(SECTION_TO_SLUG).map(([section, slug]) => [slug, section]),
  ),
  // Keep legacy URLs working
  database: "database",
  skills: "skills",
};

export const adminNavigationItems: AdminNavItem[] = [
  { value: "overview", label: "Dashboard Overview", icon: LayoutDashboard, groupHeader: "Overview" },
  { value: "profile", label: "Profile & Theme", icon: UserRound, groupHeader: "Content management" },
  { value: "skills", label: "Milestones", icon: Milestone },
  { value: "projects", label: "Projects", icon: FolderGit2 },
  { value: "certificates", label: "Certificates", icon: Award },
  { value: "blog", label: "Blog Posts", icon: FileText },
  { value: "messages", label: "Messages", icon: Mail },
  { value: "audit", label: "Audit Log", icon: History },
  { value: "database", label: "Backup & Restore", icon: Database },
  { value: "notifications", label: "Notifications", icon: Bell, groupHeader: "Notifications" },
  { value: "account", label: "Account & Security", icon: Shield, groupHeader: "Account" },
];
