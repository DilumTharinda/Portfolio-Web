import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Layers, LogOut, MoreHorizontal, X } from "lucide-react";
import { adminNavigationItems } from "./adminRoutes";

export type AdminSidebarProps = {
  activeSection: string;
  onSelectSection: (section: string) => void;
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  onCloseMobileMenu: () => void;
  unreadMessagesCount: number;
  unreadNotificationsCount: number;
  ownerName: string;
  ownerAvatarUrl?: string | null;
  onSignOut: () => void;
};

export function AdminSidebar({
  activeSection,
  onSelectSection,
  sidebarCollapsed,
  mobileMenuOpen,
  onCloseMobileMenu,
  unreadMessagesCount,
  unreadNotificationsCount,
  ownerName,
  ownerAvatarUrl,
  onSignOut,
}: AdminSidebarProps) {
  return (
    <aside
      className={`admin-sidebar admin-dashboard-sidebar fixed inset-y-0 left-0 z-50 flex w-[216px] flex-col overflow-hidden border-r border-border/80 bg-card transition-transform duration-200 lg:w-[216px] ${
        mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
      } ${sidebarCollapsed ? "lg:-translate-x-full" : "lg:translate-x-0"}`}
    >
      <div
        className={`flex h-[52px] shrink-0 items-center border-b border-border/70 px-3 ${
          sidebarCollapsed ? "lg:justify-center lg:px-2" : "justify-between"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Layers className="h-4 w-4" />
          </div>
          <div className={sidebarCollapsed ? "lg:hidden" : ""}>
            <p className="whitespace-nowrap text-base font-semibold tracking-tight">Portfolio Admin</p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 lg:hidden"
          aria-label="Close navigation"
          onClick={onCloseMobileMenu}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <nav className="admin-sidebar-nav flex-1 space-y-1 overflow-y-auto px-3 py-5" aria-label="Admin sections">
        {adminNavigationItems.map(item => {
          const Icon = item.icon;
          const isActive = activeSection === item.value;
          return (
            <div key={item.value}>
              {item.groupHeader && (
                <p
                  className={`px-3 pb-2 pt-4 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 ${
                    sidebarCollapsed ? "lg:hidden" : ""
                  }`}
                >
                  {item.groupHeader}
                </p>
              )}
              <Button
                type="button"
                variant="ghost"
                title={sidebarCollapsed ? item.label : undefined}
                aria-current={isActive ? "page" : undefined}
                onClick={() => {
                  onSelectSection(item.value);
                  onCloseMobileMenu();
                }}
                className={`h-10 w-full justify-start gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                  sidebarCollapsed ? "lg:justify-center lg:px-0" : ""
                } ${
                  isActive
                    ? "bg-sky-500/10 text-sky-400 hover:bg-sky-500/15 hover:text-sky-300"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className={`min-w-0 truncate ${sidebarCollapsed ? "lg:hidden" : ""}`}>
                  {item.label === "Dashboard Overview" ? "Dashboard" : item.label}
                </span>
                {item.value === "messages" && (
                  <span
                    className={`ml-auto rounded-full bg-secondary px-2 py-0.5 text-[10px] tabular-nums text-secondary-foreground ${
                      sidebarCollapsed ? "lg:hidden" : ""
                    }`}
                  >
                    {unreadMessagesCount}
                  </span>
                )}
                {item.value === "notifications" && unreadNotificationsCount > 0 && (
                  <span
                    className={`ml-auto rounded-full bg-secondary px-2 py-0.5 text-[10px] tabular-nums text-secondary-foreground ${
                      sidebarCollapsed ? "lg:hidden" : ""
                    }`}
                  >
                    {unreadNotificationsCount}
                  </span>
                )}
              </Button>
            </div>
          );
        })}
        <div>
          <Button
            type="button"
            variant="ghost"
            title={sidebarCollapsed ? "Sign Out" : undefined}
            onClick={() => {
              onCloseMobileMenu();
              onSignOut();
            }}
            className={`h-10 w-full justify-start gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground ${
              sidebarCollapsed ? "lg:justify-center lg:px-0" : ""
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span className={`min-w-0 truncate ${sidebarCollapsed ? "lg:hidden" : ""}`}>Sign Out</span>
          </Button>
        </div>
      </nav>

      <div className="border-t border-border/70 p-3">
        <Button
          type="button"
          variant="ghost"
          asChild
          className={`w-full justify-start gap-3 text-muted-foreground ${
            sidebarCollapsed ? "lg:justify-center lg:px-0" : ""
          }`}
        >
          <Link href="/">
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span className={sidebarCollapsed ? "lg:hidden" : ""}>Back to portfolio</span>
          </Link>
        </Button>
        <div
          className={`mt-3 flex items-center gap-3 rounded-lg bg-background/70 p-2 ${
            sidebarCollapsed ? "lg:justify-center lg:bg-transparent lg:p-0" : ""
          }`}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-semibold">
            {ownerAvatarUrl ? (
              <img src={ownerAvatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              ownerName.charAt(0).toUpperCase()
            )}
          </div>
          <div className={`min-w-0 ${sidebarCollapsed ? "lg:hidden" : ""}`}>
            <p className="truncate text-xs font-medium">{ownerName}</p>
            <p className="truncate text-[11px] text-muted-foreground">Admin · Portfolio</p>
          </div>
          <span
            className={`ml-auto rounded-md p-1 text-muted-foreground ${sidebarCollapsed ? "lg:hidden" : ""}`}
            aria-hidden="true"
          >
            <MoreHorizontal className="h-4 w-4" />
          </span>
        </div>
      </div>
    </aside>
  );
}
