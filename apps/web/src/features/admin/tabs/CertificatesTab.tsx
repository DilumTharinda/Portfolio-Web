import { useMemo, useState } from "react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { BLOG_CATEGORIES, normalizeBlogCategory, type BlogCategory } from "@shared/const";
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
import { MediaUploadInput } from "@/features/admin/components/MediaUploadInput";
import { toast } from "sonner";
import { getFriendlyErrorMessage } from "@/lib/friendlyError";
import { clearFormDraft, readFormDraft, useFormDraftAutosave } from "../hooks/useFormDraft";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";

type AdminCertificate = RouterOutputs["portfolio"]["getCertificates"][number];

const CERTS_PER_PAGE = 6;

function isPdfUrl(url?: string | null) {
  if (!url) return false;
  const clean = url.split("?")[0].toLowerCase();
  return clean.endsWith(".pdf");
}

function getCertificatePreviewSrc(url: string) {
  if (!isPdfUrl(url)) return url;
  if (url.startsWith("/media/")) {
    return url.includes("?") ? `${url}&preview=1` : `${url}?preview=1`;
  }
  return url;
}

function toDateInputValue(value?: string | null): string {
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

function formatDisplayDate(value?: string | null): string {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
  }
  return value;
}

function isExpired(expiryDate?: string | null): boolean {
  if (!expiryDate) return false;
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getTime() < Date.now();
}

