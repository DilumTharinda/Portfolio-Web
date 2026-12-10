import { useState, useEffect, lazy, Suspense } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { useTheme } from "@/contexts/ThemeContext";
import { ArrowLeft, Layers, Menu, Moon, MoreHorizontal, PanelLeftClose, Search, ShieldCheck, Sun, X } from "lucide-react";
import { Link, useLocation, useRoute } from "wouter";
const AuditLogPanel = lazy(() =>
  import("@/components/admin/AuditLogPanel").then(m => ({ default: m.AuditLogPanel }))
);
import { DashboardOverview, navigationItems } from "@/features/admin/components/DashboardOverview";
import { NotificationBellPopover } from "@/features/admin/components/NotificationBellPopover";
import { MessagesTab } from "@/features/admin/tabs/MessagesTab";
import { NotificationsTab } from "@/features/admin/tabs/NotificationsTab";
import { DatabaseTab } from "@/features/admin/tabs/DatabaseTab";
import { SkillsTab } from "@/features/admin/tabs/SkillsTab";
import { ProfileTab } from "@/features/admin/tabs/ProfileTab";
import { ProjectsTab } from "@/features/admin/tabs/ProjectsTab";
import { CertificatesTab } from "@/features/admin/tabs/CertificatesTab";
import { BlogTab } from "@/features/admin/tabs/BlogTab";

const SECTION_TO_SLUG: Record<string, string> = {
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
};

const SLUG_TO_SECTION: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(SECTION_TO_SLUG).map(([section, slug]) => [slug, section]),
  ),
  // Keep legacy URLs working
  database: "database",
  skills: "skills",
};

