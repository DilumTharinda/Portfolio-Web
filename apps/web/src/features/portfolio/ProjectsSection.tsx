import { useMemo, useState } from "react";
import type { ProjectItem } from "@/components/ProjectDetailModal";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, FolderGit2 } from "lucide-react";
import { BLOG_CATEGORIES, normalizeBlogCategory } from "@shared/const";
import { ScrollReveal, StaggerContainer, StaggerItem } from "@/components/motion/ScrollReveal";
import type { RouterOutputs } from "@/lib/trpc";

export function ProjectsSection({
  projects,
  onSelectProject,
}: {
  projects: RouterOutputs["portfolio"]["getProjects"];
  onSelectProject: (project: ProjectItem) => void;
}) {
  const [projectCategoryFilter, setProjectCategoryFilter] = useState<string>("All");
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const { categories, categoryCounts } = useMemo(() => {
    const counts: Record<string, number> = { All: projects.length };
    for (const project of projects) {
      const cat = normalizeBlogCategory(project.category);
      counts[cat] = (counts[cat] ?? 0) + 1;
    }
    const ordered = BLOG_CATEGORIES.filter(cat => (counts[cat] ?? 0) > 0);
    return {
      categories: ["All", ...ordered],
      categoryCounts: counts,
    };
  }, [projects]);

  const filteredProjects = useMemo(() => {
    if (projectCategoryFilter === "All") return projects;
    return projects.filter(p => normalizeBlogCategory(p.category) === projectCategoryFilter);
  }, [projects, projectCategoryFilter]);

  return (
    <section
      id="projects"
      className="overflow-x-clip border-t border-border bg-card/30 py-10 md:py-12"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <ScrollReveal variant="slide-left" className="space-y-2">
            <h2 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
              Featured Projects &amp; Architecture
            </h2>
            <p className="max-w-xl text-sm text-muted-foreground sm:text-base">
              Explore engineering case studies detailing the problem, architecture, and impact across Cloud, IoT, and Software systems.
            </p>
          </ScrollReveal>

          {/* Standardized Category Filter Pills */}
          {categories.length > 2 && (
            <ScrollReveal variant="drop-down" delay={0.08} className="flex flex-wrap gap-2">
              {categories.map(cat => {
                const isActive = projectCategoryFilter === cat;
                const count = categoryCounts[cat] ?? 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setProjectCategoryFilter(cat)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                      isActive
                        ? "border-foreground bg-foreground text-background shadow-sm"
                        : "border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                    }`}
                  >
                    <span>{cat}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                        isActive ? "bg-background/20 text-background" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </ScrollReveal>
          )}
        </div>

        {/* Projects Grid */}
        {filteredProjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/50 p-12 text-center">
            <p className="text-sm text-muted-foreground">
              No projects published in <strong>{projectCategoryFilter}</strong> yet.
            </p>
          </div>
        ) : (
          <StaggerContainer
            key={projectCategoryFilter}
            stagger={0.07}
            className="portfolio-depth-grid grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3"
          >
            {filteredProjects.map(p => {
              const showImage = Boolean(p.imageUrl && !failedImages[p.id]);
              const categoryLabel = normalizeBlogCategory(p.category);
              const openProject = () => onSelectProject(p as ProjectItem);

              return (
                <StaggerItem key={p.id} variant="scale-up" className="flex">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={openProject}
                  onKeyDown={e => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openProject();
                    }
                  }}
                  className="portfolio-depth-card group flex w-full cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="relative aspect-video overflow-hidden bg-muted/50">
                    {showImage ? (
                      <img
                        src={p.imageUrl}
                        alt={p.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        onError={() =>
                          setFailedImages(prev => (prev[p.id] ? prev : { ...prev, [p.id]: true }))
                        }
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-muted to-muted/40">
                        <FolderGit2 className="h-10 w-10 text-muted-foreground/50" aria-hidden="true" />
                      </div>
                    )}
                    <div className="absolute left-3 top-3">
                      <Badge className="border border-border bg-background/90 font-mono text-[11px] text-foreground backdrop-blur-md">
                        {categoryLabel}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between space-y-4 p-6">
                    <div className="space-y-2">
                      <h3 className="line-clamp-2 text-lg font-bold tracking-tight text-foreground transition-colors group-hover:text-emerald-500">
                        {p.title}
                      </h3>
                      <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                        {p.summary}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-border pt-4 text-xs">
                      <span className="max-w-[190px] truncate font-mono text-muted-foreground">
                        {p.technologies}
                      </span>
                      <span className="flex items-center gap-1 font-semibold text-foreground transition-transform group-hover:translate-x-1 group-hover:text-emerald-500">
                        Case Study <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        )}
      </div>
    </section>
  );
}
