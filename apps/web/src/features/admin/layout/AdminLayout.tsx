import type { ReactNode } from "react";
import { AdminSidebar } from "./AdminSidebar";
import { AdminTopbar } from "./AdminTopbar";
import type { AdminSearchMatch } from "./adminRoutes";

export type AdminLayoutProps = {
  activeSection: string;
  onSelectSection: (section: string) => void;
  sidebarCollapsed: boolean;
  onSetSidebarCollapsed: (updater: boolean | ((prev: boolean) => boolean)) => void;
  mobileMenuOpen: boolean;
  onSetMobileMenuOpen: (updater: boolean | ((prev: boolean) => boolean)) => void;
  unreadMessagesCount: number;
  unreadNotificationsCount: number;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  searchMatches: AdminSearchMatch[];
  onNotificationNavigate: (section: string, resourceId?: string | null) => void;
  theme: string;
  onToggleTheme?: () => void;
  ownerName: string;
  ownerEmail?: string | null;
  ownerAvatarUrl?: string | null;
  onSignOut: () => void;
  children: ReactNode;
};

export function AdminLayout({
  activeSection,
  onSelectSection,
  sidebarCollapsed,
  onSetSidebarCollapsed,
  mobileMenuOpen,
  onSetMobileMenuOpen,
  unreadMessagesCount,
  unreadNotificationsCount,
  searchQuery,
  onSearchQueryChange,
  searchMatches,
  onNotificationNavigate,
  theme,
  onToggleTheme,
  ownerName,
  ownerEmail,
  ownerAvatarUrl,
  onSignOut,
  children,
}: AdminLayoutProps) {
  const mainPaddingClass =
    activeSection === "profile"
      ? "admin-profile-main min-h-dvh max-w-none pb-3 pt-[5.5rem] md:pl-[17px] md:pr-0 md:pb-3 md:pt-[3.75rem]"
      : activeSection === "overview"
        ? "admin-dashboard-main max-w-none px-3 pb-3 pt-[60px] md:px-4"
        : activeSection === "audit"
          ? "max-w-none pt-[84px]"
          : activeSection === "projects"
            ? "admin-projects-main min-h-[calc(100dvh-3.25rem)] max-w-none pt-[4rem] pb-4 md:px-5"
            : "max-w-[1600px] pt-[5.25rem]";

  return (
    <div className="admin-panel min-h-screen overflow-x-hidden bg-background text-foreground">
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => onSetMobileMenuOpen(false)}
        />
      )}

      <AdminSidebar
        activeSection={activeSection}
        onSelectSection={onSelectSection}
        sidebarCollapsed={sidebarCollapsed}
        mobileMenuOpen={mobileMenuOpen}
        onCloseMobileMenu={() => onSetMobileMenuOpen(false)}
        unreadMessagesCount={unreadMessagesCount}
        unreadNotificationsCount={unreadNotificationsCount}
        ownerName={ownerName}
        ownerAvatarUrl={ownerAvatarUrl}
        onSignOut={onSignOut}
      />

      <div className={`min-h-screen transition-[padding] duration-200 ${sidebarCollapsed ? "lg:pl-0" : "lg:pl-[216px]"}`}>
        <AdminTopbar
          sidebarCollapsed={sidebarCollapsed}
          mobileMenuOpen={mobileMenuOpen}
          onToggleSidebar={() => onSetSidebarCollapsed(v => !v)}
          onToggleMobileMenu={() => onSetMobileMenuOpen(v => !v)}
          searchQuery={searchQuery}
          onSearchQueryChange={onSearchQueryChange}
          searchMatches={searchMatches}
          onSelectSearchMatch={section => {
            onSelectSection(section);
            onSearchQueryChange("");
          }}
          onNotificationNavigate={onNotificationNavigate}
          onSelectSection={onSelectSection}
          onSignOut={onSignOut}
          theme={theme}
          onToggleTheme={onToggleTheme}
          ownerName={ownerName}
          ownerEmail={ownerEmail}
          ownerAvatarUrl={ownerAvatarUrl}
        />

        <main
          className={`mx-auto w-full px-4 pb-6 text-lg md:px-7 md:pb-8 [&_input]:text-lg [&_label]:text-base [&_select]:text-lg [&_td]:text-base [&_textarea]:text-lg [&_th]:text-base ${mainPaddingClass}`}
          onClick={() => {
            if (mobileMenuOpen) onSetMobileMenuOpen(false);
            if (activeSection === "audit" || !window.matchMedia("(min-width: 1024px)").matches) return;
            onSetSidebarCollapsed(true);
          }}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