export function CertificatesTab({
  certificates,
  refetchCertificates,
}: {
  certificates: RouterOutputs["portfolio"]["getCertificates"];
  refetchCertificates: () => unknown;
}) {
  const [savedDraft] = useState(() =>
    readFormDraft<{
      certId?: number;
      certTitle: string;
      certIssuer: string;
      certIssueDate: string;
      certExpiryDate: string;
      certCredentialId: string;
      certVerificationUrl: string;
      certBadgeUrl: string;
      certOriginalBadgeUrl: string;
      certCategory: BlogCategory;
      certOrderIndex: number;
    }>("certificate-form")
  );

  const [certView, setCertView] = useState<"list" | "form">(() =>
    savedDraft ? "form" : "list"
  );
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("All Categories");
  const [sortBy, setSortBy] = useState<"Latest Issued" | "Oldest Issued" | "Title A-Z">("Latest Issued");
  const [certPage, setCertPage] = useState(1);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [previewError, setPreviewError] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminCertificate | null>(null);

  // Form state (auto-restores unsaved draft on refresh)
  const [certId, setCertId] = useState<number | undefined>(() => savedDraft?.certId);
  const [certTitle, setCertTitle] = useState(() => savedDraft?.certTitle ?? "");
  const [certIssuer, setCertIssuer] = useState(() => savedDraft?.certIssuer ?? "");
  const [certIssueDate, setCertIssueDate] = useState(() => savedDraft?.certIssueDate ?? "");
  const [certExpiryDate, setCertExpiryDate] = useState(() => savedDraft?.certExpiryDate ?? "");
  const [certCredentialId, setCertCredentialId] = useState(() => savedDraft?.certCredentialId ?? "");
  const [certVerificationUrl, setCertVerificationUrl] = useState(() => savedDraft?.certVerificationUrl ?? "");
  const [certBadgeUrl, setCertBadgeUrl] = useState(() => savedDraft?.certBadgeUrl ?? "");
  const [certOriginalBadgeUrl, setCertOriginalBadgeUrl] = useState(() => savedDraft?.certOriginalBadgeUrl ?? "");
  const [certCategory, setCertCategory] = useState<BlogCategory>(
    () => savedDraft?.certCategory ?? "DevOps & Cloud"
  );
  const [certOrderIndex, setCertOrderIndex] = useState(() => savedDraft?.certOrderIndex ?? 0);

  useFormDraftAutosave({
    key: "certificate-form",
    enabled: certView === "form",
    hasContent: Boolean(certTitle.trim() || certIssuer.trim() || certBadgeUrl.trim()),
    data: {
      certId,
      certTitle,
      certIssuer,
      certIssueDate,
      certExpiryDate,
      certCredentialId,
      certVerificationUrl,
      certBadgeUrl,
      certOriginalBadgeUrl,
      certCategory,
      certOrderIndex,
    },
  });

  const stats = useMemo(() => {
    const active = certificates.filter(c => !isExpired(c.expiryDate)).length;
    const withExpiry = certificates.filter(c => Boolean(c.expiryDate)).length;
    const verified = certificates.filter(c => Boolean(c.verificationUrl)).length;
    return { total: certificates.length, active, withExpiry, verified };
  }, [certificates]);

  const filteredCerts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return certificates
      .filter(c => categoryFilter === "All Categories" || normalizeBlogCategory(c.category) === categoryFilter)
      .filter(
        c =>
          !q ||
          [c.title, c.issuer, c.category, c.credentialId].some(v => v?.toLowerCase().includes(q))
      )
      .sort((a, b) => {
        if (sortBy === "Title A-Z") return a.title.localeCompare(b.title);
        const aTime = new Date(a.issueDate || a.createdAt || 0).getTime() || 0;
        const bTime = new Date(b.issueDate || b.createdAt || 0).getTime() || 0;
        return sortBy === "Latest Issued" ? bTime - aTime : aTime - bTime;
      });
  }, [certificates, search, categoryFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredCerts.length / CERTS_PER_PAGE));
  const currentPage = Math.min(certPage, totalPages);
  const paginatedCerts = filteredCerts.slice(
    (currentPage - 1) * CERTS_PER_PAGE,
    currentPage * CERTS_PER_PAGE
  );

  const featuredCert = useMemo(() => {
    return filteredCerts[0] ?? certificates[0] ?? null;
  }, [filteredCerts, certificates]);

  const resetCertForm = () => {
    clearFormDraft("certificate-form");
    setCertId(undefined);
    setCertTitle("");
    setCertIssuer("");
    setCertIssueDate("");
    setCertExpiryDate("");
    setCertCredentialId("");
    setCertVerificationUrl("");
    setCertBadgeUrl("");
    setCertOriginalBadgeUrl("");
    setPreviewError(false);
    setCertCategory("DevOps & Cloud");
    setCertOrderIndex(0);
  };

  const startNewCert = () => {
    resetCertForm();
    setCertOrderIndex(certificates.length);
    setCertView("form");
  };

  const startEditingCert = (c: AdminCertificate) => {
    setCertId(c.id);
    setCertTitle(c.title);
    setCertIssuer(c.issuer ?? "");
    setCertIssueDate(toDateInputValue(c.issueDate));
    setCertExpiryDate(toDateInputValue(c.expiryDate));
    setCertCredentialId(c.credentialId ?? "");
    setCertVerificationUrl(c.verificationUrl ?? "");
    setCertBadgeUrl(c.badgeUrl ?? "");
    setCertOriginalBadgeUrl(c.badgeUrl ?? "");
    setPreviewError(false);
    setCertCategory(normalizeBlogCategory(c.category));
    setCertOrderIndex(c.orderIndex ?? 0);
    setCertView("form");
  };

  const deleteMediaByUrl = trpc.portfolio.deleteMediaByUrl.useMutation();

  const cancelCertForm = async () => {
    const pendingUrl = certBadgeUrl !== certOriginalBadgeUrl ? certBadgeUrl : "";
    resetCertForm();
    setCertView("list");
    if (!pendingUrl) return;
    await deleteMediaByUrl.mutateAsync({ url: pendingUrl }).catch(() => {});
  };

  const upsertCertificate = trpc.portfolio.upsertCertificate.useMutation({
    onSuccess: () => {
      toast.success(certId ? "Certificate updated" : "Certificate saved");
      void refetchCertificates();
      resetCertForm();
      setCertView("list");
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not save certificate.")),
  });

  const deleteCertificate = trpc.portfolio.deleteCertificate.useMutation({
    onSuccess: () => {
      toast.success("Certificate deleted");
      setDeleteTarget(null);
      void refetchCertificates();
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not delete certificate.")),
  });

  const handleSaveCert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!certTitle.trim() || !certIssueDate.trim()) {
      toast.error("Title, Category, and Issue Date are required.");
      return;
    }
    if (!certBadgeUrl.trim()) {
      toast.error("Please upload a certificate file (Image or PDF).");
      return;
    }
    upsertCertificate.mutate({
      id: certId,
      title: certTitle.trim(),
      issuer: certIssuer.trim(),
      issueDate: certIssueDate.trim(),
      expiryDate: certExpiryDate.trim() || null,
      credentialId: certCredentialId.trim() || null,
      verificationUrl: certVerificationUrl.trim() || null,
      badgeUrl: certBadgeUrl.trim(),
      category: certCategory,
      orderIndex: certOrderIndex,
    });
  };

  const renderFileThumb = (url?: string | null, id?: number, alt = "Certificate") => {
    if (!url) {
      return <Award className="h-4 w-4 text-[var(--backup-muted)]" />;
    }
    const isPdf = isPdfUrl(url);
    const canPreviewImg = !isPdf || url.startsWith("/media/");
    if (!canPreviewImg || (typeof id === "number" && failedImages[id])) {
      return (
        <span className="flex flex-col items-center justify-center text-[0.65rem] font-bold tracking-wider text-[var(--backup-text)]">
          <FileText className="h-4 w-4 mb-0.5 text-[var(--backup-muted)]" />
          PDF
        </span>
      );
    }
    return (
      <img
        src={getCertificatePreviewSrc(url)}
        alt={alt}
        className="h-full w-full object-cover"
        onError={() => {
          if (typeof id === "number") {
            setFailedImages(prev => ({ ...prev, [id]: true }));
          }
        }}
      />
    );
  };

  return (
    <div className="backup-page space-y-4">
      {certView === "form" ? (
        <form onSubmit={handleSaveCert} className="space-y-4">
          {/* Top Action Header */}
          <div className="space-y-3">
            <div>
              <button
                type="button"
                onClick={() => void cancelCertForm()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-surface)] px-3 py-1.5 text-[0.8125rem] font-medium text-[var(--backup-text)] transition-colors hover:bg-[var(--backup-soft)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Certificates</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-[1.5rem] font-bold leading-[1.8rem] tracking-[-0.025em] text-[var(--backup-text)]">
                    {certId ? "Edit Certificate" : "Add Certificate"}
                  </h2>
                  <span className="inline-flex items-center rounded-full border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2.5 py-0.5 text-[0.72rem] font-semibold text-[var(--backup-text)]">
                    {certCategory}
                  </span>
                </div>
                <p className="mt-1 text-[0.8125rem] leading-[1.25rem] text-[var(--backup-muted)]">
                  Upload your certificate image or PDF and fill in credential details.
                </p>
              </div>
            </div>
          </div>

          {/* 2-Column Editor Layout */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* LEFT COLUMN: Certificate Information */}
            <section className="backup-panel p-5 space-y-4 lg:col-span-7 xl:col-span-8">
              <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Certificate Information</h3>

              <div className="space-y-1.5">
                <Label htmlFor="cert-title" className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                  Certificate Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="cert-title"
                  value={certTitle}
                  onChange={e => setCertTitle(e.target.value)}
                  placeholder="e.g., AWS Certified Solutions Architect"
                  maxLength={255}
                  className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cert-issuer" className="text-[0.78rem] text-[var(--backup-muted)]">
                    Issuer (Optional)
                  </Label>
                  <Input
                    id="cert-issuer"
                    value={certIssuer}
                    onChange={e => setCertIssuer(e.target.value)}
                    placeholder="e.g., AWS, Linux Foundation, Coursera"
                    maxLength={255}
                    className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cert-credential-id" className="text-[0.78rem] text-[var(--backup-muted)]">
                    Credential ID (Optional)
                  </Label>
                  <Input
                    id="cert-credential-id"
                    value={certCredentialId}
                    onChange={e => setCertCredentialId(e.target.value)}
                    placeholder="e.g., AWS-123456"
                    maxLength={255}
                    className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cert-verify-url" className="text-[0.78rem] text-[var(--backup-muted)]">
                  Verification URL (Optional)
                </Label>
                <Input
                  id="cert-verify-url"
                  type="url"
                  value={certVerificationUrl}
                  onChange={e => setCertVerificationUrl(e.target.value)}
                  placeholder="https://www.credly.com/badges/..."
                  className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)]"
                />
              </div>

              {/* Mandatory Certificate File Upload + Preview */}
              <div className="space-y-2 border-t border-[var(--backup-line)] pt-4">
                <Label className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                  Certificate File (Image or PDF) <span className="text-destructive">*</span>
                </Label>
                <p className="text-[0.75rem] text-[var(--backup-muted)]">
                  Upload a certificate image (JPG, PNG, WebP) or PDF document.
                </p>
                <MediaUploadInput
                  value={certBadgeUrl}
                  onChange={url => {
                    setCertBadgeUrl(url);
                    setPreviewError(false);
                  }}
                  folder="certificates"
                  accept="image/*,application/pdf"
                  buttonLabel="Upload File"
                  placeholder="Upload image or PDF certificate..."
                />

                {certBadgeUrl.trim() && (
                  <div className="mt-2 overflow-hidden rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                    {(!isPdfUrl(certBadgeUrl) || certBadgeUrl.startsWith("/media/")) && !previewError ? (
                      <div>
                        <img
                          src={getCertificatePreviewSrc(certBadgeUrl)}
                          alt={certTitle || "Certificate preview"}
                          className="block h-auto w-full bg-white object-contain"
                          onError={() => setPreviewError(true)}
                        />
                        {isPdfUrl(certBadgeUrl) && (
                          <div className="flex items-center justify-between gap-2 border-t border-[var(--backup-line)] bg-[var(--backup-surface)] px-3 py-2">
                            <span className="inline-flex items-center gap-1.5 text-[0.75rem] font-medium text-[var(--backup-muted)]">
                              <FileText className="h-3.5 w-3.5" />
                              PDF Certificate Preview
                            </span>
                            <a
                              href={certBadgeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2.5 text-[0.75rem] font-medium text-[var(--backup-text)] hover:bg-[var(--backup-surface)]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Open Full PDF</span>
                            </a>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3 p-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-text)]">
                            <FileText className="h-5 w-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[0.8125rem] font-semibold text-[var(--backup-text)]">
                              {isPdfUrl(certBadgeUrl) ? "PDF Certificate Attached" : "Certificate File Attached"}
                            </p>
                            <p className="truncate text-[0.72rem] text-[var(--backup-muted)]">
                              {certBadgeUrl}
                            </p>
                          </div>
                        </div>
                        <a
                          href={certBadgeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[var(--backup-line)] bg-[var(--backup-surface)] px-2.5 text-[0.75rem] font-medium text-[var(--backup-text)] hover:bg-[var(--backup-soft)]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* RIGHT COLUMN: Certificate Settings & Dates */}
            <div className="space-y-4 lg:col-span-5 xl:col-span-4">
              <section className="backup-panel p-4 space-y-3.5">
                <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Certificate Settings</h3>

                <div className="space-y-1.5">
                  <Label htmlFor="cert-category" className="text-[0.78rem] text-[var(--backup-muted)]">
                    Category <span className="text-destructive">*</span>
                  </Label>
                  <Select value={certCategory} onValueChange={(v: BlogCategory) => setCertCategory(v)}>
                    <SelectTrigger id="cert-category" className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BLOG_CATEGORIES.map(cat => (
                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cert-issue-date" className="text-[0.78rem] text-[var(--backup-muted)]">
                    Issue Date <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="cert-issue-date"
                    type="date"
                    value={certIssueDate}
                    onChange={e => setCertIssueDate(e.target.value)}
                    className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="cert-expiry-date" className="text-[0.78rem] text-[var(--backup-muted)]">
                      Expiry Date (Optional)
                    </Label>
                    {certExpiryDate && (
                      <button
                        type="button"
                        onClick={() => setCertExpiryDate("")}
                        className="text-[0.72rem] text-[var(--backup-muted)] hover:text-[var(--backup-text)] hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <Input
                    id="cert-expiry-date"
                    type="date"
                    value={certExpiryDate}
                    onChange={e => setCertExpiryDate(e.target.value)}
                    className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cert-order" className="text-[0.78rem] text-[var(--backup-muted)]">
                    Display Order
                  </Label>
                  <Input
                    id="cert-order"
                    type="number"
                    min={0}
                    value={certOrderIndex}
                    onChange={e => setCertOrderIndex(Number(e.target.value) || 0)}
                    className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                  />
                </div>
              </section>

              {/* Live Summary Card */}
              <section className="backup-panel p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Live Preview</h3>
                  <span className="rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-[0.72rem] text-[var(--backup-muted)]">
                    {certCategory}
                  </span>
                </div>
                <p className="text-[0.85rem] font-semibold text-[var(--backup-text)] line-clamp-2">
                  {certTitle || "Certificate Title"}
                </p>
                {certIssuer && (
                  <p className="text-[0.78rem] text-[var(--backup-muted)]">{certIssuer}</p>
                )}
                <div className="flex flex-wrap items-center gap-3 pt-1 text-[0.75rem] text-[var(--backup-muted)]">
                  <span>Issued: {certIssueDate ? formatDisplayDate(certIssueDate) : "—"}</span>
                  {certExpiryDate && <span>Exp: {formatDisplayDate(certExpiryDate)}</span>}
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
              disabled={upsertCertificate.isPending}
              onClick={() => void cancelCertForm()}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="backup-primary-btn"
              disabled={upsertCertificate.isPending}
            >
              {upsertCertificate.isPending
                ? "Saving..."
                : certId
                  ? "Update Certificate"
                  : "Save Certificate"}
            </Button>
          </div>
        </form>
      ) : (
        <>
          {/* HERO HEADER BANNER */}
          <div className="backup-hero-header">
            <div className="backup-hero-title">
              <span className="backup-hero-icon">
                <Award />
              </span>
              <div className="min-w-0">
                <h2>Certificates</h2>
                <p>Manage and update your portfolio certificates and credentials.</p>
              </div>
            </div>
            <div className="blog-header-actions flex flex-wrap items-center gap-2">
              <Button type="button" className="backup-primary-btn blog-header-add-btn" onClick={startNewCert}>
                <Plus className="h-3.5 w-3.5" />
                <span>Add Certificate</span>
              </Button>
            </div>
          </div>

          {/* 4 SEPARATE STAT CARDS */}
          <div className="backup-stats-grid">
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><Award /></span>
              <div className="min-w-0">
                <strong>{stats.total}</strong>
                <span>Total Certificates</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><CheckCircle2 /></span>
              <div className="min-w-0">
                <strong>{stats.active}</strong>
                <span>Active / Valid</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><Clock /></span>
              <div className="min-w-0">
                <strong>{stats.withExpiry}</strong>
                <span>With Expiry Date</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><ShieldCheck /></span>
              <div className="min-w-0">
                <strong>{stats.verified}</strong>
                <span>Verified Links</span>
              </div>
            </div>
          </div>

          {/* 2-COLUMN SPLIT LAYOUT */}
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
            {/* LEFT: Certificates List Panel */}
            <section className="backup-panel flex flex-col overflow-hidden xl:col-span-7 2xl:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--backup-line)] px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                    <Award className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Credentials &amp; Certificates</h3>
                    <p className="text-[0.78rem] text-[var(--backup-muted)]">Click any certificate to edit, or use the quick actions.</p>
                  </div>
                </div>
                {(search || categoryFilter !== "All Categories") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setCategoryFilter("All Categories");
                      setCertPage(1);
                    }}
                    className="text-[0.78rem] font-medium text-[var(--backup-muted)] hover:text-[var(--backup-text)] hover:underline"
                  >
                    Reset filters
                  </button>
                )}
              </div>

              {/* Search & Filters */}
              <div className="flex flex-col gap-2.5 border-b border-[var(--backup-line)] bg-[var(--backup-soft)]/50 p-3 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--backup-muted)]" />
                  <Input
                    value={search}
                    onChange={e => {
                      setSearch(e.target.value);
                      setCertPage(1);
                    }}
                    placeholder="Search certificates by title, issuer, or ID..."
                    className="h-9 border-[var(--backup-line)] bg-[var(--backup-surface)] pl-8.5 text-[0.8125rem] text-[var(--backup-text)]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
                  <Select
                    value={categoryFilter}
                    onValueChange={v => {
                      setCategoryFilter(v);
                      setCertPage(1);
                    }}
                  >
                    <SelectTrigger className="h-9 w-full border-[var(--backup-line)] bg-[var(--backup-surface)] text-[0.78rem] sm:w-[165px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All Categories">All Categories</SelectItem>
                      {BLOG_CATEGORIES.map(cat => (
                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={sortBy}
                    onValueChange={v => setSortBy(v as typeof sortBy)}
                  >
                    <SelectTrigger className="h-9 w-full border-[var(--backup-line)] bg-[var(--backup-surface)] text-[0.78rem] sm:w-[140px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Latest Issued">Latest Issued</SelectItem>
                      <SelectItem value="Oldest Issued">Oldest Issued</SelectItem>
                      <SelectItem value="Title A-Z">Title A-Z</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Certificate Rows */}
              {paginatedCerts.length === 0 ? (
                <div className="p-10 text-center text-[0.8125rem] text-[var(--backup-muted)]">
                  {certificates.length === 0
                    ? "No certificates yet. Click \"Add Certificate\" to upload your first credential."
                    : "No certificates match your current filters."}
                </div>
              ) : (
                <div className="divide-y divide-[var(--backup-line)]">
                  {paginatedCerts.map(cert => {
                    const expired = isExpired(cert.expiryDate);
                    return (
                      <div
                        key={cert.id}
                        onClick={() => startEditingCert(cert)}
                        className="flex cursor-pointer flex-col gap-3 p-3.5 transition-colors hover:bg-[var(--backup-soft)]/70 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-3.5">
                          <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                            {renderFileThumb(cert.badgeUrl, cert.id, cert.title)}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <p className="min-w-0 max-w-full break-words text-[0.85rem] font-semibold leading-snug text-[var(--backup-text)] sm:truncate">
                                {cert.title}
                              </p>
                              <span className="inline-flex shrink-0 items-center rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.5 text-[0.72rem] font-medium text-[var(--backup-muted)]">
                                {normalizeBlogCategory(cert.category)}
                              </span>
                              {expired && (
                                <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-[0.7rem] font-semibold text-[var(--backup-muted)]">
                                  Expired
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.75rem] text-[var(--backup-muted)]">
                              {cert.issuer && <span className="truncate max-w-full">{cert.issuer}</span>}
                              {cert.issuer && <span aria-hidden="true">·</span>}
                              <span>Issued: {formatDisplayDate(cert.issueDate)}</span>
                              {cert.expiryDate && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Exp: {formatDisplayDate(cert.expiryDate)}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* 3 Icon Action Buttons */}
                        <div
                          className="flex shrink-0 items-center justify-end gap-1.5 border-t border-[var(--backup-line)]/60 pt-2.5 sm:border-t-0 sm:pt-0"
                          onClick={e => e.stopPropagation()}
                        >
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                            disabled={!cert.badgeUrl}
                            title={cert.badgeUrl ? "Open certificate file" : "No file uploaded"}
                            onClick={() => {
                              if (cert.badgeUrl) {
                                window.open(cert.badgeUrl, "_blank", "noopener,noreferrer");
                              }
                            }}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                            title="Edit certificate"
                            onClick={() => startEditingCert(cert)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-destructive"
                            title="Delete certificate"
                            onClick={() => setDeleteTarget(cert)}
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
              {filteredCerts.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--backup-line)] bg-[var(--backup-soft)]/50 px-4 py-2.5 text-[0.75rem] text-[var(--backup-muted)]">
                  <span>
                    Showing {(currentPage - 1) * CERTS_PER_PAGE + 1}–
                    {Math.min(currentPage * CERTS_PER_PAGE, filteredCerts.length)} of{" "}
                    {filteredCerts.length} certificates
                  </span>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-7 w-7 border-[var(--backup-line)] bg-[var(--backup-surface)]"
                        disabled={currentPage <= 1}
                        onClick={() => setCertPage(p => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(page => (
                        <button
                          key={page}
                          type="button"
                          onClick={() => setCertPage(page)}
                          className={`inline-flex h-7 min-w-7 items-center justify-center rounded-md border px-2 text-[0.75rem] font-medium transition-colors ${
                            page === currentPage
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
                        disabled={currentPage >= totalPages}
                        onClick={() => setCertPage(p => Math.min(totalPages, p + 1))}
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* RIGHT: Featured Certificate Preview Panel */}
            <section className="backup-panel flex flex-col overflow-hidden xl:col-span-5 2xl:col-span-4">
              <div className="flex items-center gap-2.5 border-b border-[var(--backup-line)] px-4 py-3.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                  <Award className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Featured Certificate Preview</h3>
                  <p className="text-[0.78rem] text-[var(--backup-muted)]">Latest credential snapshot</p>
                </div>
              </div>

              {featuredCert ? (
                <div className="flex flex-1 flex-col space-y-3.5 p-4">
                  <div className="relative overflow-hidden rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                    {featuredCert.badgeUrl && (!isPdfUrl(featuredCert.badgeUrl) || featuredCert.badgeUrl.startsWith("/media/")) && !failedImages[featuredCert.id] ? (
                      <img
                        src={getCertificatePreviewSrc(featuredCert.badgeUrl)}
                        alt={featuredCert.title}
                        className="block h-auto w-full bg-white object-contain"
                        onError={() => setFailedImages(prev => ({ ...prev, [featuredCert.id]: true }))}
                      />
                    ) : (
                      <div className="flex aspect-[16/9] flex-col items-center justify-center gap-1.5 text-[var(--backup-muted)]">
                        <FileText className="h-9 w-9" />
                        <span className="rounded border border-[var(--backup-line)] bg-[var(--backup-surface)] px-2 py-0.5 text-[0.7rem] font-semibold uppercase tracking-wider text-[var(--backup-text)]">
                          {featuredCert.badgeUrl ? "PDF Certificate" : "No File"}
                        </span>
                      </div>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      className="backup-primary-btn blog-header-add-btn absolute right-2.5 top-2.5 shadow-sm"
                      onClick={() => startEditingCert(featuredCert)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <span className="absolute left-2.5 top-2.5 rounded-md border border-[var(--backup-line)] bg-[var(--backup-surface)]/90 px-2 py-0.5 text-[0.72rem] font-medium text-[var(--backup-text)] backdrop-blur-sm">
                      {normalizeBlogCategory(featuredCert.category)}
                    </span>
                  </div>

                  <div className="flex-1 space-y-1.5">
                    <h4 className="text-[0.95rem] font-bold leading-snug text-[var(--backup-text)] line-clamp-2">
                      {featuredCert.title}
                    </h4>
                    {featuredCert.issuer && (
                      <p className="text-[0.8rem] text-[var(--backup-muted)]">{featuredCert.issuer}</p>
                    )}
                    {featuredCert.credentialId && (
                      <p className="font-mono text-[0.75rem] text-[var(--backup-muted)]">
                        ID: {featuredCert.credentialId}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--backup-line)] pt-3 text-[0.75rem] text-[var(--backup-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDisplayDate(featuredCert.issueDate)}
                    </span>

                    {featuredCert.badgeUrl ? (
                      <a
                        href={featuredCert.badgeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[var(--backup-text)] hover:underline"
                      >
                        <span>View Certificate</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    ) : featuredCert.verificationUrl ? (
                      <a
                        href={featuredCert.verificationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[var(--backup-text)] hover:underline"
                      >
                        <span>Verify</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center p-10 text-center text-[0.78rem] text-[var(--backup-muted)]">
                  <Award className="mb-2 h-8 w-8 opacity-40" />
                  <p>Add a certificate to see its preview here.</p>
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
            <DialogTitle>Delete Certificate</DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete <strong>{deleteTarget?.title}</strong>? The uploaded certificate file will also be removed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteCertificate.isPending}
              onClick={() => {
                if (deleteTarget) deleteCertificate.mutate({ id: deleteTarget.id });
              }}
            >
              {deleteCertificate.isPending ? "Deleting..." : "Delete Certificate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
