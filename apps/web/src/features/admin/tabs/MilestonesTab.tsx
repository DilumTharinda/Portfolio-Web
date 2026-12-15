import { useMemo, useState } from "react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { toast } from "sonner";
import { getFriendlyErrorMessage } from "@/lib/friendlyError";
import { clearFormDraft, readFormDraft, useFormDraftAutosave } from "../hooks/useFormDraft";
import { AdminLoadingState } from "../components/AdminLoadingState";
import {
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  Milestone,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

type AdminExperience = RouterOutputs["portfolio"]["getAdminExperiences"][number];
type ExperienceType = "work" | "education";

function toDateInput(value?: string | null): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed.slice(0, 10);
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return "";
}

function formatYear(value?: string | null): string {
  if (!value) return "";
  const match = String(value).match(/\d{4}/);
  return match ? match[0] : value;
}

export function MilestonesTab() {
  const [savedDraft] = useState(() =>
    readFormDraft<{
      expId?: number;
      expType: ExperienceType;
      expRole: string;
      expOrg: string;
      expStartDate: string;
      expEndDate: string;
      expIsCurrent: boolean;
      expTech: string;
    }>("milestone-form")
  );

  const [expView, setExpView] = useState<"list" | "form">(() =>
    savedDraft ? "form" : "list"
  );

  const [expSearch, setExpSearch] = useState("");
  const [expTypeFilter, setExpTypeFilter] = useState<"all" | ExperienceType>("all");
  const [deleteExpTarget, setDeleteExpTarget] = useState<AdminExperience | null>(null);

  // Minimal Milestone form state (auto-restores unsaved draft on refresh)
  const [expId, setExpId] = useState<number | undefined>(() => savedDraft?.expId);
  const [expType, setExpType] = useState<ExperienceType>(() => savedDraft?.expType ?? "work");
  const [expRole, setExpRole] = useState(() => savedDraft?.expRole ?? "");
  const [expOrg, setExpOrg] = useState(() => savedDraft?.expOrg ?? "");
  const [expStartDate, setExpStartDate] = useState(() => savedDraft?.expStartDate ?? "");
  const [expEndDate, setExpEndDate] = useState(() => savedDraft?.expEndDate ?? "");
  const [expIsCurrent, setExpIsCurrent] = useState(() => savedDraft?.expIsCurrent ?? false);
  const [expTech, setExpTech] = useState(() => savedDraft?.expTech ?? "");

  useFormDraftAutosave({
    key: "milestone-form",
    enabled: expView === "form",
    hasContent: Boolean(expRole.trim() || expOrg.trim() || expTech.trim()),
    data: {
      expId,
      expType,
      expRole,
      expOrg,
      expStartDate,
      expEndDate,
      expIsCurrent,
      expTech,
    },
  });

  const experiencesQuery = trpc.portfolio.getAdminExperiences.useQuery();
  const experiences = useMemo(() => experiencesQuery.data ?? [], [experiencesQuery.data]);

  const upsertExperience = trpc.portfolio.upsertExperience.useMutation({
    onSuccess: () => {
      toast.success(expId ? "Milestone updated" : "Milestone added");
      void experiencesQuery.refetch();
      resetExpForm();
      setExpView("list");
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not save milestone.")),
  });

  const deleteExperience = trpc.portfolio.deleteExperience.useMutation({
    onSuccess: () => {
      toast.success("Milestone deleted");
      setDeleteExpTarget(null);
      void experiencesQuery.refetch();
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not delete milestone.")),
  });

  const resetExpForm = () => {
    clearFormDraft("milestone-form");
    setExpId(undefined);
    setExpType("work");
    setExpRole("");
    setExpOrg("");
    setExpStartDate("");
    setExpEndDate("");
    setExpIsCurrent(false);
    setExpTech("");
  };

  const startNewExp = () => {
    resetExpForm();
    setExpView("form");
  };

  const startEditExp = (item: AdminExperience) => {
    setExpId(item.id);
    setExpType(item.type === "education" ? "education" : "work");
    setExpRole(item.role);
    setExpOrg(item.organization);
    setExpStartDate(toDateInput(item.startDate));
    setExpEndDate(toDateInput(item.endDate));
    setExpIsCurrent(Boolean(item.isCurrent));
    setExpTech(item.technologies ?? "");
    setExpView("form");
  };

  const stats = useMemo(() => {
    const workCount = experiences.filter(e => e.type !== "education").length;
    const eduCount = experiences.filter(e => e.type === "education").length;
    const currentCount = experiences.filter(e => Boolean(e.isCurrent)).length;
    return { total: experiences.length, workCount, eduCount, currentCount };
  }, [experiences]);

  const filteredExperiences = useMemo(() => {
    const q = expSearch.trim().toLowerCase();
    return experiences
      .filter(e => expTypeFilter === "all" || (e.type === "education" ? "education" : "work") === expTypeFilter)
      .filter(
        e =>
          !q ||
          [e.role, e.organization, e.technologies].some(v => v?.toLowerCase().includes(q))
      );
  }, [experiences, expSearch, expTypeFilter]);

  const parsedExpTech = useMemo(() => {
    return expTech
      .split(",")
      .map(t => t.trim())
      .filter(Boolean);
  }, [expTech]);

  const handleSaveExp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expRole.trim() || !expOrg.trim() || !expStartDate.trim()) {
      toast.error("Role/Degree, Organization, and Start Date are required.");
      return;
    }
    upsertExperience.mutate({
      id: expId,
      type: expType,
      role: expRole.trim(),
      organization: expOrg.trim(),
      startDate: expStartDate.trim(),
      endDate: expIsCurrent ? null : expEndDate.trim() || null,
      isCurrent: expIsCurrent,
      summary: "",
      technologies: expTech.trim() || null,
      orderIndex: experiences.length,
    });
  };

  return (
    <div className="backup-page space-y-4">
      {expView === "form" ? (
        <form onSubmit={handleSaveExp} className="space-y-4">
          <div className="space-y-3">
            <div>
              <button
                type="button"
                onClick={() => {
                  resetExpForm();
                  setExpView("list");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-surface)] px-3 py-1.5 text-[0.8125rem] font-medium text-[var(--backup-text)] transition-colors hover:bg-[var(--backup-soft)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Milestones</span>
              </button>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-[1.5rem] font-bold leading-[1.8rem] tracking-[-0.025em] text-[var(--backup-text)]">
                  {expId ? "Edit Milestone" : "Add Milestone"}
                </h2>
                <span className="inline-flex items-center rounded-full border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2.5 py-0.5 text-[0.72rem] font-semibold text-[var(--backup-text)]">
                  {expType === "education" ? "Education" : "Experience"}
                </span>
              </div>
              <p className="mt-1 text-[0.8125rem] leading-[1.25rem] text-[var(--backup-muted)]">
                Keep it concise—only role, organization, years, and key tags appear on your roadmap.
              </p>
            </div>
          </div>

          <section className="backup-panel space-y-4 p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="exp-type" className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                  Type <span className="text-destructive">*</span>
                </Label>
                <Select value={expType} onValueChange={(v: ExperienceType) => setExpType(v)}>
                  <SelectTrigger id="exp-type" className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="work">Experience</SelectItem>
                    <SelectItem value="education">Education</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exp-role" className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                  {expType === "education" ? "Degree / Program" : "Role / Title"} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="exp-role"
                  value={expRole}
                  onChange={e => setExpRole(e.target.value)}
                  placeholder={expType === "education" ? "e.g., B.Sc. Computer Science" : "e.g., Software Engineer"}
                  className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exp-org" className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                  {expType === "education" ? "University / Institute" : "Company / Organization"} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="exp-org"
                  value={expOrg}
                  onChange={e => setExpOrg(e.target.value)}
                  placeholder={expType === "education" ? "e.g., University of Colombo" : "e.g., Acme Cloud"}
                  className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="exp-start" className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                  Start Date <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="exp-start"
                  type="date"
                  value={expStartDate}
                  onChange={e => setExpStartDate(e.target.value)}
                  className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exp-end" className="text-[0.78rem] text-[var(--backup-muted)]">
                  End Date {expIsCurrent ? "(Present)" : "(Optional)"}
                </Label>
                <Input
                  id="exp-end"
                  type="date"
                  value={expIsCurrent ? "" : expEndDate}
                  disabled={expIsCurrent}
                  onChange={e => setExpEndDate(e.target.value)}
                  className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                />
              </div>

              <label className="flex h-9 cursor-pointer items-center gap-2 text-[0.8125rem] font-medium text-[var(--backup-text)]">
                <input
                  type="checkbox"
                  checked={expIsCurrent}
                  onChange={e => {
                    setExpIsCurrent(e.target.checked);
                    if (e.target.checked) setExpEndDate("");
                  }}
                  className="backup-checkbox"
                />
                <span>Currently here (Present)</span>
              </label>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exp-tech" className="text-[0.78rem] text-[var(--backup-muted)]">
                Key Tags (Optional, up to 3 shown on card)
              </Label>
              <Input
                id="exp-tech"
                value={expTech}
                onChange={e => setExpTech(e.target.value)}
                placeholder="e.g., TypeScript, Kubernetes, AWS"
                className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
              />
              {parsedExpTech.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {parsedExpTech.map((tech, idx) => (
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

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="backup-outline-btn"
              disabled={upsertExperience.isPending}
              onClick={() => {
                resetExpForm();
                setExpView("list");
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="backup-primary-btn"
              disabled={upsertExperience.isPending}
            >
              {upsertExperience.isPending
                ? "Saving..."
                : expId
                  ? "Update Milestone"
                  : "Save Milestone"}
            </Button>
          </div>
        </form>
      ) : (
        <>
          {/* HERO HEADER BANNER */}
          <div className="backup-hero-header">
            <div className="backup-hero-title">
              <span className="backup-hero-icon">
                <Milestone />
              </span>
              <div className="min-w-0">
                <h2>Milestones</h2>
                <p>Manage your experience and education roadmap.</p>
              </div>
            </div>
            <div className="blog-header-actions flex flex-wrap items-center gap-2">
              <Button type="button" className="backup-primary-btn blog-header-add-btn" onClick={startNewExp}>
                <Plus className="h-3.5 w-3.5" />
                <span>Add Milestone</span>
              </Button>
            </div>
          </div>

          {/* 4 STAT CARDS */}
          <div className="backup-stats-grid">
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><Milestone /></span>
              <div className="min-w-0">
                <strong>{stats.total}</strong>
                <span>Total Milestones</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><Briefcase /></span>
              <div className="min-w-0">
                <strong>{stats.workCount}</strong>
                <span>Experience</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><GraduationCap /></span>
              <div className="min-w-0">
                <strong>{stats.eduCount}</strong>
                <span>Education</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><CheckCircle2 /></span>
              <div className="min-w-0">
                <strong>{stats.currentCount}</strong>
                <span>Active / Present</span>
              </div>
            </div>
          </div>

          {/* MILESTONES LIST */}
          <section className="backup-panel">
            <div className="flex flex-col gap-2 border-b border-[var(--backup-line)] bg-[var(--backup-soft)]/50 p-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--backup-muted)]" />
                <Input
                  value={expSearch}
                  onChange={e => setExpSearch(e.target.value)}
                  placeholder="Search milestones..."
                  className="h-8 border-[var(--backup-line)] bg-[var(--backup-surface)] pl-8 text-[0.8125rem]"
                />
              </div>
              <Select value={expTypeFilter} onValueChange={(v: "all" | ExperienceType) => setExpTypeFilter(v)}>
                <SelectTrigger className="h-8 w-full border-[var(--backup-line)] bg-[var(--backup-surface)] text-[0.78rem] sm:w-[145px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="work">Experience</SelectItem>
                  <SelectItem value="education">Education</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {experiencesQuery.isLoading ? (
              <AdminLoadingState variant="table" label="milestones" rows={4} />
            ) : filteredExperiences.length === 0 ? (
              <div className="p-10 text-center text-[0.8125rem] text-[var(--backup-muted)]">
                {experiences.length === 0
                  ? "No milestones yet. Click \"Add Milestone\" to add your first entry."
                  : "No milestones match your search."}
              </div>
            ) : (
              <div className="divide-y divide-[var(--backup-line)]">
                {filteredExperiences.map(item => {
                  const isEdu = item.type === "education";
                  const techList = (item.technologies ?? "")
                    .split(",")
                    .map(t => t.trim())
                    .filter(Boolean)
                    .slice(0, 3);
                  return (
                    <div
                      key={item.id}
                      onClick={() => startEditExp(item)}
                      className="flex cursor-pointer flex-col gap-3 p-3.5 transition-colors hover:bg-[var(--backup-soft)]/70 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                          {isEdu ? <GraduationCap className="h-4 w-4" /> : <Briefcase className="h-4 w-4" />}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-[0.85rem] font-semibold text-[var(--backup-text)]">
                              {item.role}
                            </p>
                            <span className="inline-flex shrink-0 items-center rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.5 text-[0.7rem] font-medium text-[var(--backup-muted)]">
                              {isEdu ? "Education" : "Experience"}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.75rem] text-[var(--backup-muted)]">
                            <span>{item.organization}</span>
                            <span>·</span>
                            <span>
                              {formatYear(item.startDate)} – {item.isCurrent ? "Present" : formatYear(item.endDate) || "—"}
                            </span>
                            {techList.map(t => (
                              <span
                                key={t}
                                className="rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.2 text-[0.7rem]"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div
                        className="flex shrink-0 items-center justify-end gap-1.5"
                        onClick={e => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                          title="Edit milestone"
                          onClick={() => startEditExp(item)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-destructive"
                          title="Delete milestone"
                          onClick={() => setDeleteExpTarget(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* DELETE CONFIRMATION */}
      <Dialog open={deleteExpTarget !== null} onOpenChange={open => { if (!open) setDeleteExpTarget(null); }}>
        <DialogContent className="border-border bg-card text-card-foreground sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Milestone</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete <strong>{deleteExpTarget?.role}</strong> at{" "}
              <strong>{deleteExpTarget?.organization}</strong>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteExpTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteExperience.isPending}
              onClick={() => {
                if (deleteExpTarget) deleteExperience.mutate({ id: deleteExpTarget.id });
              }}
            >
              {deleteExperience.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
