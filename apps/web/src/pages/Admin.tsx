import { useState, useEffect, Suspense } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { lazyWithRetry } from "@/lib/chunkRecovery";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useTheme } from "@/contexts/ThemeContext";
import { ShieldCheck } from "lucide-react";
import { useLocation, useRoute } from "wouter";
import { DashboardOverview } from "@/features/admin/components/DashboardOverview";
import { AdminLoadingState } from "@/features/admin/components/AdminLoadingState";
import { AdminResilienceBanner } from "@/features/admin/components/AdminResilienceBanner";
import { AdminLayout } from "@/features/admin/layout/AdminLayout";
import {
  adminNavigationItems,
  SECTION_TO_SLUG,
  SLUG_TO_SECTION,
  type AdminSearchMatch,
} from "@/features/admin/layout/adminRoutes";

// Lazy-load admin tabs so each section loads on demand and keeps the main Admin bundle lean
const AccountSecurityTab = lazyWithRetry(() =>
  import("@/features/admin/tabs/AccountSecurityTab").then(m => ({ default: m.AccountSecurityTab }))
);
const AuditLogTab = lazyWithRetry(() =>
  import("@/features/admin/tabs/AuditLogTab").then(m => ({ default: m.AuditLogTab }))
);
const BlogTab = lazyWithRetry(() =>
  import("@/features/admin/tabs/BlogTab").then(m => ({ default: m.BlogTab }))
);
const CertificatesTab = lazyWithRetry(() =>
  import("@/features/admin/tabs/CertificatesTab").then(m => ({ default: m.CertificatesTab }))
);
const DatabaseTab = lazyWithRetry(() =>
  import("@/features/admin/tabs/DatabaseTab").then(m => ({ default: m.DatabaseTab }))
);
const MessagesTab = lazyWithRetry(() =>
  import("@/features/admin/tabs/MessagesTab").then(m => ({ default: m.MessagesTab }))
);
const MilestonesTab = lazyWithRetry(() =>
  import("@/features/admin/tabs/MilestonesTab").then(m => ({ default: m.MilestonesTab }))
);
const NotificationsTab = lazyWithRetry(() =>
  import("@/features/admin/tabs/NotificationsTab").then(m => ({ default: m.NotificationsTab }))
);
const ProfileTab = lazyWithRetry(() =>
  import("@/features/admin/tabs/ProfileTab").then(m => ({ default: m.ProfileTab }))
);
const ProjectsTab = lazyWithRetry(() =>
  import("@/features/admin/tabs/ProjectsTab").then(m => ({ default: m.ProjectsTab }))
);

function TabLoadingFallback({ label }: { label: string }) {
  return <AdminLoadingState variant="section" label={label} />;
}

