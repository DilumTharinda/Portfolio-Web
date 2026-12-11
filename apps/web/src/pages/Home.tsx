import { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from "react";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { trpc } from "@/lib/trpc";
import { Navbar } from "@/components/Navbar";
import { DevOpsTerminalLoader } from "@/components/loaders/DevOpsTerminalLoader";
import { ScrollProgressBar } from "@/components/motion/ScrollReveal";
import { readBootProfileCache, writeBootProfileCache } from "@/lib/bootProfileCache";
import type { ProjectItem } from "@/components/ProjectDetailModal";
import type { BlogPostItem } from "@/components/BlogPostModal";
import type { Profile } from "@/types/profile";
import { AboutSection } from "@/features/portfolio/AboutSection";
import { ExperienceSection } from "@/features/portfolio/ExperienceSection";
import { ProjectsSection } from "@/features/portfolio/ProjectsSection";
import { CertificatesSection } from "@/features/portfolio/CertificatesSection";
import { BlogSection } from "@/features/portfolio/BlogSection";
import { ContactSection } from "@/features/portfolio/ContactSection";
import { PortfolioFooter } from "@/features/portfolio/PortfolioFooter";

const DevOpsHero = lazy(() =>
  import("@/components/heroes/DevOpsHero").then(m => ({ default: m.DevOpsHero }))
);
const IoTHero = lazy(() =>
  import("@/components/heroes/IoTHero").then(m => ({ default: m.IoTHero }))
);
const FullStackHero = lazy(() =>
  import("@/components/heroes/FullStackHero").then(m => ({ default: m.FullStackHero }))
);
const IoTFirmwareLoader = lazy(() =>
  import("@/components/loaders/IoTFirmwareLoader").then(m => ({ default: m.IoTFirmwareLoader }))
);
const FullStackBuildLoader = lazy(() =>
  import("@/components/loaders/FullStackBuildLoader").then(m => ({
    default: m.FullStackBuildLoader,
  }))
);
const IoTMicrocontroller3D = lazy(() =>
  import("@/components/backgrounds/IoTMicrocontroller3D").then(m => ({
    default: m.IoTMicrocontroller3D,
  }))
);
const FullStackParallaxBackground = lazy(() =>
  import("@/components/backgrounds/FullStackParallaxBackground").then(m => ({
    default: m.FullStackParallaxBackground,
  }))
);
const ProjectDetailModal = lazy(() =>
  import("@/components/ProjectDetailModal").then(m => ({ default: m.ProjectDetailModal }))
);
const BlogPostModal = lazy(() =>
  import("@/components/BlogPostModal").then(m => ({ default: m.BlogPostModal }))
);

function HeroSkeleton() {
  return (
    <section className="mx-auto max-w-7xl px-6 pb-20 pt-32 md:pb-32 md:pt-44" aria-label="Loading portfolio hero">
      <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <div className="flex items-center gap-4">
            <div className="admin-shimmer h-32 w-32 rounded-full md:h-44 md:w-44" />
            <div className="admin-shimmer h-9 w-40 rounded-full" />
          </div>
          <div className="admin-shimmer h-12 w-5/6 rounded-xl" />
          <div className="space-y-2.5">
            <div className="admin-shimmer h-4 w-full max-w-lg rounded-md" />
            <div className="admin-shimmer h-4 w-4/5 max-w-md rounded-md" />
          </div>
          <div className="flex gap-3 pt-2">
            <div className="admin-shimmer h-12 w-44 rounded-lg" />
            <div className="admin-shimmer h-12 w-36 rounded-lg" />
          </div>
        </div>
        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xl">
            <div className="admin-loading-rail" />
            <div className="space-y-4 p-6">
              <div className="admin-shimmer h-4 w-2/3 rounded" />
              <div className="admin-shimmer h-4 w-1/2 rounded" />
              <div className="admin-shimmer h-28 w-full rounded-lg" />
              <div className="admin-shimmer h-4 w-3/4 rounded" />
              <div className="admin-shimmer h-20 w-full rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ModalOpeningFallback() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-background sm:h-[92vh] sm:w-[95vw] sm:max-w-6xl sm:rounded-2xl sm:border sm:border-border sm:shadow-2xl">
        <div className="admin-loading-rail" />
        <div className="space-y-5 p-6 sm:p-8">
          <div className="admin-shimmer h-6 w-32 rounded-full" />
          <div className="admin-shimmer h-10 w-2/3 rounded-xl" />
          <div className="admin-shimmer h-56 w-full rounded-xl" />
          <div className="space-y-2.5">
            <div className="admin-shimmer h-4 w-full rounded" />
            <div className="admin-shimmer h-4 w-5/6 rounded" />
            <div className="admin-shimmer h-4 w-4/6 rounded" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const lastTrackedLocation = useRef<string | null>(null);
  const recordTrafficVisit = trpc.portfolio.recordTrafficVisit.useMutation({
    onError: error => console.warn("[Analytics] Could not record portfolio visit:", error.message),
  });
  const recordTrafficVisitRef = useRef(recordTrafficVisit.mutate);
  useEffect(() => {
    recordTrafficVisitRef.current = recordTrafficVisit.mutate;
  }, [recordTrafficVisit.mutate]);
  const recordContentOpen = trpc.portfolio.recordContentOpen.useMutation({
    onError: () => {},
  });
  const recordContentOpenRef = useRef(recordContentOpen.mutate);
  useEffect(() => {
    recordContentOpenRef.current = recordContentOpen.mutate;
  }, [recordContentOpen.mutate]);

  useEffect(() => {
    const trackLocation = () => {
      if (window.location.pathname !== "/") return;
      const landingPage = `${window.location.pathname}${window.location.hash}`;
      if (lastTrackedLocation.current === landingPage) return;
      lastTrackedLocation.current = landingPage;

      let referrerHost: string | undefined;
      if (document.referrer) {
        try {
          const referrer = new URL(document.referrer);
          if (referrer.hostname !== window.location.hostname) {
            referrerHost = referrer.hostname.toLowerCase();
          }
        } catch {
          referrerHost = undefined;
        }
      }

      const campaign = new URLSearchParams(window.location.search);
      recordTrafficVisitRef.current({
        requestKey: window.crypto.randomUUID(),
        landingPage,
        referrerHost,
        utmSource: campaign.get("utm_source") ?? undefined,
        utmMedium: campaign.get("utm_medium") ?? undefined,
        utmCampaign: campaign.get("utm_campaign") ?? undefined,
      });
    };

    trackLocation();
    window.addEventListener("hashchange", trackLocation);
    return () => window.removeEventListener("hashchange", trackLocation);
  }, []);

  // Data queries
  const { data: profile, isLoading: profileLoading } = trpc.portfolio.getProfile.useQuery();
  const typedProfile = profile as Profile | undefined;
  const { data: experiences = [], isLoading: experiencesLoading } = trpc.portfolio.getExperiences.useQuery();
  const { data: projects = [], isLoading: projectsLoading } = trpc.portfolio.getProjects.useQuery();
  const { data: certificates = [], isLoading: certificatesLoading } = trpc.portfolio.getCertificates.useQuery();
  const { data: blogPosts = [], isLoading: blogLoading } = trpc.portfolio.getBlogPosts.useQuery();

  // Cached profile snapshot so the DevOps terminal boot screen shows latest personal data from frame 0ms
  const [cachedBootProfile] = useState(() => readBootProfileCache());

  useEffect(() => {
    if (typedProfile) {
      writeBootProfileCache(typedProfile);
    }
  }, [typedProfile]);

  const effectiveTheme = typedProfile?.activeTheme ?? cachedBootProfile?.activeTheme ?? "devops";

  // Show theme-specific boot overlay on `/` (skip on direct ?project= / ?blog= deep-links)
  const [bootDismissed, setBootDismissed] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get("project") || params.get("blog"));
  });

  const handleDismissBoot = useCallback(() => {
    setBootDismissed(true);
  }, []);

  const showThemeBoot = !bootDismissed;
  const isAllDataReady =
    !profileLoading &&
    !projectsLoading &&
    !certificatesLoading &&
    !blogLoading &&
    !experiencesLoading;

  const portfolioCounts = useMemo(
    () => ({
      projects: projects.length,
      insights: blogPosts.length,
      certificates: certificates.length,
      milestones: experiences.length,
    }),
    [projects.length, blogPosts.length, certificates.length, experiences.length]
  );

  // Update document title dynamically
  useEffect(() => {
    if (typedProfile?.name) {
      document.title = `${typedProfile.name} | ${typedProfile.title || "Software & Cloud Engineer Portfolio"}`;
    }
  }, [typedProfile]);

  // Deep-link params read once on mount
  const [deepLinkProjectSlug, setDeepLinkProjectSlug] = useState<string | null>(() =>
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("project") : null
  );
  const [deepLinkBlogSlug, setDeepLinkBlogSlug] = useState<string | null>(() =>
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("blog") : null
  );

  // Modal state
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [selectedBlogPost, setSelectedBlogPost] = useState<BlogPostItem | null>(null);

  const deepLinkedProject = useMemo(() => {
    if (!deepLinkProjectSlug || !projects.length) return null;
    return (projects.find(p => p.slug === deepLinkProjectSlug) as ProjectItem | undefined) ?? null;
  }, [deepLinkProjectSlug, projects]);

  const deepLinkedBlog = useMemo(() => {
    if (!deepLinkBlogSlug || !blogPosts.length) return null;
    return (blogPosts.find(b => b.slug === deepLinkBlogSlug) as BlogPostItem | undefined) ?? null;
  }, [deepLinkBlogSlug, blogPosts]);

  const activeProject = selectedProject ?? deepLinkedProject;
  const activeBlogPost = selectedBlogPost ?? deepLinkedBlog;

  const trackedDeepLinkProjectId = useRef<number | null>(null);
  useEffect(() => {
    if (!deepLinkedProject || trackedDeepLinkProjectId.current === deepLinkedProject.id) return;
    trackedDeepLinkProjectId.current = deepLinkedProject.id;
    recordContentOpenRef.current({
      type: "project",
      id: deepLinkedProject.id,
      title: deepLinkedProject.title,
    });
    document.getElementById("projects")?.scrollIntoView({ behavior: "smooth" });
  }, [deepLinkedProject]);

  const trackedDeepLinkBlogId = useRef<number | null>(null);
  useEffect(() => {
    if (!deepLinkedBlog || trackedDeepLinkBlogId.current === deepLinkedBlog.id) return;
    trackedDeepLinkBlogId.current = deepLinkedBlog.id;
    recordContentOpenRef.current({
      type: "blog_post",
      id: deepLinkedBlog.id,
      title: deepLinkedBlog.title,
    });
    document.getElementById("blog")?.scrollIntoView({ behavior: "smooth" });
  }, [deepLinkedBlog]);

  const activeTheme = typedProfile?.activeTheme || "devops";

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-background text-foreground bg-gradient-mesh selection:bg-primary selection:text-primary-foreground">
      {/* Global Emerald Scroll Progress Rail */}
      <ScrollProgressBar />

      {/* Theme-Specific Full-Screen Boot Overlay */}
      <AnimatePresence>
        {showThemeBoot && effectiveTheme === "devops" && (
          <DevOpsTerminalLoader
            profile={typedProfile ?? cachedBootProfile ?? undefined}
            isDataReady={isAllDataReady}
            counts={portfolioCounts}
            onComplete={handleDismissBoot}
          />
        )}
        {showThemeBoot && effectiveTheme === "iot" && (
          <Suspense fallback={null}>
            <IoTFirmwareLoader
              profile={typedProfile ?? cachedBootProfile ?? undefined}
              isDataReady={isAllDataReady}
              counts={portfolioCounts}
              onComplete={handleDismissBoot}
            />
          </Suspense>
        )}
        {showThemeBoot && effectiveTheme === "fullstack" && (
          <Suspense fallback={null}>
            <FullStackBuildLoader
              profile={typedProfile ?? cachedBootProfile ?? undefined}
              isDataReady={isAllDataReady}
              counts={portfolioCounts}
              onComplete={handleDismissBoot}
            />
          </Suspense>
        )}
      </AnimatePresence>

      {/* Theme-Specific Scroll-Reactive 3D Background (Lazy-Loaded) */}
      {activeTheme === "iot" && (
        <Suspense fallback={null}>
          <IoTMicrocontroller3D />
        </Suspense>
      )}
      {activeTheme === "fullstack" && (
        <Suspense fallback={null}>
          <FullStackParallaxBackground />
        </Suspense>
      )}

      {/* Skip to main content link for keyboard accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[120] focus:rounded-lg focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-background focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Navbar */}
      <Navbar profile={typedProfile} isLoading={profileLoading} />

      <main id="main-content" className="relative z-10">
        {/* --- HERO SECTION BASED ON ACTIVE THEME --- */}
        {profileLoading ? (
          <HeroSkeleton />
        ) : (
          <Suspense fallback={<HeroSkeleton />}>
            {activeTheme === "devops" && <DevOpsHero profile={typedProfile} />}
            {activeTheme === "iot" && <IoTHero profile={typedProfile} counts={portfolioCounts} />}
            {activeTheme === "fullstack" && (
              <FullStackHero profile={typedProfile} counts={portfolioCounts} />
            )}
          </Suspense>
        )}

        <AboutSection />
        <ExperienceSection experiences={experiences} />
        <ProjectsSection
          projects={projects}
          onSelectProject={p => {
            setSelectedProject(p);
            if (typeof p.id === "number") {
              recordContentOpenRef.current({ type: "project", id: p.id, title: p.title });
            }
          }}
        />
        <CertificatesSection certificates={certificates} />
        <BlogSection
          blogPosts={blogPosts}
          onSelectPost={b => {
            setSelectedBlogPost(b);
            if (typeof b.id === "number") {
              recordContentOpenRef.current({ type: "blog_post", id: b.id, title: b.title });
            }
          }}
        />
        <ContactSection profile={typedProfile} />
        <PortfolioFooter profile={typedProfile} />
      </main>

      {/* Modals (lazy-loaded on demand with animated opening fallback) */}
      {activeProject && (
        <Suspense fallback={<ModalOpeningFallback />}>
          <ProjectDetailModal
            project={activeProject}
            isOpen={true}
            onClose={() => {
              setSelectedProject(null);
              setDeepLinkProjectSlug(null);
            }}
          />
        </Suspense>
      )}

      {activeBlogPost && (
        <Suspense fallback={<ModalOpeningFallback />}>
          <BlogPostModal
            key={activeBlogPost.id}
            post={activeBlogPost}
            isOpen={true}
            onClose={() => {
              setSelectedBlogPost(null);
              setDeepLinkBlogSlug(null);
            }}
          />
        </Suspense>
      )}
    </div>
    </MotionConfig>
  );
}
