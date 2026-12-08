import { useState, lazy } from "react";
import { motion } from "framer-motion";
import { ProjectItem } from "@/components/ProjectDetailModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowRight } from "lucide-react";
import type { RouterOutputs } from "@/lib/trpc";

export function ProjectsSection({
  projects,
  onSelectProject,
}: {
  projects: RouterOutputs["portfolio"]["getProjects"];
  onSelectProject: (project: ProjectItem) => void;
}) {
  const [projectCategoryFilter, setProjectCategoryFilter] = useState<"All" | "DevOps" | "IoT" | "Full Stack">("All");
  const filteredProjects = projectCategoryFilter === "All"
    ? projects
    : projects.filter(p => p.category === projectCategoryFilter);

  return (
    <motion.section 
      id="projects" 
      className="py-20 border-t border-border bg-card/30"
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.7 }}
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-6">
          <div className="space-y-3">
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Portfolio Case Studies</span>
            <h2 className="text-3xl md:text-4xl font-serif font-bold">Featured Projects & Architecture</h2>
            <p className="text-muted-foreground max-w-xl">
              Explore comprehensive case studies detailing the problem, architecture, and impact for DevOps, IoT, and Full Stack systems.
            </p>
          </div>

          {/* Category Filter */}
          <div className="flex flex-wrap gap-2">
            {(["All", "DevOps", "IoT", "Full Stack"] as const).map(cat => (
              <Button
                key={cat}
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredProjects.map((p: any) => (
            <div 
              key={p.id}
              onClick={() => onSelectProject(p)}
              className="group rounded-xl border border-border bg-card overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col cursor-pointer"
            >
              <div className="aspect-video relative overflow-hidden bg-muted">
                <img 
                  src={p.imageUrl || "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&q=80&w=800"} 
                  alt={p.title} 
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  onError={(e) => { e.currentTarget.src = "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&q=80&w=800"; }}
                />
                <div className="absolute top-3 left-3">
                  <Badge className="bg-background/90 text-foreground backdrop-blur-md font-mono text-xs border border-border">
                    {p.category}
                  </Badge>
                </div>
              </div>

              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <h3 className="text-xl font-serif font-bold group-hover:text-primary transition-colors line-clamp-2">
                    {p.title}
                  </h3>
                  <p className="text-muted-foreground text-sm line-clamp-2 leading-relaxed">
                    {p.summary}
                  </p>
                </div>

                <div className="pt-4 border-t border-border flex items-center justify-between text-xs">
                  <span className="font-mono text-muted-foreground truncate max-w-[200px]">
                    {p.technologies}
                  </span>
                  <span className="font-bold flex items-center gap-1 text-primary group-hover:translate-x-1 transition-transform">
                    Case Study <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </motion.section>
  );
}
