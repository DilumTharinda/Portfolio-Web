import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { motion } from "framer-motion";
import { trpc } from "@/lib/trpc";
import { Navbar } from "@/components/Navbar";
import { ProjectDetailModal, ProjectItem } from "@/components/ProjectDetailModal";
import { BlogPostItem } from "@/components/BlogPostModal";
// Markdown renderer (streamdown) is heavy; load only when a post is opened.
const BlogPostModal = lazy(() =>
  import("@/components/BlogPostModal").then(m => ({ default: m.BlogPostModal }))
);
import { DevOpsHero } from "@/components/heroes/DevOpsHero";
import { IoTHero } from "@/components/heroes/IoTHero";
import { FullStackHero } from "@/components/heroes/FullStackHero";
import { Button } from "@/components/ui/button";
import {
  Terminal, Cpu, Cloud, Layers,
  ArrowRight, FileText, Code2, Radio
} from "lucide-react";
import { Profile } from "@/types/profile";
import { BLOG_CATEGORIES, normalizeBlogCategory } from "@shared/const";
import { ExperienceSection } from "@/features/portfolio/ExperienceSection";
import { ProjectsSection } from "@/features/portfolio/ProjectsSection";
import { CertificatesSection } from "@/features/portfolio/CertificatesSection";
import { BlogSection } from "@/features/portfolio/BlogSection";
import { ContactSection } from "@/features/portfolio/ContactSection";