export default function Admin() {
  const { user, isAuthenticated, loading } = useAuth({
    redirectOnUnauthenticated: true,
    redirectPath: "/login"
  });
  const { theme, toggleTheme } = useTheme();
  const [location, setLocation] = useLocation();
  const [, params] = useRoute("/admin/:section");
  const activeSection = (params?.section && SLUG_TO_SECTION[params.section]) || "overview";

  const setActiveSection = (section: string) => {
    const slug = SECTION_TO_SLUG[section] ?? "dashboard";
    const targetPath = `/admin/${slug}`;
    if (location !== targetPath) {
      setLocation(targetPath);
    }
  };

  useEffect(() => {
    const expectedPath = `/admin/${SECTION_TO_SLUG[activeSection] ?? "dashboard"}`;
    if (location === "/admin" || (params?.section && !SLUG_TO_SECTION[params.section])) {
      setLocation(expectedPath, { replace: true });
    }
  }, [location, params?.section, activeSection, setLocation]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [focusTarget, setFocusTarget] = useState<{ section: string; resourceId: string; nonce: number } | null>(null);

  const handleNotificationNavigate = (section: string, resourceId?: string | null) => {
    setActiveSection(section);
    if (resourceId) {
      setFocusTarget({ section, resourceId: String(resourceId), nonce: Date.now() });
    }
  };

  // Queries
  const { data: profile, refetch: refetchProfile } = trpc.portfolio.getProfile.useQuery();
  const { data: projects = [], refetch: refetchProjects } = trpc.portfolio.getAdminProjects.useQuery(undefined, { enabled: isAuthenticated });
  const { data: certificates = [], refetch: refetchCertificates } = trpc.portfolio.getCertificates.useQuery();
  const { data: blogPosts = [], refetch: refetchBlog } = trpc.portfolio.getAdminBlogPosts.useQuery(undefined, { enabled: isAuthenticated });
  const { data: messages = [], refetch: refetchMessages } = trpc.portfolio.getContactMessages.useQuery(undefined, { enabled: isAuthenticated });
  const { data: notificationsSummary } = trpc.portfolio.getNotifications.useQuery(
    { filter: "unread", type: "all", limit: 1 },
    { enabled: isAuthenticated, refetchInterval: 30_000 }
  );
  const unreadMessagesCount = messages.filter(m => !m.read && !m.archived).length;
  const unreadNotificationsCount = notificationsSummary?.unreadCount ?? 0;
  const { data: skills = [], refetch: refetchSkills } = trpc.portfolio.getSkills.useQuery();

  const searchTerm = searchQuery.trim().toLowerCase();
  const searchMatches = searchTerm
    ? [
        ...navigationItems
          .filter(item => item.label.toLowerCase().includes(searchTerm))
          .map(item => ({ id: `section-${item.value}`, label: item.label, detail: "Section", section: item.value })),
        ...[
          ...projects.map((item: any) => ({ id: `project-${item.id}`, label: item.title, detail: "Project", section: "projects" })),
          ...blogPosts.map((item: any) => ({ id: `blog-${item.id}`, label: item.title, detail: "Blog post", section: "blog" })),
          ...certificates.map((item: any) => ({ id: `certificate-${item.id}`, label: item.title, detail: "Certificate", section: "certificates" })),
          ...messages.map((item: any) => ({ id: `message-${item.id}`, label: item.subject || item.name, detail: "Message", section: "messages" })),
          ...skills.map((item: any) => ({ id: `skill-${item.id}`, label: item.name, detail: "Skill", section: "skills" })),
        ].filter(item => item.label?.toLowerCase().includes(searchTerm)),
      ].slice(0, 7)
    : [];
  const activeSectionLabel = navigationItems.find(item => item.value === activeSection)?.label ?? "Dashboard Overview";

  useEffect(() => {
    const handleSearchShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("admin-search")?.focus();
      }
    };

    window.addEventListener("keydown", handleSearchShortcut);
    return () => window.removeEventListener("keydown", handleSearchShortcut);
  }, []);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center font-mono text-sm text-muted-foreground">Verifying access...</div>;
  }

  if (!isAuthenticated || user?.role !== 'admin') {
    return null;
  }

  return (
    <div className="admin-panel min-h-screen overflow-x-hidden bg-background text-foreground">
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      <aside className={`admin-sidebar admin-dashboard-sidebar fixed inset-y-0 left-0 z-50 flex w-[216px] flex-col overflow-hidden border-r border-border/80 bg-card transition-transform duration-200 lg:w-[216px] ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"} ${sidebarCollapsed ? "lg:-translate-x-full" : "lg:translate-x-0"}`}>
        <div className={`flex h-[52px] shrink-0 items-center border-b border-border/70 px-3 ${sidebarCollapsed ? "lg:justify-center lg:px-2" : "justify-between"}`}>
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
            onClick={() => setMobileMenuOpen(false)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="admin-sidebar-nav flex-1 space-y-1 overflow-y-auto px-3 py-5" aria-label="Admin sections">
          {navigationItems.map(item => {
            const Icon = item.icon;
            const isActive = activeSection === item.value;
            return (
              <div key={item.value}>
                {(item.value === "overview" || item.value === "profile" || item.value === "notifications") && (
                  <p className={`px-3 pb-2 pt-4 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 ${sidebarCollapsed ? "lg:hidden" : ""}`}>
                    {item.value === "overview"
                      ? "Overview"
                      : item.value === "profile"
                        ? "Content management"
                        : "Notifications"}
                  </p>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => {
                    setActiveSection(item.value);
                    setMobileMenuOpen(false);
                  }}
                  className={`h-10 w-full justify-start gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${sidebarCollapsed ? "lg:justify-center lg:px-0" : ""} ${isActive ? "bg-sky-500/10 text-sky-400 hover:bg-sky-500/15 hover:text-sky-300" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className={`min-w-0 truncate ${sidebarCollapsed ? "lg:hidden" : ""}`}>{item.label === "Dashboard Overview" ? "Dashboard" : item.label}</span>
                  {item.value === "messages" && (
                    <span className={`ml-auto rounded-full bg-secondary px-2 py-0.5 text-[10px] tabular-nums text-secondary-foreground ${sidebarCollapsed ? "lg:hidden" : ""}`}>
                      {unreadMessagesCount}
                    </span>
                  )}
                  {item.value === "notifications" && unreadNotificationsCount > 0 && (
                    <span className={`ml-auto rounded-full bg-secondary px-2 py-0.5 text-[10px] tabular-nums text-secondary-foreground ${sidebarCollapsed ? "lg:hidden" : ""}`}>
                      {unreadNotificationsCount}
                    </span>
                  )}
                </Button>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-border/70 p-3">
          <Button type="button" variant="ghost" asChild className={`w-full justify-start gap-3 text-muted-foreground ${sidebarCollapsed ? "lg:justify-center lg:px-0" : ""}`}>
            <Link href="/">
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className={sidebarCollapsed ? "lg:hidden" : ""}>Back to portfolio</span>
            </Link>
          </Button>
          <div className={`mt-3 flex items-center gap-3 rounded-lg bg-background/70 p-2 ${sidebarCollapsed ? "lg:justify-center lg:bg-transparent lg:p-0" : ""}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-semibold">
              {profile?.avatarUrl ? (
                <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                (profile?.name || user?.name || "O").charAt(0).toUpperCase()
              )}
            </div>
            <div className={`min-w-0 ${sidebarCollapsed ? "lg:hidden" : ""}`}>
              <p className="truncate text-xs font-medium">{profile?.name || user?.name || "Portfolio owner"}</p>
              <p className="truncate text-[11px] text-muted-foreground">Admin · Portfolio</p>
            </div>
            <span className={`ml-auto rounded-md p-1 text-muted-foreground ${sidebarCollapsed ? "lg:hidden" : ""}`} aria-hidden="true">
              <MoreHorizontal className="h-4 w-4" />
            </span>
          </div>
        </div>
      </aside>

      <div className={`min-h-screen transition-[padding] duration-200 ${sidebarCollapsed ? "lg:pl-0" : "lg:pl-[216px]"}`}>
        <header className={`admin-topbar admin-dashboard-topbar admin-mobile-topbar fixed inset-x-0 top-0 z-30 border-b border-border/80 bg-background/95 shadow-sm backdrop-blur-xl transition-[left] duration-200 ${sidebarCollapsed ? "lg:left-0" : "lg:left-[216px]"}`}>
          <div className="flex min-h-[52px] flex-wrap items-center gap-3 px-4 py-1 md:gap-4 md:px-4">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-xl border-border bg-card text-foreground shadow-sm transition-colors hover:border-sky-500/50 hover:bg-sky-500/10 focus-visible:ring-2 focus-visible:ring-sky-500/50"
              aria-label="Toggle navigation menu"
              aria-expanded={window.matchMedia("(min-width: 1024px)").matches ? !sidebarCollapsed : mobileMenuOpen}
              title="Toggle navigation menu"
              onClick={() => {
                if (window.matchMedia("(min-width: 1024px)").matches) {
                  setSidebarCollapsed(value => !value);
                } else {
                  setMobileMenuOpen(value => !value);
                }
              }}
            >
              {window.matchMedia("(min-width: 1024px)").matches
                ? sidebarCollapsed
                  ? <Menu className="h-6 w-6" />
                  : <PanelLeftClose className="h-6 w-6" />
                : mobileMenuOpen
                  ? <X className="h-6 w-6" />
                  : <Menu className="h-6 w-6" />}
            </Button>
            <div className="hidden min-w-0 flex-1 pl-1">
              <p className="truncate text-sm font-semibold tracking-tight text-foreground">Admin panel</p>
              <p className="hidden text-xs text-muted-foreground sm:block">Manage your portfolio content</p>
            </div>
            <div className="admin-topbar-search relative min-w-0 flex-1 sm:flex-none sm:w-56 lg:w-[19rem] xl:w-[25rem]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="admin-search"
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="Search in admin panel..."
                aria-label="Search portfolio content"
                className="h-9 rounded-xl border-border bg-card pl-11 pr-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-sky-500/60 focus-visible:ring-2 focus-visible:ring-sky-500/20"
              />
              {searchTerm && (
                <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl">
                  {searchMatches.length ? searchMatches.map(match => (
                    <button
                      key={match.id}
                      type="button"
                      className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                      onClick={() => {
                        setActiveSection(match.section);
                        setSearchQuery("");
                      }}
                    >
                      <span className="min-w-0 truncate text-sm">{match.label}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{match.detail}</span>
                    </button>
                  )) : (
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
            <NotificationBellPopover onNavigate={handleNotificationNavigate} />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => toggleTheme?.()}
              className="h-9 w-9 shrink-0 rounded-xl border-border bg-card text-foreground shadow-sm transition-colors hover:border-amber-500/40 hover:bg-amber-500/10 focus-visible:ring-2 focus-visible:ring-amber-500/40"
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <Sun className="h-6 w-6 text-amber-400" /> : <Moon className="h-6 w-6 text-slate-700 dark:text-slate-200" />}
            </Button>
            <div className="admin-topbar-avatar flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-background bg-secondary text-sm font-semibold text-secondary-foreground shadow-sm ring-1 ring-border">
              {profile?.avatarUrl ? (
                <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                (profile?.name || user?.name || "O").charAt(0).toUpperCase()
              )}
            </div>
          </div>
        </header>

        <main
          className={`mx-auto w-full px-4 pb-6 text-lg md:px-7 md:pb-8 [&_input]:text-lg [&_label]:text-base [&_select]:text-lg [&_td]:text-base [&_textarea]:text-lg [&_th]:text-base ${activeSection === "profile" ? "admin-profile-main min-h-dvh max-w-none pb-3 pt-[5.5rem] md:pl-[17px] md:pr-0 md:pb-3 md:pt-[3.75rem]" : activeSection === "overview" ? "admin-dashboard-main max-w-none px-3 pb-3 pt-[60px] md:px-4" : activeSection === "audit" ? "max-w-none pt-[84px]" : activeSection === "projects" ? "admin-projects-main min-h-[calc(100dvh-3.25rem)] max-w-none pt-[4rem] pb-4 md:px-5" : "max-w-[1600px] pt-[5.25rem]"}`}
          onClick={() => {
            if (mobileMenuOpen) setMobileMenuOpen(false);
            if (activeSection === "audit" || !window.matchMedia("(min-width: 1024px)").matches) return;
            setSidebarCollapsed(true);
          }}
        >
          {activeSection !== "overview" && activeSection !== "profile" && activeSection !== "audit" && activeSection !== "projects" && activeSection !== "database" && activeSection !== "blog" && activeSection !== "certificates" && activeSection !== "skills" && activeSection !== "messages" && activeSection !== "notifications" && (
            <div className="mb-6">
              <h1 className="text-2xl font-semibold tracking-tight">{activeSectionLabel}</h1>
              <p className="mt-1 text-sm text-muted-foreground">Manage and update your portfolio {activeSection === "database" ? "data" : activeSection}.</p>
            </div>
          )}
          <Tabs value={activeSection} onValueChange={setActiveSection} className={activeSection === "profile" || activeSection === "overview" || activeSection === "projects" ? "flex min-h-0 flex-1 flex-col" : "w-full"}>
            <TabsContent value="overview" className="mt-0 flex min-h-0 flex-1 flex-col">
              <DashboardOverview
                projects={projects}
                blogPosts={blogPosts}
                certificates={certificates}
                messages={messages}
                skills={skills}
                onNavigate={setActiveSection}
              />
            </TabsContent>

          {/* --- SKILLS TAB --- */}
          <TabsContent value="skills" className="space-y-6">
            <SkillsTab />
          </TabsContent>

          {/* --- PROFILE & THEME SETTINGS TAB --- */}
          <TabsContent value="profile" className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
            <ProfileTab profile={profile} refetchProfile={refetchProfile} />
          </TabsContent>

          {/* --- PROJECTS TAB --- */}
          <TabsContent value="projects" className="projects-admin mt-0 flex min-h-0 flex-1 flex-col">
            <ProjectsTab projects={projects} refetchProjects={refetchProjects} isActive={activeSection === "projects"} />
          </TabsContent>

          {/* --- CERTIFICATES TAB --- */}
          <TabsContent value="certificates" className="space-y-6">
            <CertificatesTab certificates={certificates} refetchCertificates={refetchCertificates} />
          </TabsContent>

          {/* --- BLOG POSTS TAB --- */}
          <TabsContent value="blog" className="space-y-6">
            <BlogTab
              blogPosts={blogPosts}
              refetchBlog={refetchBlog}
              focusTarget={focusTarget?.section === "blog" ? focusTarget : null}
            />
          </TabsContent>

          {/* --- MESSAGES TAB --- */}
          <TabsContent value="messages" className="space-y-6">
            <MessagesTab
              messages={messages}
              refetchMessages={refetchMessages}
              focusTarget={focusTarget?.section === "messages" ? focusTarget : null}
            />
          </TabsContent>

          {/* --- NOTIFICATIONS TAB --- */}
          <TabsContent value="notifications" className="space-y-6">
            <NotificationsTab onNavigate={handleNotificationNavigate} />
          </TabsContent>

          <TabsContent value="audit" className="space-y-6">
            {activeSection === "audit" && (
              <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading audit logs...</div>}>
                <AuditLogPanel focusTarget={focusTarget?.section === "audit" ? focusTarget : null} />
              </Suspense>
            )}
          </TabsContent>

          {/* --- DATABASE BACKUP TAB --- */}
          <TabsContent value="database" className="space-y-6">
            <DatabaseTab
              onRestored={() => {
                void refetchProfile();
                void refetchProjects();
                void refetchCertificates();
                void refetchBlog();
                void refetchSkills();
              }}
            />
          </TabsContent>
          </Tabs>
        </main>
      </div>
    </div>
  );
}
