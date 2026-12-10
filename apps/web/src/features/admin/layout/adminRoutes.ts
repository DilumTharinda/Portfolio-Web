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
  // OVERVIEW
  { value: "overview", label: "Dashboard Overview", icon: LayoutDashboard, groupHeader: "Overview" },

  // PORTFOLIO (Public site content)
  { value: "profile", label: "Profile & Theme", icon: UserRound, groupHeader: "Portfolio" },
  { value: "projects", label: "Projects", icon: FolderGit2 },
  { value: "blog", label: "Blog Posts", icon: FileText },
  { value: "certificates", label: "Certificates", icon: Award },
  { value: "skills", label: "Milestones", icon: Milestone },

  // INBOX (Communication & alerts)
  { value: "messages", label: "Messages", icon: Mail, groupHeader: "Inbox" },
  { value: "notifications", label: "Notifications", icon: Bell },

  // SYSTEM & SECURITY (Admin operations)
  { value: "account", label: "Account & Security", icon: Shield, groupHeader: "System & Security" },
  { value: "audit", label: "Audit Log", icon: History },
  { value: "database", label: "Backup & Restore", icon: Database },
];
