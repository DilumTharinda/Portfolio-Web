import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThemePillSwitch } from "@/components/ThemePillSwitch";
import {
  ArrowUpRight,
  ExternalLink,
  LogOut,
  Menu,
  PanelLeftClose,
  Search,
  Shield,
  UserRound,
  X,
} from "lucide-react";
import { NotificationBellPopover } from "../components/NotificationBellPopover";
import type { AdminSearchMatch } from "./adminRoutes";

export type AdminTopbarProps = {
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  onToggleSidebar: () => void;
  onToggleMobileMenu: () => void;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  searchMatches: AdminSearchMatch[];
  onSelectSearchMatch: (section: string) => void;
  onNotificationNavigate: (section: string, resourceId?: string | null) => void;
  onSelectSection: (section: string) => void;
  onSignOut: () => void;
  theme: string;
  onToggleTheme?: () => void;
  ownerName: string;
  ownerEmail?: string | null;
  ownerAvatarUrl?: string | null;
};

export function AdminTopbar({
  sidebarCollapsed,
  mobileMenuOpen,
  onToggleSidebar,
  onToggleMobileMenu,
  searchQuery,
  onSearchQueryChange,
  searchMatches,
  onSelectSearchMatch,
  onNotificationNavigate,
  onSelectSection,
  onSignOut,
  theme,
  onToggleTheme,
  ownerName,
  ownerEmail,
  ownerAvatarUrl,
}: AdminTopbarProps) {
  const isDesktop = typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
  const searchTerm = searchQuery.trim();
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [profileMenuOpen]);

  return (
    <header
      className={`admin-topbar admin-dashboard-topbar admin-mobile-topbar fixed inset-x-0 top-0 z-30 border-b border-border/80 bg-background/95 shadow-sm backdrop-blur-xl transition-[left] duration-200 ${
        sidebarCollapsed ? "lg:left-0" : "lg:left-[216px]"
      }`}
    >
      <div className="flex min-h-[54px] w-full flex-nowrap items-center justify-between gap-2.5 px-3 py-1.5 sm:gap-4 sm:px-4">
        {/* LEFT GROUP: Menu + Visit Site (hidden on mobile) + Search Bar */}
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-xl border-border bg-card text-foreground shadow-sm transition-colors hover:bg-accent"
            aria-label="Toggle navigation menu"
            aria-expanded={isDesktop ? !sidebarCollapsed : mobileMenuOpen}
            title="Toggle navigation menu"
            onClick={() => {
              if (isDesktop) {
                onToggleSidebar();
              } else {
                onToggleMobileMenu();
              }
            }}
          >
            {isDesktop ? (
              sidebarCollapsed ? (
                <Menu className="h-[18px] w-[18px]" />
              ) : (
                <PanelLeftClose className="h-[18px] w-[18px]" />
              )
            ) : mobileMenuOpen ? (
              <X className="h-[18px] w-[18px]" />
            ) : (
              <Menu className="h-[18px] w-[18px]" />
            )}
          </Button>

          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-9 shrink-0 items-center gap-1.5 rounded-xl bg-foreground px-3.5 text-xs font-semibold text-background shadow-sm transition-opacity hover:opacity-90 sm:inline-flex"
            title="Open live portfolio in a new tab"
          >
            <span>Visit Site</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>

          <div className="admin-topbar-search relative min-w-0 flex-1 max-w-[240px] sm:max-w-[300px] lg:max-w-[380px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="admin-search"
              value={searchQuery}
              onChange={event => onSearchQueryChange(event.target.value)}
              placeholder="Search..."
              aria-label="Search portfolio content"
              className="h-9 w-full rounded-xl border-border bg-card pl-9 pr-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground"
            />
            {searchTerm && (
              <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl">
                {searchMatches.length ? (
                  searchMatches.map(match => (
                    <button
                      key={match.id}
                      type="button"
                      className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                      onClick={() => onSelectSearchMatch(match.section)}
                    >
                      <span className="min-w-0 truncate text-sm">{match.label}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{match.detail}</span>
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-3 text-sm text-muted-foreground">No matching sections or content.</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT GROUP: Owner Pill + Dark/Light Switch + Notification Bell + Profile Icon */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <div className="hidden h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground shadow-sm lg:inline-flex">
            <Shield className="h-3.5 w-3.5 text-foreground" />
            <span className="text-foreground">Owner</span>
          </div>

          <ThemePillSwitch theme={theme} onToggle={onToggleTheme} />

          <NotificationBellPopover onNavigate={onNotificationNavigate} />

          {/* Current Profile Icon UI (unchanged) + Desktop-only Profile Panel Dropdown */}
          <div ref={profileRef} className="admin-topbar-avatar relative shrink-0">
            <button
              type="button"
              aria-label="Open profile menu"
              aria-expanded={profileMenuOpen}
              onClick={() => {
                if (window.matchMedia("(min-width: 640px)").matches) {
                  setProfileMenuOpen(v => !v);
                }
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-background bg-secondary text-sm font-semibold text-secondary-foreground shadow-sm ring-1 ring-border transition-opacity sm:cursor-pointer sm:hover:opacity-90"
            >
              {ownerAvatarUrl ? (
                <img src={ownerAvatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                ownerName.charAt(0).toUpperCase()
              )}
            </button>

            {profileMenuOpen && (
              <div className="backup-page absolute right-0 top-full z-50 mt-2 hidden w-64 overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl sm:block">
                <div className="flex items-center gap-3 border-b border-border px-4 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-semibold">
                    {ownerAvatarUrl ? (
                      <img src={ownerAvatarUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      ownerName.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[0.82rem] font-semibold text-foreground">{ownerName}</div>
                    <div className="truncate text-[0.72rem] text-muted-foreground">
                      {ownerEmail || "Owner · Admin"}
                    </div>
                  </div>
                </div>

                <div className="p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onSelectSection("profile");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.78rem] font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <UserRound className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Profile &amp; Theme</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onSelectSection("account");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.78rem] font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <Shield className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Account &amp; Security</span>
                  </button>
                  <a
                    href="/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.78rem] font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Visit Live Portfolio</span>
                  </a>
                </div>

                <div className="border-t border-border p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.78rem] font-medium text-destructive transition-colors hover:bg-destructive/10"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
