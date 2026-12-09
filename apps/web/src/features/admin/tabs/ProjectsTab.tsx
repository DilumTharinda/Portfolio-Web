import { useState, useEffect, useRef } from "react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Activity, BriefcaseBusiness, Check, ChevronLeft, ChevronRight, ExternalLink, Eye, FileText, Filter, FolderGit2, FolderPlus, Home as HomeIcon, Image as ImageIcon, ImagePlus, Plus, Pencil, Search, Tag, Trash2, Upload } from "lucide-react";
import { MediaUploadInput } from "@/features/admin/components/MediaUploadInput";

export function ProjectsTab({
  projects,
  refetchProjects,
  isActive,
}: {
  projects: RouterOutputs["portfolio"]["getAdminProjects"];
  refetchProjects: () => unknown;
  isActive: boolean;
}) {
  const [projectView, setProjectView] = useState<"list" | "form">("list");
  const [projectSearch, setProjectSearch] = useState("");
  const [projectStatusFilter, setProjectStatusFilter] = useState("All Status");
  const [projectCategoryFilter, setProjectCategoryFilter] = useState("All Categories");
  const [projectSort, setProjectSort] = useState<"Latest First" | "Oldest First" | "Title A-Z">("Latest First");
  const [projectPage, setProjectPage] = useState(1);
  const [projectsPerPage, setProjectsPerPage] = useState(3);
  const projectsTableScrollRef = useRef<HTMLDivElement | null>(null);

  const projectCounts = {
    total: projects.length,
    published: projects.filter(project => (project.status ?? "Published") === "Published").length,
    drafts: projects.filter(project => project.status === "Draft").length,
    archived: projects.filter(project => project.status === "Archived").length,
  };
  const normalizedProjectSearch = projectSearch.trim().toLowerCase();
  const filteredProjects = projects
    .filter(project => projectStatusFilter === "All Status" || (project.status ?? "Published") === projectStatusFilter)
    .filter(project => projectCategoryFilter === "All Categories" || project.category === projectCategoryFilter)
    .filter(project => !normalizedProjectSearch || [
      project.title,
      project.summary,
      project.category,
      project.technologies,
    ].some(value => value?.toLowerCase().includes(normalizedProjectSearch)))
    .sort((a, b) => {
      if (projectSort === "Title A-Z") return a.title.localeCompare(b.title);
      const aDate = new Date(a.updatedAt ?? a.createdAt ?? 0).getTime() || 0;
      const bDate = new Date(b.updatedAt ?? b.createdAt ?? 0).getTime() || 0;
      return projectSort === "Latest First" ? bDate - aDate : aDate - bDate;
    });
  const totalProjectPages = Math.max(1, Math.ceil(filteredProjects.length / projectsPerPage));
  const currentProjectPage = Math.min(projectPage, totalProjectPages);
  const paginatedProjects = filteredProjects.slice((currentProjectPage - 1) * projectsPerPage, currentProjectPage * projectsPerPage);

  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!isActive || projectView !== "list") return;
    const mobileQuery = window.matchMedia("(max-width: 767px)");
    const tableScroll = projectsTableScrollRef.current;

    const updatePageSize = () => {
      if (mobileQuery.matches) {
        setProjectsPerPage(current => (current === 6 ? current : 6));
        return;
      }
      if (!tableScroll || tableScroll.clientHeight === 0) return;
      const tableHeader = tableScroll.querySelector("thead");
      const headerHeight = tableHeader?.getBoundingClientRect().height ?? 36;
      const availableHeight = tableScroll.clientHeight - headerHeight;
      const nextPageSize = Math.max(1, Math.floor(availableHeight / 72));
      setProjectsPerPage(current => (current === nextPageSize ? current : nextPageSize));
    };

    updatePageSize();
    mobileQuery.addEventListener("change", updatePageSize);
    const observer = tableScroll ? new ResizeObserver(updatePageSize) : null;
    if (observer && tableScroll) observer.observe(tableScroll);
    return () => {
      mobileQuery.removeEventListener("change", updatePageSize);
      observer?.disconnect();
    };
  }, [isActive, projectView]);

  useEffect(() => {
    if (projectPage > totalProjectPages) setProjectPage(totalProjectPages);
  }, [projectPage, totalProjectPages]);

  // Project form state
  const [projectId, setProjectId] = useState<number | undefined>();
  const [projectTitle, setProjectTitle] = useState("");
  const [projectSlug, setProjectSlug] = useState("");
  const [projectSummary, setProjectSummary] = useState("");
  const [projectCategory, setProjectCategory] = useState<"DevOps" | "IoT" | "Full Stack">("DevOps");
  const [projectStatus, setProjectStatus] = useState<"Draft" | "Published" | "Archived">("Draft");
  const [projectImageUrl, setProjectImageUrl] = useState("");
  const [projectOriginalImageUrl, setProjectOriginalImageUrl] = useState("");
  const [projectTech, setProjectTech] = useState("");
  const [projectLiveUrl, setProjectLiveUrl] = useState("");
  const [projectGithubUrl, setProjectGithubUrl] = useState("");
  const [projectFeatured, setProjectFeatured] = useState(false);
  const [projectOrderIndex, setProjectOrderIndex] = useState(0);
  const [projectProblem, setProjectProblem] = useState("");
  const [projectArch, setProjectArch] = useState("");
  const [projectImpact, setProjectImpact] = useState("");

  const resetProjectForm = () => {
    setProjectId(undefined);
    setProjectTitle("");
    setProjectSlug("");
    setProjectSummary("");
    setProjectCategory("DevOps");
    setProjectStatus("Draft");
    setProjectImageUrl("");
    setProjectOriginalImageUrl("");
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

  const startEditingProject = (project: (typeof projects)[number]) => {
    setProjectId(project.id);
    setProjectTitle(project.title);
    setProjectSlug(project.slug);
    setProjectSummary(project.summary);
    setProjectCategory(project.category as "DevOps" | "IoT" | "Full Stack");
    setProjectStatus((project.status ?? "Published") as "Draft" | "Published" | "Archived");
    setProjectImageUrl(project.imageUrl);
    setProjectOriginalImageUrl(project.imageUrl);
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
        toast.warning("Project saved, but Cloudinary could not delete the previous image.");
      } else {
        toast.success("Project saved successfully");
      }
      void refetchProjects();
      resetProjectForm();
      setProjectView("list");
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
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
        throw new Error("Cloudinary could not delete the unsaved image.");
      }
    } catch (error) {
      toast.error(`Could not remove the unsaved project image: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  };

  const deleteProject = trpc.portfolio.deleteProject.useMutation({
    onSuccess: () => {
      toast.success("Project deleted");
      void refetchProjects();
    },
    onError: error => toast.error(`Error deleting project: ${error.message}`),
  });

  return (
    <>
    {projectView === "list" ? (
      <>
        <div className="projects-breadcrumb">
          <HomeIcon />
          <ChevronRight />
          <span>Projects</span>
        </div>
        <div className="projects-page-heading">
          <div className="projects-heading-title">
            <span className="projects-heading-icon"><FolderGit2 /></span>
            <div><h1>Projects</h1><p>Manage and update your portfolio projects.</p></div>
          </div>
          <Button type="button" className="projects-primary-button" onClick={startNewProject}><Plus /> Add New Project</Button>
        </div>

        <div className="projects-stats-grid">
          <div className="projects-stat-card"><span><FolderGit2 /></span><strong>{projectCounts.total}</strong><small>Total Projects</small></div>
          <div className="projects-stat-card"><span><Check /></span><strong>{projectCounts.published}</strong><small>Published</small></div>
          <div className="projects-stat-card"><span><Pencil /></span><strong>{projectCounts.drafts}</strong><small>Drafts</small></div>
          <div className="projects-stat-card"><span><BriefcaseBusiness /></span><strong>{projectCounts.archived}</strong><small>Archived</small></div>
        </div>

        <div className="projects-toolbar">
          <div className="projects-search">
            <Search />
            <Input value={projectSearch} onChange={event => { setProjectSearch(event.target.value); setProjectPage(1); }} placeholder="Search projects by title, technology, or keyword..." aria-label="Search projects" />
          </div>
          <label className="projects-filter"><Filter /><Select value={projectStatusFilter} onValueChange={value => { setProjectStatusFilter(value); setProjectPage(1); }}>
            <SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger><SelectContent>
              <SelectItem value="All Status">All Status</SelectItem><SelectItem value="Published">Published</SelectItem><SelectItem value="Draft">Draft</SelectItem><SelectItem value="Archived">Archived</SelectItem>
            </SelectContent>
          </Select></label>
          <label className="projects-filter"><Tag /><Select value={projectCategoryFilter} onValueChange={value => { setProjectCategoryFilter(value); setProjectPage(1); }}>
            <SelectTrigger aria-label="Filter by category"><SelectValue /></SelectTrigger><SelectContent>
              <SelectItem value="All Categories">All Categories</SelectItem><SelectItem value="DevOps">DevOps</SelectItem><SelectItem value="IoT">IoT</SelectItem><SelectItem value="Full Stack">Full Stack</SelectItem>
            </SelectContent>
          </Select></label>
          <label className="projects-filter projects-sort"><Activity /><Select value={projectSort} onValueChange={value => setProjectSort(value as typeof projectSort)}>
            <SelectTrigger aria-label="Sort projects"><SelectValue /></SelectTrigger><SelectContent>
              <SelectItem value="Latest First">Latest First</SelectItem><SelectItem value="Oldest First">Oldest First</SelectItem><SelectItem value="Title A-Z">Title A-Z</SelectItem>
            </SelectContent>
          </Select></label>
        </div>

        <div className="projects-table-panel">
          <div ref={projectsTableScrollRef} className="projects-table-scroll hidden md:block">
            <table className="projects-table">
              <thead><tr><th>#</th><th>Project</th><th>Category</th><th>Technologies</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead>
              <tbody>
                {paginatedProjects.map((project, index) => {
                  const technologies = (project.technologies ?? "").split(",").map((value: string) => value.trim()).filter(Boolean);
                  const status = project.status ?? "Published";
                  const isPublished = status === "Published";
                  const showImage = Boolean(project.imageUrl) && !failedImages[project.id];
                  const openOnHome = () => {
                    window.open(`/?project=${encodeURIComponent(project.slug)}#projects`, "_blank", "noopener,noreferrer");
                  };
                  return (
                    <tr key={project.id}>
                      <td className="projects-row-number">{(currentProjectPage - 1) * projectsPerPage + index + 1}</td>
                      <td><div className="projects-table-project">
                        <span className="projects-row-image">
                          {showImage ? (
                            <img
                              src={project.imageUrl}
                              alt=""
                              onError={() => setFailedImages(prev => ({ ...prev, [project.id]: true }))}
                            />
                          ) : (
                            <ImageIcon />
                          )}
                        </span>
                        <span className="projects-project-copy"><strong>{project.title}</strong><small>{project.summary || "No description provided."}</small></span>
                      </div></td>
                      <td><span className="projects-category-pill"><Tag />{project.category}</span></td>
                      <td><div className="projects-tech-list">{technologies.slice(0, 3).map((technology: string) => <span key={technology}>{technology}</span>)}{technologies.length > 3 && <span>+{technologies.length - 3}</span>}{!technologies.length && <span className="projects-empty-value">—</span>}</div></td>
                      <td><span className={`projects-status-pill projects-status-${status.toLowerCase()}`}>{status === "Published" && <Check />}{status}</span></td>
                      <td>{project.updatedAt ? new Date(project.updatedAt).toLocaleDateString() : "—"}</td>
                      <td><div className="projects-row-actions">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label={`Open ${project.title} on home page`}
                          title={isPublished ? "Open project on portfolio home page" : "Publish project to open on home page"}
                          disabled={!isPublished}
                          onClick={openOnHome}
                        ><Eye /></Button>
                        <Button type="button" variant="outline" size="icon" aria-label={`Edit ${project.title}`} title="Edit project" onClick={() => startEditingProject(project)}><Pencil /></Button>
                        <Button type="button" variant="outline" size="icon" aria-label={`Delete ${project.title}`} title="Delete project" onClick={() => {
                          if (window.confirm(`Delete "${project.title}"? This cannot be undone.`)) deleteProject.mutate({ id: project.id });
                        }}><Trash2 /></Button>
                      </div></td>
                    </tr>
                  );
                })}
                {!paginatedProjects.length && <tr><td colSpan={7} className="projects-empty-row">{projects.length ? "No projects match these filters." : "No projects yet. Add your first project to get started."}</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="projects-mobile-list md:hidden">
            {paginatedProjects.map((project, index) => {
              const technologies = (project.technologies ?? "").split(",").map((value: string) => value.trim()).filter(Boolean);
              const status = project.status ?? "Published";
              const isPublished = status === "Published";
              const showImage = Boolean(project.imageUrl) && !failedImages[project.id];
              const rowNumber = (currentProjectPage - 1) * projectsPerPage + index + 1;
              const openOnHome = () => {
                window.open(`/?project=${encodeURIComponent(project.slug)}#projects`, "_blank", "noopener,noreferrer");
              };
              return (
                <article key={project.id} className="projects-mobile-card">
                  <div className="projects-mobile-card-top">
                    <span className="projects-row-image">
                      {showImage ? (
                        <img
                          src={project.imageUrl}
                          alt=""
                          onError={() => setFailedImages(prev => ({ ...prev, [project.id]: true }))}
                        />
                      ) : (
                        <ImageIcon />
                      )}
                    </span>
                    <div className="projects-mobile-copy">
                      <div className="projects-mobile-title-row">
                        <span className="projects-mobile-index">#{rowNumber}</span>
                        <strong>{project.title}</strong>
                      </div>
                      <p>{project.summary || "No description provided."}</p>
                    </div>
                  </div>

                  <div className="projects-mobile-meta">
                    <span className="projects-category-pill"><Tag />{project.category}</span>
                    <span className={`projects-status-pill projects-status-${status.toLowerCase()}`}>{status === "Published" && <Check />}{status}</span>
                    {project.updatedAt && (
                      <span className="projects-mobile-date">{new Date(project.updatedAt).toLocaleDateString()}</span>
                    )}
                  </div>

                  {technologies.length > 0 && (
                    <div className="projects-tech-list">
                      {technologies.slice(0, 4).map((technology: string) => <span key={technology}>{technology}</span>)}
                      {technologies.length > 4 && <span>+{technologies.length - 4}</span>}
                    </div>
                  )}

                  <div className="projects-mobile-actions">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      title={isPublished ? "Open project on portfolio home page" : "Publish project to open on home page"}
                      disabled={!isPublished}
                      onClick={openOnHome}
                    >
                      <Eye /> Open
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => startEditingProject(project)}>
                      <Pencil /> Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="projects-mobile-delete"
                      onClick={() => {
                        if (window.confirm(`Delete "${project.title}"? This cannot be undone.`)) deleteProject.mutate({ id: project.id });
                      }}
                    >
                      <Trash2 /> Delete
                    </Button>
                  </div>
                </article>
              );
            })}
            {!paginatedProjects.length && (
              <div className="projects-mobile-empty">
                {projects.length ? "No projects match these filters." : "No projects yet. Add your first project to get started."}
              </div>
            )}
          </div>
          <div className="projects-table-footer">
            <span>Showing {filteredProjects.length ? (currentProjectPage - 1) * projectsPerPage + 1 : 0}–{Math.min(currentProjectPage * projectsPerPage, filteredProjects.length)} of {filteredProjects.length} projects</span>
            <div className="projects-pagination">
              <Button type="button" variant="outline" size="icon" aria-label="Previous page" disabled={currentProjectPage <= 1} onClick={() => setProjectPage(page => Math.max(1, page - 1))}><ChevronLeft /></Button>
              {Array.from({ length: totalProjectPages }, (_, index) => index + 1).map(page => <Button key={page} type="button" variant="outline" className={page === currentProjectPage ? "is-current" : ""} onClick={() => setProjectPage(page)}>{page}</Button>)}
              <Button type="button" variant="outline" size="icon" aria-label="Next page" disabled={currentProjectPage >= totalProjectPages} onClick={() => setProjectPage(page => Math.min(totalProjectPages, page + 1))}><ChevronRight /></Button>
            </div>
          </div>
        </div>
      </>
    ) : (
      <>
        <div className="projects-breadcrumb">
          <button type="button" onClick={() => setProjectView("list")}><HomeIcon /><span>Projects</span></button>
          <ChevronRight /><span>{projectId ? "Edit Project" : "Add New Project"}</span>
        </div>
        <div className="projects-form-heading">
          <span className="projects-heading-icon"><FolderPlus /></span>
          <div><h1>{projectId ? "Edit Project" : "Add New Project"}</h1><p>{projectId ? "Update project information and preview your changes." : "Create a new project for your portfolio."}</p></div>
        </div>
        <div className="projects-editor-grid">
          <form className="projects-form-panel" onSubmit={event => {
            event.preventDefault();
            const generatedSlug = projectTitle.trim()
              .toLowerCase()
              .normalize("NFKD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-|-$/g, "");
            const slug = projectSlug.trim() || generatedSlug || `project-${Date.now()}`;
            if (!projectTitle.trim() || !projectSummary.trim() || !projectTech.trim()) {
              toast.error("Complete the required project fields before saving.");
              return;
            }
            upsertProject.mutate({
              id: projectId,
              title: projectTitle.trim(),
              slug,
              summary: projectSummary.trim(),
              category: projectCategory,
              status: projectStatus,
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
          }}>
            <div className="projects-form-panel-heading"><FileText /><h2>Project Information</h2></div>
            <div className="projects-form-fields">
              <div className="projects-field"><Label htmlFor="project-title">Project Title *</Label><Input id="project-title" value={projectTitle} onChange={event => setProjectTitle(event.target.value)} placeholder="Enter project title" maxLength={255} required /></div>
              <div className="projects-field"><Label htmlFor="project-category">Category *</Label><Select value={projectCategory} onValueChange={value => setProjectCategory(value as typeof projectCategory)}>
                <SelectTrigger id="project-category"><SelectValue placeholder="Select category" /></SelectTrigger><SelectContent><SelectItem value="DevOps">DevOps</SelectItem><SelectItem value="IoT">IoT</SelectItem><SelectItem value="Full Stack">Full Stack</SelectItem></SelectContent>
              </Select></div>
              <div className="projects-field projects-field-full"><Label htmlFor="project-summary">Description *</Label><Textarea id="project-summary" value={projectSummary} onChange={event => setProjectSummary(event.target.value)} placeholder="Write a short description of the project..." maxLength={500} required /><small className="projects-character-count">{projectSummary.length} / 500</small></div>
              <div className="projects-field projects-field-tech"><Label htmlFor="project-technologies">Technologies *</Label><Input id="project-technologies" value={projectTech} onChange={event => setProjectTech(event.target.value)} placeholder="e.g., React, Node.js, MySQL" required /><small>Enter technologies separated by commas (e.g., React, Express, MongoDB)</small></div>
              <div className="projects-field"><Label htmlFor="project-status">Status *</Label><Select value={projectStatus} onValueChange={value => setProjectStatus(value as typeof projectStatus)}>
                <SelectTrigger id="project-status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Draft">Draft</SelectItem><SelectItem value="Published">Published</SelectItem><SelectItem value="Archived">Archived</SelectItem></SelectContent>
              </Select></div>
              <div className="projects-field projects-field-full"><Label htmlFor="project-live-url">Project URL (Optional)</Label><Input id="project-live-url" type="url" value={projectLiveUrl} onChange={event => setProjectLiveUrl(event.target.value)} placeholder="https://your-project-link.com" /></div>
              <div className="projects-field projects-field-full"><Label>Project Image (Optional)</Label><MediaUploadInput value={projectImageUrl} onChange={setProjectImageUrl} folder="projects" accept="image/jpeg,image/png,image/webp" buttonLabel="Upload project image" dropzone cropImage originalValue={projectOriginalImageUrl} cropAspectRatio={16 / 9} circleCrop={false} cropOutputSizes={[640, 1280, 1920]} /></div>
              <details className="projects-advanced-fields projects-field-full">
                <summary>Additional project details</summary>
                <div className="projects-advanced-grid">
                  <div className="projects-field projects-field-full"><Label htmlFor="project-slug">Project Slug</Label><Input id="project-slug" value={projectSlug} onChange={event => setProjectSlug(event.target.value)} placeholder="Auto-generated from title" /></div>
                  <div className="projects-field projects-field-full"><Label htmlFor="project-github-url">GitHub URL (Optional)</Label><Input id="project-github-url" type="url" value={projectGithubUrl} onChange={event => setProjectGithubUrl(event.target.value)} placeholder="https://github.com/..." /></div>
                  <div className="projects-field projects-field-full"><Label htmlFor="project-problem">Problem (Case Study)</Label><Textarea id="project-problem" value={projectProblem} onChange={event => setProjectProblem(event.target.value)} /></div>
                  <div className="projects-field projects-field-full"><Label htmlFor="project-architecture">Architecture (Case Study)</Label><Textarea id="project-architecture" value={projectArch} onChange={event => setProjectArch(event.target.value)} /></div>
                  <div className="projects-field projects-field-full"><Label htmlFor="project-impact">Impact (Case Study)</Label><Textarea id="project-impact" value={projectImpact} onChange={event => setProjectImpact(event.target.value)} /></div>
                  <label className="projects-featured-toggle"><input type="checkbox" checked={projectFeatured} onChange={event => setProjectFeatured(event.target.checked)} />Featured project</label>
                </div>
              </details>
            </div>
            <div className="projects-form-actions">
              <Button type="button" variant="outline" onClick={() => void cancelProjectForm()}>Cancel</Button>
              <Button type="submit" className="projects-primary-button" disabled={upsertProject.isPending}><Upload />{upsertProject.isPending ? "Saving..." : "Save Project"}</Button>
            </div>
          </form>
          <aside className="projects-preview-panel">
            <div className="projects-preview-heading"><Eye /><div><h2>Project Preview</h2><p>A live preview of how your project will look.</p></div></div>
            <div className="projects-preview-content">
              <div className="projects-preview-image">{projectImageUrl ? <img src={projectImageUrl} alt="Project preview" /> : <ImagePlus />}</div>
              <h3>{projectTitle || "Project Title"}</h3>
              <div className="projects-preview-meta"><span><Tag />{projectCategory || "Category"}</span><span className={`projects-status-pill projects-status-${projectStatus.toLowerCase()}`}>{projectStatus}</span></div>
              <p className="projects-preview-description">{projectSummary || "Project description will appear here..."}</p>
              <div className="projects-preview-tech">{(projectTech ? projectTech.split(",").map(value => value.trim()).filter(Boolean) : ["Tech 1", "Tech 2", "Tech 3"]).slice(0, 5).map((technology, index) => <span key={`${technology}-${index}`}>{technology}</span>)}</div>
              <a className="projects-preview-link" href={projectLiveUrl || projectGithubUrl || undefined} target="_blank" rel="noreferrer" aria-disabled={!projectLiveUrl && !projectGithubUrl} onClick={event => { if (!projectLiveUrl && !projectGithubUrl) event.preventDefault(); }}><ExternalLink />View Project</a>
            </div>
          </aside>
        </div>
      </>
    )}
    </>
  );
}