export default function Home() {
  const lastTrackedLocation = useRef<string | null>(null);
  const recordTrafficVisit = trpc.portfolio.recordTrafficVisit.useMutation({
    onError: error => console.warn("[Analytics] Could not record portfolio visit:", error.message),
  });
  const recordContentOpen = trpc.portfolio.recordContentOpen.useMutation({
    onError: () => {},
  });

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
      recordTrafficVisit.mutate({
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
  }, [recordTrafficVisit.mutate]);

  // Data queries
  const { data: profile, isLoading: profileLoading } = trpc.portfolio.getProfile.useQuery();
  const typedProfile = profile as Profile | undefined;
  const { data: skills = [] } = trpc.portfolio.getSkills.useQuery();
  const { data: experiences = [] } = trpc.portfolio.getExperiences.useQuery();
  const { data: projects = [] } = trpc.portfolio.getProjects.useQuery();
  const { data: certificates = [] } = trpc.portfolio.getCertificates.useQuery();
  const { data: blogPosts = [] } = trpc.portfolio.getBlogPosts.useQuery();

  // Update document title dynamically
  useEffect(() => {
    if (profile?.name) {
      document.title = `${profile.name} | ${profile.title || "DevOps, IoT & Full Stack Engineer Portfolio"}`;
    }
  }, [profile]);

  // Project filtering and modal state
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const handledProjectParam = useRef(false);

  // Deep-link: open a specific published project when navigating to /?project=<slug>#projects
  useEffect(() => {
    if (handledProjectParam.current || !projects.length) return;
    const slug = new URLSearchParams(window.location.search).get("project");
    if (!slug) return;
    const match = projects.find(p => p.slug === slug);
    if (!match) return;
    handledProjectParam.current = true;
    setSelectedProject(match);
    setProjectModalOpen(true);
    if (typeof match.id === "number") {
      recordContentOpen.mutate({ type: "project", id: match.id, title: match.title });
    }
    document.getElementById("projects")?.scrollIntoView({ behavior: "smooth" });
  }, [projects]);

  // Blog modal state
  const [selectedBlogPost, setSelectedBlogPost] = useState<BlogPostItem | null>(null);
  const [blogModalOpen, setBlogModalOpen] = useState(false);
  const handledBlogParam = useRef(false);

  // Deep-link: open a specific published blog post when navigating to /?blog=<slug>#blog
  useEffect(() => {
    if (handledBlogParam.current || !blogPosts.length) return;
    const slug = new URLSearchParams(window.location.search).get("blog");
    if (!slug) return;
    const match = blogPosts.find(b => b.slug === slug);
    if (!match) return;
    handledBlogParam.current = true;
    setSelectedBlogPost(match);
    setBlogModalOpen(true);
    if (typeof match.id === "number") {
      recordContentOpen.mutate({ type: "blog_post", id: match.id, title: match.title });
    }
    document.getElementById("blog")?.scrollIntoView({ behavior: "smooth" });
  }, [blogPosts]);

  // Loading state handler
  if (profileLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
          <p className="text-muted-foreground font-mono text-sm animate-pulse">Loading Portfolio Assets...</p>
        </div>
      </div>
    );
  }

  const activeTheme = profile?.activeTheme || "devops";

  return (
    <div className="min-h-screen bg-background text-foreground bg-gradient-mesh selection:bg-primary selection:text-primary-foreground">
      {/* Navbar */}
      <Navbar />

      {/* --- HERO SECTION BASED ON ACTIVE THEME --- */}
      {activeTheme === "devops" && <DevOpsHero profile={profile} />}
      {activeTheme === "iot" && <IoTHero profile={profile} />}
      {activeTheme === "fullstack" && <FullStackHero profile={profile} />}

      {/* --- 2. ABOUT & BIO SECTION WITH VECTOR SHAPES --- */}
      <motion.section 
        id="about" 
        className="py-20 border-t border-border bg-card/40 relative overflow-hidden"
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: 0.7 }}
      >
        {/* Domain Vector Watermarks */}
        <div className="absolute right-[-5%] top-[10%] opacity-5 pointer-events-none">
          {activeTheme === "devops" && <Terminal className="w-96 h-96" />}
          {activeTheme === "iot" && <Radio className="w-96 h-96" />}
          {activeTheme === "fullstack" && <Layers className="w-96 h-96" />}
        </div>

        <div className="max-w-7xl mx-auto px-6 relative z-10">
          <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Professional Profile</span>
            <h2 className="text-3xl md:text-4xl font-serif font-bold">Engineering at Scale</h2>
            <p className="text-muted-foreground">
              {typedProfile?.bio || "Bridging low-level hardware telemetry with cloud-native reliability and polished user experiences."}
            </p>
            {typedProfile?.cvUrl && (
              <div className="flex justify-center pt-8">
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  <Button
                    variant="default"
                    className="gap-2 font-mono text-xs px-6 py-5 rounded-full shadow-lg shadow-primary/20 hover:shadow-primary/40 transition-all duration-300 group"
                    asChild
                  >
                    <a href={typedProfile.cvUrl} target="_blank" rel="noopener noreferrer">
                      <FileText className="w-4 h-4 transition-transform group-hover:-translate-y-0.5" />
                      Download Professional CV <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-all translate-x-[-4px] group-hover:translate-x-0" />
                    </a>
                  </Button>
                </motion.div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-6 rounded-xl border border-border bg-card shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                <Cloud className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-serif font-bold">Cloud & DevOps</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Automating multi-cloud infrastructure with Terraform, Kubernetes (EKS/GKE), Istio service mesh, ArgoCD GitOps, and robust observability (Prometheus/Grafana).
              </p>
            </div>

            <div className="p-6 rounded-xl border border-border bg-card shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                <Cpu className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-serif font-bold">IoT & Edge Systems</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Building resilient telemetry ingestion engines using MQTT, Apache Kafka, Edge TPUs, and TimescaleDB for real-time industrial anomaly detection.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-border bg-card shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                <Code2 className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-serif font-bold">Full Stack Architecture</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Crafting world-class web applications with React 19, TypeScript, tRPC, Node.js, and high-performance SQL databases designed for sub-50ms p99 response times.
              </p>
            </div>
          </div>

          {/* Compact Tech Stack Strip */}
          {skills.length > 0 && (
            <div className="mt-12 rounded-xl border border-border bg-card/70 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                  Core Tech Stack
                </span>
                <span className="text-xs text-muted-foreground font-mono">
                  {skills.length} tools &amp; technologies
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {BLOG_CATEGORIES.map(category => {
                  const items = skills.filter(s => normalizeBlogCategory(s.category) === category);
                  if (items.length === 0) return null;
                  return (
                    <div key={category} className="space-y-2">
                      <p className="text-xs font-semibold text-foreground">{category}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {items.map(skill => (
                          <span
                            key={skill.id}
                            className="rounded-md border border-border bg-background px-2.5 py-1 font-mono text-xs text-muted-foreground"
                          >
                            {skill.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </motion.section>

      <ExperienceSection experiences={experiences} />
      <ProjectsSection
        projects={projects}
        onSelectProject={(p) => {
          setSelectedProject(p);
          setProjectModalOpen(true);
          if (typeof p.id === "number") {
            recordContentOpen.mutate({ type: "project", id: p.id, title: p.title });
          }
        }}
      />
      <CertificatesSection certificates={certificates} />
      <BlogSection
        blogPosts={blogPosts}
        onSelectPost={(b) => {
          setSelectedBlogPost(b);
          setBlogModalOpen(true);
          if (typeof b.id === "number") {
            recordContentOpen.mutate({ type: "blog_post", id: b.id, title: b.title });
          }
        }}
      />
      <ContactSection profile={typedProfile} />
      {/* Footer */}
      <footer className="border-t border-border py-12 bg-card/50">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-muted-foreground font-mono">
          <div>
            © {new Date().getFullYear()} {typedProfile?.name || "Alex Chen"}. All rights reserved. Built with Executive Tech Architecture.
          </div>
          <div className="flex items-center gap-6">
            <a href="#about" className="hover:text-foreground">About</a>
            <a href="#projects" className="hover:text-foreground">Projects</a>
            <a href="#blog" className="hover:text-foreground">Insights</a>
            <a href="#contact" className="hover:text-foreground">Contact</a>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <ProjectDetailModal 
        project={selectedProject} 
        isOpen={projectModalOpen} 
        onClose={() => setProjectModalOpen(false)} 
      />

      {selectedBlogPost && (
        <Suspense fallback={null}>
          <BlogPostModal 
            post={selectedBlogPost} 
            isOpen={blogModalOpen} 
            onClose={() => setBlogModalOpen(false)} 
          />
        </Suspense>
      )}
    </div>
  );
}
