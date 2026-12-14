import type { Profile } from "@/types/profile";

const BOOT_PROFILE_STORAGE_KEY = "portfolio_boot_profile_v1";

export interface BootProfileSnapshot {
  name?: string;
  title?: string;
  bio?: string;
  email?: string | null;
  githubUrl?: string | null;
  activeTheme?: "devops" | "iot" | "fullstack" | string;
}

export function readBootProfileCache(): BootProfileSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(BOOT_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BootProfileSnapshot;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function writeBootProfileCache(profile: Partial<Profile> | BootProfileSnapshot | null | undefined) {
  if (typeof window === "undefined" || !profile) return;
  try {
    const snapshot: BootProfileSnapshot = {
      name: profile.name?.trim() || undefined,
      title: profile.title?.trim() || undefined,
      bio: profile.bio?.trim() || undefined,
      email: profile.email?.trim() || null,
      githubUrl: profile.githubUrl?.trim() || null,
      activeTheme: profile.activeTheme || "devops",
    };
    window.localStorage.setItem(BOOT_PROFILE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota / private mode errors
  }
}
