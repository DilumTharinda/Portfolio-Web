import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowUpRight, Menu, Moon, PanelLeftClose, Search, Shield, Sun, X } from "lucide-react";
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
  theme: string;
  onToggleTheme?: () => void;
  ownerName: string;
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
  theme,
  onToggleTheme,
  ownerName,
  ownerAvatarUrl,
}: AdminTopbarProps) {
  const isDesktop = typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
  const searchTerm = searchQuery.trim();
  const isDark = theme === "dark";

  return (
    <header
      className={`admin-topbar admin-dashboard-topbar admin-mobile-topbar fixed inset-x-0 top-0 z-30 border-b border-border/80 bg-background/95 shadow-sm backdrop-blur-xl transition-[left] duration-200 ${
        sidebarCollapsed ? "lg:left-0" : "lg:left-[216px]"
      }`}
    >
      <div className="flex min-h-[54px] flex-nowrap items-center gap-2.5 px-3 py-1.5 sm:gap-3 sm:px-4">
        {/* LEFT: Sidebar Toggle + Visit Site Pill */}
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

        {/* CENTER: Search Bar with ⌘K shortcut badge */}
        <div className="hidden flex-1 sm:block" aria-hidden="true" />

        <div className="admin-topbar-search relative min-w-0 flex-1 sm:w-64 sm:flex-none md:w-80 lg:w-[22rem] xl:w-[26rem]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="admin-search"
            value={searchQuery}
            onChange={event => onSearchQueryChange(event.target.value)}
            placeholder="Search commands, posts..."
            aria-label="Search portfolio content"
            className="h-9 rounded-xl border-border bg-card pl-9 pr-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground sm:pr-12"
          />
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center rounded-md border border-border bg-muted/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground sm:inline-flex">
            ⌘K
          </kbd>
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

        <div className="hidden flex-1 sm:block" aria-hidden="true" />

        {/* RIGHT: Owner Pill + Pill Theme Toggle + Notification Bell (with count) + Current Profile Icon */}
        <div className="hidden h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground shadow-sm md:inline-flex">
          <Shield className="h-3.5 w-3.5 text-foreground" />
          <span className="text-foreground">Owner</span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          onClick={() => onToggleTheme?.()}
          className="admin-topbar-theme-pill relative inline-flex h-8 w-[54px] shrink-0 items-center rounded-full border border-border bg-card p-1 shadow-sm transition-colors hover:bg-accent"
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background shadow-xs transition-transform duration-200 ${
              isDark ? "translate-x-0" : "translate-x-[22px]"
            }`}
          />
          <span
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground transition-all ${
              isDark ? "right-2" : "left-2"
            }`}
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </span>
        </button>

        <NotificationBellPopover onNavigate={onNotificationNavigate} />

        {/* Current Profile Icon UI (unchanged) */}
        <div className="admin-topbar-avatar flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-background bg-secondary text-sm font-semibold text-secondary-foreground shadow-sm ring-1 ring-border">
          {ownerAvatarUrl ? (
            <img src={ownerAvatarUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            ownerName.charAt(0).toUpperCase()
          )}
        </div>
      </div>
    </header>
  );
}
