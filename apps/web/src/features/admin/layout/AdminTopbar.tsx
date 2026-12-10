import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Menu, Moon, PanelLeftClose, Search, ShieldCheck, Sun, X } from "lucide-react";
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

  return (
    <header
      className={`admin-topbar admin-dashboard-topbar admin-mobile-topbar fixed inset-x-0 top-0 z-30 border-b border-border/80 bg-background/95 shadow-sm backdrop-blur-xl transition-[left] duration-200 ${
        sidebarCollapsed ? "lg:left-0" : "lg:left-[216px]"
      }`}
    >
      <div className="flex min-h-[52px] flex-wrap items-center gap-3 px-4 py-1 md:gap-4 md:px-4">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-9 w-9 shrink-0 rounded-xl border-border bg-card text-foreground shadow-sm transition-colors hover:border-sky-500/50 hover:bg-sky-500/10 focus-visible:ring-2 focus-visible:ring-sky-500/50"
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
              <Menu className="h-6 w-6" />
            ) : (
              <PanelLeftClose className="h-6 w-6" />
            )
          ) : mobileMenuOpen ? (
            <X className="h-6 w-6" />
          ) : (
            <Menu className="h-6 w-6" />
          )}
        </Button>

        <div className="hidden min-w-0 flex-1 pl-1">
          <p className="truncate text-sm font-semibold tracking-tight text-foreground">Admin panel</p>
          <p className="hidden text-xs text-muted-foreground sm:block">Manage your portfolio content</p>
        </div>

        <div className="admin-topbar-search relative min-w-0 flex-1 sm:w-56 sm:flex-none lg:w-[19rem] xl:w-[25rem]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="admin-search"
            value={searchQuery}
            onChange={event => onSearchQueryChange(event.target.value)}
            placeholder="Search in admin panel..."
            aria-label="Search portfolio content"
            className="h-9 rounded-xl border-border bg-card pl-11 pr-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-sky-500/60 focus-visible:ring-2 focus-visible:ring-sky-500/20"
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

        <div className="min-w-4 flex-1" aria-hidden="true" />

        <div className="hidden h-9 items-center gap-2 rounded-xl border border-emerald-600/20 bg-emerald-500/10 px-3.5 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300 sm:flex">
          <ShieldCheck className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
          <span className="text-xs font-semibold">Authenticated Owner Mode</span>
        </div>

        <span aria-hidden="true" className="hidden h-6 w-px bg-border sm:block" />

        <NotificationBellPopover onNavigate={onNotificationNavigate} />

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => onToggleTheme?.()}
          className="h-9 w-9 shrink-0 rounded-xl border-border bg-card text-foreground shadow-sm transition-colors hover:border-amber-500/40 hover:bg-amber-500/10 focus-visible:ring-2 focus-visible:ring-amber-500/40"
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        >
          {theme === "dark" ? (
            <Sun className="h-6 w-6 text-amber-400" />
          ) : (
            <Moon className="h-6 w-6 text-slate-700 dark:text-slate-200" />
          )}
        </Button>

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