export default function Admin() {
  const { user, isAuthenticated, loading } = useAuth({
    redirectOnUnauthenticated: true,
    redirectPath: "/login",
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
  const queryClient = useQueryClient();
  const utils = trpc.useUtils();
  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => {
      queryClient.clear();
      utils.auth.me.setData(undefined, null);
      setLocation("/login");
    },
  });

  const handleNotificationNavigate = (section: string, resourceId?: string | null) => {
    setActiveSection(section);
    if (resourceId) {
      setFocusTarget({ section, resourceId: String(resourceId), nonce: Date.now() });
    }
  };

  // Top-level queries shared across Dashboard, Global Search, and Sidebar badges
  const { data: profile, refetch: refetchProfile } = trpc.portfolio.getProfile.useQuery();
  const { data: projects = [], refetch: refetchProjects } = trpc.portfolio.getAdminProjects.useQuery(undefined, { enabled: isAuthenticated });
  const { data: certificates = [], refetch: refetchCertificates } = trpc.portfolio.getCertificates.useQuery();
  const { data: blogPosts = [], refetch: refetchBlog } = trpc.portfolio.getAdminBlogPosts.useQuery(undefined, { enabled: isAuthenticated });
  const { data: messages = [], refetch: refetchMessages } = trpc.portfolio.getContactMessages.useQuery(undefined, { enabled: isAuthenticated });
  const { data: notificationsSummary } = trpc.portfolio.getNotifications.useQuery(
    { filter: "unread", type: "all", limit: 1 },
    { enabled: isAuthenticated, refetchInterval: 30_000, refetchIntervalInBackground: false }
  );
  const { data: experiences = [], refetch: refetchExperiences } = trpc.portfolio.getAdminExperiences.useQuery(undefined, { enabled: isAuthenticated });
  const { data: blogComments = [], refetch: refetchBlogComments } = trpc.portfolio.getAdminBlogComments.useQuery(undefined, { enabled: isAuthenticated });

  const unreadMessagesCount = messages.filter(m => !m.read && !m.archived).length;
  const unreadNotificationsCount = notificationsSummary?.unreadCount ?? 0;

  const searchTerm = searchQuery.trim().toLowerCase();
  const searchMatches: AdminSearchMatch[] = searchTerm
    ? [
        ...adminNavigationItems
          .filter(item => item.label.toLowerCase().includes(searchTerm))
          .map(item => ({ id: `section-${item.value}`, label: item.label, detail: "Section", section: item.value })),
        ...[
          ...projects.map(item => ({ id: `project-${item.id}`, label: item.title, detail: "Project", section: "projects" })),
          ...blogPosts.map(item => ({ id: `blog-${item.id}`, label: item.title, detail: "Blog post", section: "blog" })),
          ...certificates.map(item => ({ id: `certificate-${item.id}`, label: item.title, detail: "Certificate", section: "certificates" })),
          ...messages.map(item => ({ id: `message-${item.id}`, label: item.subject || item.name, detail: "Message", section: "messages" })),
          ...experiences.map(item => ({ id: `milestone-${item.id}`, label: `${item.role} · ${item.organization}`, detail: "Milestone", section: "skills" })),
        ].filter(item => item.label?.toLowerCase().includes(searchTerm)),
      ].slice(0, 7)
    : [];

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
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-zinc-50 px-4 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
        <div className="flex w-full max-w-xs flex-col items-center rounded-2xl border border-zinc-200/80 bg-white/90 px-8 py-9 text-center shadow-xl shadow-black/5 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-900/90 dark:shadow-black/40">
          {/* Animated pulsing security emblem */}
          <div className="relative mb-5 flex h-16 w-16 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-zinc-900/15 dark:bg-white/15" style={{ animationDuration: "1.8s" }} />
            <span className="absolute inset-1.5 animate-pulse rounded-full border border-zinc-300 dark:border-zinc-700" />
            <div className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-950 text-white shadow-md dark:bg-white dark:text-zinc-950">
              <ShieldCheck className="h-6 w-6" />
            </div>
          </div>

          <h2 className="text-base font-bold tracking-tight">Verifying Access</h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Checking your owner session...
          </p>

          {/* Animated monochrome progress bar */}
          <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div className="h-full w-1/2 animate-[pulse_1.2s_ease-in-out_infinite] rounded-full bg-zinc-950 transition-all dark:bg-white" style={{ animation: "adminVerifySlide 1.3s ease-in-out infinite" }} />
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || user?.role !== "admin") {
    return null;
  }

  const ownerName = profile?.name || user?.name || "Portfolio owner";

  return (
    <AdminLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      sidebarCollapsed={sidebarCollapsed}
      onSetSidebarCollapsed={setSidebarCollapsed}
      mobileMenuOpen={mobileMenuOpen}
      onSetMobileMenuOpen={setMobileMenuOpen}
      unreadMessagesCount={unreadMessagesCount}
      unreadNotificationsCount={unreadNotificationsCount}
      searchQuery={searchQuery}
      onSearchQueryChange={setSearchQuery}
      searchMatches={searchMatches}
      onNotificationNavigate={handleNotificationNavigate}
      theme={theme}
      onToggleTheme={toggleTheme}
      ownerName={ownerName}
      ownerEmail={user?.email}
      ownerAvatarUrl={profile?.avatarUrl}
      onSignOut={() => logoutMutation.mutate()}
    >
      <AdminResilienceBanner isAuthenticated={isAuthenticated} />
      <Tabs
        value={activeSection}
        onValueChange={setActiveSection}
        className={
          activeSection === "profile" || activeSection === "overview" || activeSection === "projects"
            ? "flex min-h-0 flex-1 flex-col"
            : "w-full"
        }
      >
        <TabsContent value="overview" className="mt-0 flex min-h-0 flex-1 flex-col">
          <DashboardOverview
            profile={profile}
            projects={projects}
            blogPosts={blogPosts}
            blogComments={blogComments}
            certificates={certificates}
            messages={messages}
            experiences={experiences}
            onNavigate={handleNotificationNavigate}
          />
        </TabsContent>

        <TabsContent value="skills" className="space-y-6">
          {activeSection === "skills" && (
            <Suspense fallback={<TabLoadingFallback label="milestones" />}>
              <MilestonesTab />
            </Suspense>
          )}
        </TabsContent>

        <TabsContent value="profile" className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
          {activeSection === "profile" && (
            <Suspense fallback={<TabLoadingFallback label="profile settings" />}>
              <ProfileTab profile={profile} refetchProfile={refetchProfile} />
            </Suspense>
          )}
        </TabsContent>

        <TabsContent value="projects" className="projects-admin mt-0 flex min-h-0 flex-1 flex-col">
          {activeSection === "projects" && (
            <Suspense fallback={<TabLoadingFallback label="projects" />}>
              <ProjectsTab projects={projects} refetchProjects={refetchProjects} isActive={activeSection === "projects"} />
            </Suspense>
          )}
        </TabsContent>

        <TabsContent value="certificates" className="space-y-6">
          {activeSection === "certificates" && (
            <Suspense fallback={<TabLoadingFallback label="certificates" />}>
              <CertificatesTab certificates={certificates} refetchCertificates={refetchCertificates} />
            </Suspense>
          )}
        </TabsContent>

        <TabsContent value="blog" className="space-y-6">
          {activeSection === "blog" && (
            <Suspense fallback={<TabLoadingFallback label="blog posts" />}>
              <BlogTab
                blogPosts={blogPosts}
                refetchBlog={refetchBlog}
                focusTarget={focusTarget?.section === "blog" ? focusTarget : null}
              />
            </Suspense>
          )}
        </TabsContent>

        <TabsContent value="messages" className="space-y-6">
          {activeSection === "messages" && (
            <Suspense fallback={<TabLoadingFallback label="messages" />}>
              <MessagesTab
                messages={messages}
                refetchMessages={refetchMessages}
                focusTarget={focusTarget?.section === "messages" ? focusTarget : null}
              />
            </Suspense>
          )}
        </TabsContent>

        <TabsContent value="notifications" className="space-y-6">
          {activeSection === "notifications" && (
            <Suspense fallback={<TabLoadingFallback label="notifications" />}>
              <NotificationsTab onNavigate={handleNotificationNavigate} />
            </Suspense>
          )}
        </TabsContent>

        <TabsContent value="account" className="space-y-6">
          {activeSection === "account" && (
            <Suspense fallback={<TabLoadingFallback label="account security" />}>
              <AccountSecurityTab />
            </Suspense>
          )}
        </TabsContent>

        <TabsContent value="audit" className="space-y-6">
          {activeSection === "audit" && (
            <Suspense fallback={<TabLoadingFallback label="audit logs" />}>
              <AuditLogTab focusTarget={focusTarget?.section === "audit" ? focusTarget : null} />
            </Suspense>
          )}
        </TabsContent>

        <TabsContent value="database" className="space-y-6">
          {activeSection === "database" && (
            <Suspense fallback={<TabLoadingFallback label="backup & restore" />}>
              <DatabaseTab
                onRestored={() => {
                  void refetchProfile();
                  void refetchProjects();
                  void refetchCertificates();
                  void refetchBlog();
                  void refetchBlogComments();
                  void refetchExperiences();
                  void refetchMessages();
                }}
              />
            </Suspense>
          )}
        </TabsContent>
      </Tabs>
    </AdminLayout>
  );
}
