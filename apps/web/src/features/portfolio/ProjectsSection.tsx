import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { ProjectItem } from "@/components/ProjectDetailModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, FolderGit2 } from "lucide-react";
import type { RouterOutputs } from "@/lib/trpc";

const DEFAULT_CATEGORIES = ["DevOps", "IoT", "Full Stack"] as const;

export function ProjectsSection({
  projects,
  onSelectProject,
}: {
  projects: RouterOutputs["portfolio"]["getProjects"];
  onSelectProject: (project: ProjectItem) => void;
}) {
  const [projectCategoryFilter, setProjectCategoryFilter] = useState<string>("All");
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const categories = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    for (const project of projects) {
      if (project.category?.trim()) set.add(project.category.trim());
    }
    return ["All", ...Array.from(set)];
  }, [projects]);

  const filteredProjects = useMemo(() => {
    if (projectCategoryFilter === "All") return projects;
    return projects.filter(p => p.category === projectCategoryFilter);
  }, [projects, projectCategoryFilter]);

  return (
    <motion.section
      id="projects"
      className="border-t border-border bg-card/30 py-20"
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.7 }}
    >
      <div className="mx-auto max-w-7xl px-6">
        <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="space-y-3">
            <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Portfolio Case Studies
            </span>
            <h2 className="font-serif text-3xl font-bold md:text-4xl">
              Featured Projects &amp; Architecture
            </h2>
            <p className="max-w-xl text-muted-foreground">
              Explore comprehensive case studies detailing the problem, architecture, and impact for DevOps, IoT, and Full Stack systems.
            </p>
          </div>

          {/* Category Filter */}
          <div className="flex flex-wrap gap-2">
            {categories.map(cat => (
              <Button
                key={cat}
                type="button"
                variant={projectCategoryFilter === cat ? "default" : "outline"}
                size="sm"
                onClick={() => setProjectCategoryFilter(cat)}
                className="font-mono text-xs"
              >
                {cat}
              </Button>
            ))}
          </div>
        </div>

        {/* Projects Grid */}
        {filteredProjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/50 p-12 text-center">
            <p className="text-sm text-muted-foreground">
              No projects published in <strong>{projectCategoryFilter}</strong> yet.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
            {filteredProjects.map(p => {
              const showImage = Boolean(p.imageUrl && !failedImages[p.id]);
              const openProject = () => onSelectProject(p as ProjectItem);

              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={openProject}
                  onKeyDown={e => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openProject();
                    }
                  }}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all duration-300 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="relative aspect-video overflow-hidden bg-muted">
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
                      <Badge className="border border-border bg-background/90 font-mono text-xs text-foreground backdrop-blur-md">
                        {p.category}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between space-y-4 p-6">
                    <div className="space-y-2">
                      <h3 className="line-clamp-2 font-serif text-xl font-bold transition-colors group-hover:text-primary">
                        {p.title}
                      </h3>
                      <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                        {p.summary}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-border pt-4 text-xs">
                      <span className="max-w-[200px] truncate font-mono text-muted-foreground">
                        {p.technologies}
                      </span>
                      <span className="flex items-center gap-1 font-bold text-primary transition-transform group-hover:translate-x-1">
                        Case Study <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </motion.section>
  );
}
