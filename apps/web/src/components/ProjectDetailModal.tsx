import { useState } from "react";
import { motion } from "framer-motion";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExternalLink, FolderGit2, Github, Layers, X } from "lucide-react";
import { getSafeHref } from "@/lib/safeUrl";
import { normalizeBlogCategory } from "@shared/const";

export type ProjectItem = {
  id: number;
  title: string;
  slug: string;
  summary: string;
  category: string;
  imageUrl: string;
  githubUrl?: string | null;
  liveUrl?: string | null;
  technologies: string;
  problem: string;
  architecture: string;
  impact: string;
  featured: boolean;
};

interface ProjectDetailModalProps {
  project: ProjectItem | null;
  isOpen: boolean;
  onClose: () => void;
}

export function ProjectDetailModal({ project, isOpen, onClose }: ProjectDetailModalProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  if (!project) return null;

  const techList = String(project.technologies ?? "")
    .split(",")
    .map(t => t.trim())
    .filter(Boolean);
  const safeGithubUrl = getSafeHref(project.githubUrl);
  const safeLiveUrl = getSafeHref(project.liveUrl);
  const showImage = Boolean(project.imageUrl && failedImageUrl !== project.imageUrl);
  const categoryLabel = normalizeBlogCategory(project.category);

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-transparent p-0 text-foreground shadow-none sm:h-[92vh] sm:max-h-[92vh] sm:w-[95vw] sm:max-w-6xl sm:rounded-2xl"
      >
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.965 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="flex h-full w-full flex-col overflow-hidden bg-background sm:rounded-2xl sm:border sm:border-border sm:shadow-2xl"
        >
        {/* Sticky Top Header Bar */}
        <DialogHeader className="relative flex shrink-0 flex-row items-center justify-between gap-3 border-b border-border bg-card/95 px-4 py-3.5 text-left backdrop-blur-md sm:px-6 sm:py-4">
          <motion.div
            aria-hidden="true"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-x-0 top-0 h-[2px] origin-left bg-gradient-to-r from-emerald-500/80 via-emerald-400 to-transparent"
          />
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="border-border bg-muted/60 font-mono text-[11px] uppercase tracking-wider text-foreground"
            >
              {categoryLabel}
            </Badge>
            {project.featured && (
              <Badge className="border border-emerald-500/30 bg-emerald-500/15 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                Featured Case Study
              </Badge>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {safeGithubUrl && (
              <Button variant="outline" size="sm" asChild className="hidden h-8 gap-1.5 text-xs sm:inline-flex">
                <a href={safeGithubUrl} target="_blank" rel="noopener noreferrer">
                  <Github className="h-3.5 w-3.5" />
                  <span>Source</span>
                </a>
              </Button>
            )}
            {safeLiveUrl && (
              <Button size="sm" asChild className="hidden h-8 gap-1.5 text-xs sm:inline-flex">
                <a href={safeLiveUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Live Demo</span>
                </a>
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close project case study"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground transition-colors hover:bg-muted"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </DialogHeader>

        {/* Scrollable Full-Width Body */}
        <div className="backup-scroll min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-5xl space-y-8">
            {/* Title & Summary */}
            <div className="space-y-2.5">
              <DialogTitle className="text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl lg:text-4xl">
                {project.title}
              </DialogTitle>
              <DialogDescription className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                {project.summary}
              </DialogDescription>
            </div>

            {/* Responsive 2-Column Content Grid */}
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Left Column: Cover Image + Tech Stack + Action Links */}
              <div className="space-y-6 lg:col-span-5">
                <div className="relative aspect-video overflow-hidden rounded-xl border border-border bg-muted/40 shadow-sm">
                  {showImage ? (
                    <img
                      src={project.imageUrl}
                      alt={project.title}
                      className="h-full w-full object-cover"
                      onError={() => setFailedImageUrl(project.imageUrl)}
                    />
                  ) : (
                    <div
                      className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground"
                      aria-label="No project preview image"
                    >
                      <FolderGit2 className="h-10 w-10 opacity-45" aria-hidden="true" />
                      <span className="font-mono text-xs">No preview image</span>
                    </div>
                  )}
                </div>

                {techList.length > 0 && (
                  <div className="rounded-xl border border-border bg-card p-5">
                    <h4 className="mb-3 flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <Layers className="h-4 w-4 text-emerald-500" />
                      <span>Technologies &amp; Stack</span>
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {techList.map((tech, i) => (
                        <Badge
                          key={i}
                          variant="secondary"
                          className="border border-border/70 bg-muted/60 font-mono text-xs text-foreground"
                        >
                          {tech}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {(safeGithubUrl || safeLiveUrl) && (
                  <div className="flex flex-wrap gap-3">
                    {safeGithubUrl && (
                      <Button variant="outline" asChild className="flex-1 min-w-[140px] gap-2">
                        <a href={safeGithubUrl} target="_blank" rel="noopener noreferrer">
                          <Github className="h-4 w-4" />
                          <span>View Source</span>
                        </a>
                      </Button>
                    )}
                    {safeLiveUrl && (
                      <Button asChild className="flex-1 min-w-[140px] gap-2">
                        <a href={safeLiveUrl} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="h-4 w-4" />
                          <span>Live Deployment</span>
                        </a>
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column: Problem -> Architecture -> Impact */}
              <div className="space-y-4 lg:col-span-7">
                {project.problem && (
                  <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
                    <h4 className="mb-2.5 flex items-center gap-2.5 text-base font-bold text-foreground">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-emerald-500/30 bg-emerald-500/10 font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        01
                      </span>
                      <span>Problem Statement</span>
                    </h4>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                      {project.problem}
                    </p>
                  </div>
                )}

                {project.architecture && (
                  <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
                    <h4 className="mb-2.5 flex items-center gap-2.5 text-base font-bold text-foreground">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-emerald-500/30 bg-emerald-500/10 font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        02
                      </span>
                      <span>Architecture &amp; Solution</span>
                    </h4>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                      {project.architecture}
                    </p>
                  </div>
                )}

                {project.impact && (
                  <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
                    <h4 className="mb-2.5 flex items-center gap-2.5 text-base font-bold text-foreground">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-emerald-500/30 bg-emerald-500/10 font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        03
                      </span>
                      <span>Business &amp; Technical Impact</span>
                    </h4>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                      {project.impact}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}
