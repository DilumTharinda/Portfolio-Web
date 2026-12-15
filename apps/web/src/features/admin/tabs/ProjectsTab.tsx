import { useMemo, useState } from "react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MediaUploadInput } from "@/features/admin/components/MediaUploadInput";
import { toast } from "sonner";
import { getFriendlyErrorMessage } from "@/lib/friendlyError";
import { clearFormDraft, readFormDraft, useFormDraftAutosave } from "../hooks/useFormDraft";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  FolderGit2,
  Github,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";

type AdminProject = RouterOutputs["portfolio"]["getAdminProjects"][number];
type ProjectStatus = "Draft" | "Published" | "Archived";
type ProjectCategory = "DevOps" | "IoT" | "Full Stack";

const PROJECTS_PER_PAGE = 6;

function resolveProjectStatus(project: AdminProject): ProjectStatus {
  if (project.status === "Draft" || project.status === "Published" || project.status === "Archived") {
    return project.status;
  }
  return "Published";
}

export function ProjectsTab({
  projects,
  refetchProjects,
}: {
  projects: RouterOutputs["portfolio"]["getAdminProjects"];
  refetchProjects: () => unknown;
  isActive?: boolean;
}) {
  const [savedDraft] = useState(() =>
    readFormDraft<{
      projectId?: number;
      projectTitle: string;
      projectSlug: string;
      projectSummary: string;
      projectCategory: ProjectCategory;
      projectStatus: ProjectStatus;
      projectImageUrl: string;
      projectOriginalImageUrl: string;
      projectTech: string;
      projectLiveUrl: string;
      projectGithubUrl: string;
      projectFeatured: boolean;
      projectOrderIndex: number;
      projectProblem: string;
      projectArch: string;
      projectImpact: string;
    }>("project-form")
  );

  const [projectView, setProjectView] = useState<"list" | "form">(() =>
    savedDraft ? "form" : "list"
  );
  const [projectSearch, setProjectSearch] = useState("");
  const [projectStatusFilter, setProjectStatusFilter] = useState<"All Status" | ProjectStatus>("All Status");
  const [projectCategoryFilter, setProjectCategoryFilter] = useState<string>("All Categories");
  const [projectSort, setProjectSort] = useState<"Latest First" | "Oldest First" | "Title A-Z">("Latest First");
  const [projectPage, setProjectPage] = useState(1);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [coverPreviewError, setCoverPreviewError] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminProject | null>(null);

  // Project form state (auto-restores unsaved draft on refresh)
  const [projectId, setProjectId] = useState<number | undefined>(() => savedDraft?.projectId);
  const [projectTitle, setProjectTitle] = useState(() => savedDraft?.projectTitle ?? "");
  const [projectSlug, setProjectSlug] = useState(() => savedDraft?.projectSlug ?? "");
  const [projectSummary, setProjectSummary] = useState(() => savedDraft?.projectSummary ?? "");
  const [projectCategory, setProjectCategory] = useState<ProjectCategory>(
    () => savedDraft?.projectCategory ?? "DevOps"
  );
  const [projectStatus, setProjectStatus] = useState<ProjectStatus>(
    () => savedDraft?.projectStatus ?? "Published"
  );
  const [projectImageUrl, setProjectImageUrl] = useState(() => savedDraft?.projectImageUrl ?? "");
  const [projectOriginalImageUrl, setProjectOriginalImageUrl] = useState(
    () => savedDraft?.projectOriginalImageUrl ?? ""
  );
  const [projectTech, setProjectTech] = useState(() => savedDraft?.projectTech ?? "");
  const [projectLiveUrl, setProjectLiveUrl] = useState(() => savedDraft?.projectLiveUrl ?? "");
  const [projectGithubUrl, setProjectGithubUrl] = useState(() => savedDraft?.projectGithubUrl ?? "");
  const [projectFeatured, setProjectFeatured] = useState(() => savedDraft?.projectFeatured ?? false);
  const [projectOrderIndex, setProjectOrderIndex] = useState(() => savedDraft?.projectOrderIndex ?? 0);
  const [projectProblem, setProjectProblem] = useState(() => savedDraft?.projectProblem ?? "");
  const [projectArch, setProjectArch] = useState(() => savedDraft?.projectArch ?? "");
  const [projectImpact, setProjectImpact] = useState(() => savedDraft?.projectImpact ?? "");

  useFormDraftAutosave({
    key: "project-form",
    enabled: projectView === "form",
    hasContent: Boolean(projectTitle.trim() || projectSummary.trim() || projectImageUrl.trim()),
    data: {
      projectId,
      projectTitle,
      projectSlug,
      projectSummary,
      projectCategory,
      projectStatus,
      projectImageUrl,
      projectOriginalImageUrl,
      projectTech,
      projectLiveUrl,
      projectGithubUrl,
      projectFeatured,
      projectOrderIndex,
      projectProblem,
      projectArch,
      projectImpact,
    },
  });

  const projectCounts = useMemo(
    () => ({
      total: projects.length,
      published: projects.filter(p => resolveProjectStatus(p) === "Published").length,
      drafts: projects.filter(p => resolveProjectStatus(p) === "Draft").length,
      archived: projects.filter(p => resolveProjectStatus(p) === "Archived").length,
    }),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    return projects
      .filter(p => projectStatusFilter === "All Status" || resolveProjectStatus(p) === projectStatusFilter)
      .filter(p => projectCategoryFilter === "All Categories" || p.category === projectCategoryFilter)
      .filter(
        p =>
          !q ||
          [p.title, p.summary, p.category, p.technologies].some(v => v?.toLowerCase().includes(q))
      )
      .sort((a, b) => {
        if (projectSort === "Title A-Z") return a.title.localeCompare(b.title);
        const aDate = new Date(a.updatedAt ?? a.createdAt ?? 0).getTime() || 0;
        const bDate = new Date(b.updatedAt ?? b.createdAt ?? 0).getTime() || 0;
        return projectSort === "Latest First" ? bDate - aDate : aDate - bDate;
      });
  }, [projects, projectSearch, projectStatusFilter, projectCategoryFilter, projectSort]);

  const totalProjectPages = Math.max(1, Math.ceil(filteredProjects.length / PROJECTS_PER_PAGE));
  const currentProjectPage = Math.min(projectPage, totalProjectPages);
  const paginatedProjects = filteredProjects.slice(
    (currentProjectPage - 1) * PROJECTS_PER_PAGE,
    currentProjectPage * PROJECTS_PER_PAGE
  );

  const featuredProject = useMemo(() => {
    return (
      filteredProjects.find(p => p.featured && resolveProjectStatus(p) === "Published") ??
      filteredProjects.find(p => resolveProjectStatus(p) === "Published") ??
      filteredProjects[0] ??
      projects.find(p => p.featured) ??
      projects[0] ??
      null
    );
  }, [filteredProjects, projects]);

  const parsedTechPills = useMemo(() => {
    return projectTech
      .split(",")
      .map(t => t.trim())
      .filter(Boolean);
  }, [projectTech]);

  const resetProjectForm = () => {
    clearFormDraft("project-form");
    setProjectId(undefined);
    setProjectTitle("");
    setProjectSlug("");
    setProjectSummary("");
    setProjectCategory("DevOps");
    setProjectStatus("Published");
    setProjectImageUrl("");
    setProjectOriginalImageUrl("");
    setCoverPreviewError(false);
    setProjectTech("");
    setProjectLiveUrl("");
    setProjectGithubUrl("");
    setProjectFeatured(false);
    setProjectOrderIndex(0);
    setProjectProblem("");
    setProjectArch("");
    setProjectImpact("");
  };

  const startNewProject = () => {
    resetProjectForm();
    setProjectOrderIndex(projects.length);
    setProjectView("form");
  };

  const startEditingProject = (project: AdminProject) => {
    setProjectId(project.id);
    setProjectTitle(project.title);
    setProjectSlug(project.slug);
    setProjectSummary(project.summary);
    setProjectCategory((project.category as ProjectCategory) || "DevOps");
    setProjectStatus(resolveProjectStatus(project));
    setProjectImageUrl(project.imageUrl);
    setProjectOriginalImageUrl(project.imageUrl);
    setCoverPreviewError(false);
    setProjectTech(project.technologies ?? "");
    setProjectLiveUrl(project.liveUrl ?? "");
    setProjectGithubUrl(project.githubUrl ?? "");
    setProjectFeatured(project.featured);
    setProjectOrderIndex(project.orderIndex);
    setProjectProblem(project.problem ?? "");
    setProjectArch(project.architecture ?? "");
    setProjectImpact(project.impact ?? "");
    setProjectView("form");
  };

  const upsertProject = trpc.portfolio.upsertProject.useMutation({
    onSuccess: result => {
      if (result.oldImageDeleteFailed) {
        toast.warning("Project saved, but storage could not delete the previous image.");
      } else {
        toast.success(projectId ? "Project updated" : "Project saved");
      }
      void refetchProjects();
      resetProjectForm();
      setProjectView("list");
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not save project.")),
  });

  const deleteProjectMedia = trpc.portfolio.deleteMediaByUrl.useMutation();

  const cancelProjectForm = async () => {
    const pendingImageUrl = projectImageUrl !== projectOriginalImageUrl ? projectImageUrl : "";
    resetProjectForm();
    setProjectView("list");
    if (!pendingImageUrl) return;
    try {
      const result = await deleteProjectMedia.mutateAsync({ url: pendingImageUrl });
      if ("reason" in result && result.reason === "error") {
        throw new Error("Could not delete the unsaved image.");
      }
    } catch (error) {
      toast.error(
        `Could not remove the unsaved project image: ${error instanceof Error ? error.message : "Unknown error"}`
      );
    }
  };

  const deleteProject = trpc.portfolio.deleteProject.useMutation({
    onSuccess: () => {
      toast.success("Project deleted");
      setDeleteTarget(null);
      void refetchProjects();
    },
    onError: error => toast.error(getFriendlyErrorMessage(error, "Could not delete project.")),
  });

  const submitProject = (overrideStatus?: ProjectStatus) => {
    const generatedSlug = projectTitle
      .trim()
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const slug = projectSlug.trim() || generatedSlug || `project-${Date.now()}`;
    if (!projectTitle.trim() || !projectSummary.trim() || !projectTech.trim()) {
      toast.error("Complete Title, Description, and Technologies before saving.");
      return;
    }
    upsertProject.mutate({
      id: projectId,
      title: projectTitle.trim(),
      slug,
      summary: projectSummary.trim(),
      category: projectCategory,
      status: overrideStatus ?? projectStatus,
      imageUrl: projectImageUrl,
      technologies: projectTech,
      liveUrl: projectLiveUrl,
      githubUrl: projectGithubUrl,
      featured: projectFeatured,
      orderIndex: projectOrderIndex,
      problem: projectProblem,
      architecture: projectArch,
      impact: projectImpact,
    });
  };

  return (
    <div className="backup-page space-y-4">
      {projectView === "form" ? (
        <form
          onSubmit={e => {
            e.preventDefault();
            submitProject();
          }}
          className="space-y-4"
        >
          {/* Top Action Header */}
          <div className="space-y-3">
            <div>
              <button
                type="button"
                onClick={() => void cancelProjectForm()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-surface)] px-3 py-1.5 text-[0.8125rem] font-medium text-[var(--backup-text)] transition-colors hover:bg-[var(--backup-soft)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Projects</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-[1.5rem] font-bold leading-[1.8rem] tracking-[-0.025em] text-[var(--backup-text)]">
                    {projectId ? "Edit Project" : "Add New Project"}
                  </h2>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.72rem] font-semibold ${
                      projectStatus === "Published"
                        ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                        : "border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-muted)]"
                    }`}
                  >
                    {projectStatus}
                  </span>
                </div>
                <p className="mt-1 text-[0.8125rem] leading-[1.25rem] text-[var(--backup-muted)]">
                  {projectId
                    ? "Update project details, case study sections, and preview your changes."
                    : "Create a new project for your portfolio."}
                </p>
              </div>
            </div>
          </div>

          {/* 2-Column Editor Layout */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* LEFT COLUMN: Main Project Info + Case Study */}
            <div className="space-y-4 lg:col-span-7 xl:col-span-8">
              <section className="backup-panel p-5 space-y-4">
                <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Project Information</h3>

                <div className="space-y-1.5">
                  <Label htmlFor="project-title" className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                    Project Title <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="project-title"
                    value={projectTitle}
                    onChange={e => setProjectTitle(e.target.value)}
                    placeholder="Enter project title"
                    maxLength={255}
                    className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="project-summary" className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                      Description <span className="text-destructive">*</span>
                    </Label>
                    <span className="text-[0.72rem] text-[var(--backup-muted)]">
                      {projectSummary.length} / 500
                    </span>
                  </div>
                  <Textarea
                    id="project-summary"
                    value={projectSummary}
                    onChange={e => setProjectSummary(e.target.value)}
                    placeholder="Write a short description of the project..."
                    maxLength={500}
                    rows={3}
                    className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)] resize-none"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="project-technologies" className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                    Technologies <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="project-technologies"
                    value={projectTech}
                    onChange={e => setProjectTech(e.target.value)}
                    placeholder="e.g., React, Node.js, PostgreSQL, Docker"
                    className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)]"
                    required
                  />
                  {parsedTechPills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {parsedTechPills.map((tech, idx) => (
                        <span
                          key={idx}
                          className="rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-[0.72rem] font-medium text-[var(--backup-text)]"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Case Study Details */}
              <section className="backup-panel p-5 space-y-4">
                <div>
                  <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Case Study Details</h3>
                  <p className="mt-0.5 text-[0.75rem] text-[var(--backup-muted)]">
                    Optional deep-dive sections displayed inside the project modal.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="project-problem" className="text-[0.78rem] text-[var(--backup-muted)]">
                    Problem (Optional)
                  </Label>
                  <Textarea
                    id="project-problem"
                    value={projectProblem}
                    onChange={e => setProjectProblem(e.target.value)}
                    placeholder="What challenge did this project solve?"
                    rows={3}
                    className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="project-architecture" className="text-[0.78rem] text-[var(--backup-muted)]">
                    Architecture (Optional)
                  </Label>
                  <Textarea
                    id="project-architecture"
                    value={projectArch}
                    onChange={e => setProjectArch(e.target.value)}
                    placeholder="Key architectural decisions, system components, or stack details..."
                    rows={3}
                    className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="project-impact" className="text-[0.78rem] text-[var(--backup-muted)]">
                    Impact &amp; Results (Optional)
                  </Label>
                  <Textarea
                    id="project-impact"
                    value={projectImpact}
                    onChange={e => setProjectImpact(e.target.value)}
                    placeholder="Measurable outcomes, performance improvements, or user adoption..."
                    rows={3}
                    className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)]"
                  />
                </div>
              </section>
            </div>

            {/* RIGHT COLUMN: Project Settings + Cover Image + Live Preview */}
            <div className="space-y-4 lg:col-span-5 xl:col-span-4">
              {/* Project Settings Card */}
              <section className="backup-panel p-4 space-y-3.5">
                <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Project Settings</h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="project-status" className="text-[0.78rem] text-[var(--backup-muted)]">
                      Status
                    </Label>
                    <Select value={projectStatus} onValueChange={(v: ProjectStatus) => setProjectStatus(v)}>
                      <SelectTrigger id="project-status" className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Published">Published</SelectItem>
                        <SelectItem value="Draft">Draft</SelectItem>
                        <SelectItem value="Archived">Archived</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="project-category" className="text-[0.78rem] text-[var(--backup-muted)]">
                      Category <span className="text-destructive">*</span>
                    </Label>
                    <Select value={projectCategory} onValueChange={(v: ProjectCategory) => setProjectCategory(v)}>
                      <SelectTrigger id="project-category" className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DevOps">DevOps</SelectItem>
                        <SelectItem value="IoT">IoT</SelectItem>
                        <SelectItem value="Full Stack">Full Stack</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="project-live-url" className="text-[0.78rem] text-[var(--backup-muted)]">
                    Project URL (Optional)
                  </Label>
                  <Input
                    id="project-live-url"
                    type="url"
                    value={projectLiveUrl}
                    onChange={e => setProjectLiveUrl(e.target.value)}
                    placeholder="https://your-project-link.com"
                    className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="project-github-url" className="text-[0.78rem] text-[var(--backup-muted)]">
                    GitHub URL (Optional)
                  </Label>
                  <Input
                    id="project-github-url"
                    type="url"
                    value={projectGithubUrl}
                    onChange={e => setProjectGithubUrl(e.target.value)}
                    placeholder="https://github.com/..."
                    className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="project-slug" className="text-[0.78rem] text-[var(--backup-muted)]">
                      Slug (Optional)
                    </Label>
                    <Input
                      id="project-slug"
                      value={projectSlug}
                      onChange={e => setProjectSlug(e.target.value)}
                      placeholder="Auto-generated"
                      className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="project-order" className="text-[0.78rem] text-[var(--backup-muted)]">
                      Display Order
                    </Label>
                    <Input
                      id="project-order"
                      type="number"
                      min={0}
                      value={projectOrderIndex}
                      onChange={e => setProjectOrderIndex(Number(e.target.value) || 0)}
                      className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 pt-1 text-[0.8125rem] font-medium text-[var(--backup-text)]">
                  <input
                    type="checkbox"
                    checked={projectFeatured}
                    onChange={e => setProjectFeatured(e.target.checked)}
                    className="backup-checkbox"
                  />
                  <span>Featured project</span>
                </label>
              </section>

              {/* Project Image Card */}
              <section className="backup-panel p-4 space-y-3">
                <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">
                  Project Image <span className="text-[0.75rem] font-normal text-[var(--backup-muted)]">(Optional)</span>
                </h3>

                <MediaUploadInput
                  value={projectImageUrl}
                  onChange={url => {
                    setProjectImageUrl(url);
                    setCoverPreviewError(false);
                  }}
                  folder="projects"
                  accept="image/jpeg,image/png,image/webp"
                  buttonLabel="Upload File"
                  cropImage
                  originalValue={projectOriginalImageUrl}
                  cropAspectRatio={16 / 9}
                  circleCrop={false}
                  cropOutputSizes={[640, 1280, 1920]}
                  cropTitle="Crop & resize project image"
                  cropDescription="Move the image to frame a 16:9 project cover, adjust the zoom, and choose the output resolution."
                  placeholder="Upload or paste image URL..."
                />

                {projectImageUrl.trim() && (
                  <div className="overflow-hidden rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                    {coverPreviewError ? (
                      <div className="flex h-32 flex-col items-center justify-center gap-1.5 px-3 text-center text-[0.78rem] text-[var(--backup-muted)]">
                        <ImageIcon className="h-5 w-5" />
                        <span>Could not load preview. Check the URL or upload another image.</span>
                      </div>
                    ) : (
                      <img
                        src={projectImageUrl}
                        alt="Project preview"
                        className="block h-auto w-full object-contain"
                        onError={() => setCoverPreviewError(true)}
                      />
                    )}
                  </div>
                )}
              </section>

              {/* Live Card Preview */}
              <section className="backup-panel p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Live Preview</h3>
                  <span className="rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-[0.72rem] text-[var(--backup-muted)]">
                    {projectCategory}
                  </span>
                </div>
                <p className="text-[0.85rem] font-semibold text-[var(--backup-text)] line-clamp-1">
                  {projectTitle || "Project Title"}
                </p>
                <p className="text-[0.78rem] leading-relaxed text-[var(--backup-muted)] line-clamp-2">
                  {projectSummary || "Project description will appear here..."}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[0.75rem]">
                  {projectLiveUrl && (
                    <a
                      href={projectLiveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[var(--backup-text)] hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Live URL
                    </a>
                  )}
                  {projectGithubUrl && (
                    <a
                      href={projectGithubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[var(--backup-text)] hover:underline"
                    >
                      <Github className="h-3.5 w-3.5" /> GitHub
                    </a>
                  )}
                </div>
              </section>
            </div>
          </div>

          {/* Bottom Form Action Bar */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="backup-outline-btn"
              disabled={upsertProject.isPending}
              onClick={() => void cancelProjectForm()}
            >
              Cancel
            </Button>
            {projectStatus !== "Draft" && (
              <Button
                type="button"
                variant="outline"
                className="backup-outline-btn"
                disabled={upsertProject.isPending}
                onClick={() => submitProject("Draft")}
              >
                Save Draft
              </Button>
            )}
            <Button
              type="submit"
              className="backup-primary-btn"
              disabled={upsertProject.isPending}
            >
              {upsertProject.isPending
                ? "Saving..."
                : projectId
                  ? "Update Project"
                  : projectStatus === "Published"
                    ? "Publish Project"
                    : projectStatus === "Archived"
                      ? "Save Archived"
                      : "Save Draft"}
            </Button>
          </div>
        </form>
      ) : (
        <>
          {/* HERO HEADER BANNER (Matching Blog Posts) */}
          <div className="backup-hero-header">
            <div className="backup-hero-title">
              <span className="backup-hero-icon">
                <FolderGit2 />
              </span>
              <div className="min-w-0">
                <h2>Projects</h2>
                <p>Manage and update your portfolio projects.</p>
              </div>
            </div>
            <div className="blog-header-actions flex flex-wrap items-center gap-2">
              <Button type="button" className="backup-primary-btn blog-header-add-btn" onClick={startNewProject}>
                <Plus className="h-3.5 w-3.5" />
                <span>Add New Project</span>
              </Button>
            </div>
          </div>

          {/* 4 SEPARATE STAT CARDS */}
          <div className="backup-stats-grid">
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><FolderGit2 /></span>
              <div className="min-w-0">
                <strong>{projectCounts.total}</strong>
                <span>Total Projects</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><Eye /></span>
              <div className="min-w-0">
                <strong>{projectCounts.published}</strong>
                <span>Published</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><Pencil /></span>
              <div className="min-w-0">
                <strong>{projectCounts.drafts}</strong>
                <span>Draft</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><Archive /></span>
              <div className="min-w-0">
                <strong>{projectCounts.archived}</strong>
                <span>Archived</span>
              </div>
            </div>
          </div>

          {/* 2-COLUMN SPLIT LAYOUT (Recent Projects List + Featured Project Preview) */}
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
            {/* LEFT: Projects List Panel */}
            <section className="backup-panel xl:col-span-7 2xl:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--backup-line)] px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                    <FolderGit2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Portfolio Projects</h3>
                    <p className="text-[0.78rem] text-[var(--backup-muted)]">Click any project to edit, or use the quick actions.</p>
                  </div>
                </div>
                {(projectSearch || projectStatusFilter !== "All Status" || projectCategoryFilter !== "All Categories") && (
                  <button
                    type="button"
                    onClick={() => {
                      setProjectSearch("");
                      setProjectStatusFilter("All Status");
                      setProjectCategoryFilter("All Categories");
                      setProjectPage(1);
                    }}
                    className="text-[0.78rem] font-medium text-[var(--backup-muted)] hover:text-[var(--backup-text)] hover:underline"
                  >
                    Reset filters
                  </button>
                )}
              </div>

              {/* Search & Filters */}
              <div className="flex flex-col gap-2 border-b border-[var(--backup-line)] bg-[var(--backup-soft)]/50 p-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative min-w-[180px] flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--backup-muted)]" />
                  <Input
                    value={projectSearch}
                    onChange={e => {
                      setProjectSearch(e.target.value);
                      setProjectPage(1);
                    }}
                    placeholder="Search projects by title, tech, or keyword..."
                    className="h-8 border-[var(--backup-line)] bg-[var(--backup-surface)] pl-8 text-[0.8125rem] text-[var(--backup-text)]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:flex sm:items-center">
                  <Select
                    value={projectStatusFilter}
                    onValueChange={v => {
                      setProjectStatusFilter(v as typeof projectStatusFilter);
                      setProjectPage(1);
                    }}
                  >
                    <SelectTrigger className="h-8 w-full border-[var(--backup-line)] bg-[var(--backup-surface)] text-[0.78rem] sm:w-[115px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All Status">All Status</SelectItem>
                      <SelectItem value="Published">Published</SelectItem>
                      <SelectItem value="Draft">Draft</SelectItem>
                      <SelectItem value="Archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={projectCategoryFilter}
                    onValueChange={v => {
                      setProjectCategoryFilter(v);
                      setProjectPage(1);
                    }}
                  >
                    <SelectTrigger className="h-8 w-full border-[var(--backup-line)] bg-[var(--backup-surface)] text-[0.78rem] sm:w-[135px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All Categories">All Categories</SelectItem>
                      <SelectItem value="DevOps">DevOps</SelectItem>
                      <SelectItem value="IoT">IoT</SelectItem>
                      <SelectItem value="Full Stack">Full Stack</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={projectSort}
                    onValueChange={v => setProjectSort(v as typeof projectSort)}
                  >
                    <SelectTrigger className="h-8 w-full border-[var(--backup-line)] bg-[var(--backup-surface)] text-[0.78rem] sm:w-[120px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Latest First">Latest First</SelectItem>
                      <SelectItem value="Oldest First">Oldest First</SelectItem>
                      <SelectItem value="Title A-Z">Title A-Z</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Project Rows */}
              {paginatedProjects.length === 0 ? (
                <div className="p-10 text-center text-[0.8125rem] text-[var(--backup-muted)]">
                  {projects.length === 0
                    ? "No projects yet. Click \"Add New Project\" to add your first project."
                    : "No projects match your current filters."}
                </div>
              ) : (
                <div className="divide-y divide-[var(--backup-line)]">
                  {paginatedProjects.map(project => {
                    const status = resolveProjectStatus(project);
                    const isPublished = status === "Published";
                    const showImg = Boolean(project.imageUrl && !failedImages[project.id]);
                    const techList = (project.technologies ?? "")
                      .split(",")
                      .map((t: string) => t.trim())
                      .filter(Boolean);

                    return (
                      <div
                        key={project.id}
                        onClick={() => startEditingProject(project)}
                        className="flex cursor-pointer flex-col gap-3 p-3.5 transition-colors hover:bg-[var(--backup-soft)]/70 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3.5">
                          <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                            {showImg ? (
                              <img
                                src={project.imageUrl}
                                alt={project.title}
                                className="h-full w-full object-cover"
                                onError={() => setFailedImages(prev => ({ ...prev, [project.id]: true }))}
                              />
                            ) : (
                              <ImageIcon className="h-4 w-4 text-[var(--backup-muted)]" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-[0.85rem] font-semibold text-[var(--backup-text)]">
                                {project.title}
                              </p>
                              <span
                                className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[0.72rem] font-semibold ${
                                  status === "Published"
                                    ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                                    : "border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-muted)]"
                                }`}
                              >
                                {status}
                              </span>
                              <span className="hidden shrink-0 items-center rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.5 text-[0.72rem] font-medium text-[var(--backup-muted)] sm:inline-flex">
                                {project.category}
                              </span>
                              {project.featured && (
                                <span
                                  className="inline-flex shrink-0 items-center gap-0.5 rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.5 text-[0.7rem] font-medium text-[var(--backup-text)]"
                                  title="Featured project"
                                >
                                  <Star className="h-2.5 w-2.5 fill-current" /> Featured
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.75rem] text-[var(--backup-muted)]">
                              <span>
                                {project.updatedAt ? new Date(project.updatedAt).toLocaleDateString() : "—"}
                              </span>
                              {techList.slice(0, 3).map(tech => (
                                <span
                                  key={tech}
                                  className="rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.2 text-[0.7rem]"
                                >
                                  {tech}
                                </span>
                              ))}
                              {techList.length > 3 && (
                                <span className="text-[0.7rem]">+{techList.length - 3}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* 3 Icon Action Buttons */}
                        <div
                          className="flex shrink-0 items-center justify-end gap-1.5"
                          onClick={e => e.stopPropagation()}
                        >
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                            disabled={!isPublished}
                            title={isPublished ? "Open project on portfolio home page" : "Publish project to open"}
                            onClick={() =>
                              window.open(
                                `/?project=${encodeURIComponent(project.slug)}#projects`,
                                "_blank",
                                "noopener,noreferrer"
                              )
                            }
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                            title="Edit project"
                            onClick={() => startEditingProject(project)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-destructive"
                            title="Delete project"
                            onClick={() => setDeleteTarget(project)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Pagination Footer */}
              {filteredProjects.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--backup-line)] bg-[var(--backup-soft)]/50 px-4 py-2.5 text-[0.75rem] text-[var(--backup-muted)]">
                  <span>
                    Showing {(currentProjectPage - 1) * PROJECTS_PER_PAGE + 1}–
                    {Math.min(currentProjectPage * PROJECTS_PER_PAGE, filteredProjects.length)} of{" "}
                    {filteredProjects.length} projects
                  </span>
                  {totalProjectPages > 1 && (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-7 w-7 border-[var(--backup-line)] bg-[var(--backup-surface)]"
                        disabled={currentProjectPage <= 1}
                        onClick={() => setProjectPage(p => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      {Array.from({ length: totalProjectPages }, (_, idx) => idx + 1).map(page => (
                        <button
                          key={page}
                          type="button"
                          onClick={() => setProjectPage(page)}
                          className={`inline-flex h-7 min-w-7 items-center justify-center rounded-md border px-2 text-[0.75rem] font-medium transition-colors ${
                            page === currentProjectPage
                              ? "border-[var(--backup-primary-bg)] bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                              : "border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-text)] hover:bg-[var(--backup-soft)]"
                          }`}
                        >
                          {page}
                        </button>
                      ))}
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-7 w-7 border-[var(--backup-line)] bg-[var(--backup-surface)]"
                        disabled={currentProjectPage >= totalProjectPages}
                        onClick={() => setProjectPage(p => Math.min(totalProjectPages, p + 1))}
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* RIGHT: Featured Project Preview Panel */}
            <section className="backup-panel flex flex-col xl:col-span-5 2xl:col-span-4">
              <div className="flex items-center gap-2.5 border-b border-[var(--backup-line)] px-4 py-3.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                  <ImageIcon className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Featured Project Preview</h3>
                  <p className="text-[0.78rem] text-[var(--backup-muted)]">Highlighted portfolio card snapshot</p>
                </div>
              </div>

              {featuredProject ? (
                <div className="flex flex-1 flex-col space-y-3.5 p-4">
                  <div className="relative overflow-hidden rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                    {featuredProject.imageUrl && !failedImages[featuredProject.id] ? (
                      <img
                        src={featuredProject.imageUrl}
                        alt={featuredProject.title}
                        className="block h-auto w-full object-contain"
                        onError={() => setFailedImages(prev => ({ ...prev, [featuredProject.id]: true }))}
                      />
                    ) : (
                      <div className="flex aspect-[16/9] w-full items-center justify-center">
                        <FolderGit2 className="h-10 w-10 text-[var(--backup-muted)]/50" />
                      </div>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      className="backup-primary-btn blog-header-add-btn absolute right-2.5 top-2.5 shadow-sm"
                      onClick={() => startEditingProject(featuredProject)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <span className="absolute left-2.5 top-2.5 rounded-md border border-[var(--backup-line)] bg-[var(--backup-surface)]/90 px-2 py-0.5 text-[0.72rem] font-medium text-[var(--backup-text)] backdrop-blur-sm">
                      {featuredProject.category}
                    </span>
                  </div>

                  <div className="flex-1 space-y-2">
                    <h4 className="text-[0.95rem] font-bold leading-snug text-[var(--backup-text)] line-clamp-2">
                      {featuredProject.title}
                    </h4>
                    <p className="text-[0.8rem] leading-relaxed text-[var(--backup-muted)] line-clamp-3">
                      {featuredProject.summary}
                    </p>
                    {featuredProject.technologies && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {featuredProject.technologies
                          .split(",")
                          .map((t: string) => t.trim())
                          .filter(Boolean)
                          .slice(0, 4)
                          .map((tech: string) => (
                            <span
                              key={tech}
                              className="rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-[0.72rem] text-[var(--backup-muted)]"
                            >
                              {tech}
                            </span>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--backup-line)] pt-3 text-[0.75rem] text-[var(--backup-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {featuredProject.updatedAt
                        ? new Date(featuredProject.updatedAt).toLocaleDateString()
                        : "—"}
                    </span>

                    {resolveProjectStatus(featuredProject) === "Published" ? (
                      <a
                        href={`/?project=${encodeURIComponent(featuredProject.slug)}#projects`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[var(--backup-text)] hover:underline"
                      >
                        <span>Open Project</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEditingProject(featuredProject)}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--backup-text)] hover:underline"
                      >
                        <span>Edit Draft</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center p-10 text-center text-[0.78rem] text-[var(--backup-muted)]">
                  <FolderGit2 className="mb-2 h-8 w-8 opacity-40" />
                  <p>Add a project to see its preview here.</p>
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* DELETE CONFIRMATION DIALOG */}
      <Dialog open={deleteTarget !== null} onOpenChange={open => { if (!open) setDeleteTarget(null); }}>
        <DialogContent className="border-border bg-card text-card-foreground sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Project</DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete <strong>{deleteTarget?.title}</strong>? This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteProject.isPending}
              onClick={() => {
                if (deleteTarget) deleteProject.mutate({ id: deleteTarget.id });
              }}
            >
              {deleteProject.isPending ? "Deleting..." : "Delete Project"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
