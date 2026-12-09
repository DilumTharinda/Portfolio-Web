import { useRef, useState } from "react";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "sonner";
import {
  AlertTriangle,
  Archive,
  Check,
  ChevronDown,
  Clock,
  Cloud,
  Copy,
  Database,
  Download,
  FileJson,
  HardDrive,
  Image as ImageIcon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Upload,
  X,
} from "lucide-react";

type MediaFolder = "profile" | "cv" | "projects" | "certificates" | "blog";
const VALID_FOLDERS = new Set<string>(["profile", "cv", "projects", "certificates", "blog"]);

type ManifestEntry = {
  publicId: string;
  folder: MediaFolder;
  filename: string;
  resourceType: "image" | "raw" | "video";
  bytes: number;
  format?: string;
  url?: string;
};

type ParsedMediaFile = {
  zipPath: string;
  folder: MediaFolder;
  filename: string;
  publicId: string;
  resourceType: "image" | "raw" | "video";
  bytes: Uint8Array;
};

type ParsedBackup = {
  fileName: string;
  kind: "json" | "zip";
  exportedAt: string | null;
  version: string;
  data: {
    profileSettings?: unknown[];
    skills?: unknown[];
    projects?: unknown[];
    certificates?: unknown[];
    blogPosts?: unknown[];
    blogComments?: unknown[];
    contactMessages?: unknown[];
  };
  counts: {
    profileSettings: number;
    skills: number;
    projects: number;
    certificates: number;
    blogPosts: number;
    blogComments: number;
    contactMessages: number;
  };
  mediaFiles: ParsedMediaFile[];
  totalMediaBytes: number;
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val < 10 && idx > 0 ? val.toFixed(1) : Math.round(val)} ${units[idx]}`;
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function inferResourceType(folder: MediaFolder, filename: string): "image" | "raw" | "video" {
  if (folder === "cv") return "raw";
  const lower = filename.toLowerCase();
  if (/\.(mp4|webm|mov|mkv)$/.test(lower)) return "video";
  if (/\.(pdf|txt|doc|docx|json|csv|zip)$/.test(lower)) return "raw";
  return "image";
}

function inferPublicId(filename: string, resourceType: "image" | "raw" | "video"): string {
  if (resourceType === "raw") return filename;
  return filename.replace(/\.[^./]+$/, "");
}

export function DatabaseTab({ onRestored }: { onRestored?: () => void }) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Export options
  const [includeContent, setIncludeContent] = useState(true);
  const [includeMessages, setIncludeMessages] = useState(true);
  const [includeAuditLogs, setIncludeAuditLogs] = useState(false);
  const [exportStatus, setExportStatus] = useState<{ label: string; current: number; total: number } | null>(null);

  // Restore state
  const [parsedBackup, setParsedBackup] = useState<ParsedBackup | null>(null);
  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");
  const [restoreMedia, setRestoreMedia] = useState(true);
  const [overwriteMedia, setOverwriteMedia] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [restoreStatus, setRestoreStatus] = useState<{ label: string; current: number; total: number } | null>(null);
  const [cliOpen, setCliOpen] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);

  const overview = trpc.portfolio.getBackupOverview.useQuery(undefined, { staleTime: 30_000 });
  const downloadBackup = trpc.portfolio.downloadBackup.useMutation();
  const getMediaRestoreSignature = trpc.portfolio.getMediaRestoreSignature.useMutation();
  const restoreBackup = trpc.portfolio.restoreBackup.useMutation();

  const isExporting = downloadBackup.isPending || exportStatus !== null;
  const isRestoring = restoreBackup.isPending || restoreStatus !== null;

  const handleDownloadJson = async () => {
    try {
      const data = await downloadBackup.mutateAsync({
        includeContent,
        includeMessages,
        includeAuditLogs,
        includeMediaManifest: true,
      });
      const fileName = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      triggerBlobDownload(blob, fileName);

      const totalRecords =
        data.profileSettings.length +
        data.skills.length +
        data.projects.length +
        data.certificates.length +
        data.blogPosts.length +
        data.blogComments.length +
        data.contactMessages.length +
        data.auditLogs.length;

      toast.success(`Database backup downloaded: ${fileName} (${totalRecords} records)`);
      void overview.refetch();
    } catch (err) {
      toast.error(`Backup failed: ${err instanceof Error ? err.message : "Unknown error"}`);
    }
  };

  const handleDownloadFullZip = async () => {
    try {
      setExportStatus({ label: "Fetching database & media manifest...", current: 0, total: 1 });
      const data = await downloadBackup.mutateAsync({
        includeContent,
        includeMessages,
        includeAuditLogs,
        includeMediaManifest: true,
      });

      const manifest: ManifestEntry[] = data.mediaManifest ?? [];
      const files: Record<string, Uint8Array> = {
        "database.json": strToU8(JSON.stringify(data, null, 2)),
        "media-manifest.json": strToU8(JSON.stringify(manifest, null, 2)),
      };

      let downloaded = 0;
      let skipped = 0;
      const total = manifest.length;

      for (let i = 0; i < manifest.length; i += 1) {
        const item = manifest[i];
        setExportStatus({
          label: `Downloading media ${i + 1} / ${total}: ${item.filename}`,
          current: i + 1,
          total: Math.max(total, 1),
        });
        try {
          const response = await fetch(item.url || `/media/${item.folder}/${encodeURIComponent(item.filename)}`);
          if (!response.ok) {
            skipped += 1;
            continue;
          }
          const buf = new Uint8Array(await response.arrayBuffer());
          files[`media/${item.folder}/${item.filename}`] = buf;
          downloaded += 1;
        } catch {
          skipped += 1;
        }
      }

      setExportStatus({ label: "Packaging ZIP archive...", current: total, total: Math.max(total, 1) });
      // Store level 0 for binary media (already compressed) so zipping is instant & low memory
      const zipped = zipSync(files, { level: 0 });
      const fileName = `portfolio-full-backup-${new Date().toISOString().slice(0, 10)}.zip`;
      triggerBlobDownload(new Blob([new Uint8Array(zipped)], { type: "application/zip" }), fileName);

      const skippedNote = skipped > 0 ? ` (${skipped} skipped)` : "";
      toast.success(`Full backup downloaded: ${fileName} (${downloaded} media files${skippedNote})`);
      void overview.refetch();
    } catch (err) {
      toast.error(`Full backup failed: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setExportStatus(null);
    }
  };

  const handleSelectFile = async (file: File | null) => {
    if (!file) return;
    try {
      const isZip = file.name.toLowerCase().endsWith(".zip") || file.type.includes("zip");
      let rawJson: Record<string, unknown>;
      const mediaFiles: ParsedMediaFile[] = [];

      if (isZip) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const entries = unzipSync(bytes);
        const dbEntry = entries["database.json"] ?? entries["backup.json"];
        if (!dbEntry) {
          throw new Error("ZIP archive does not contain database.json");
        }
        rawJson = JSON.parse(strFromU8(dbEntry)) as Record<string, unknown>;

        const manifestEntry = entries["media-manifest.json"];
        const manifestByPath = new Map<string, ManifestEntry>();
        if (manifestEntry) {
          try {
            const list = JSON.parse(strFromU8(manifestEntry)) as ManifestEntry[];
            for (const item of list) {
              manifestByPath.set(`media/${item.folder}/${item.filename}`, item);
            }
          } catch {
            // Fall back to inferring metadata from folder/filename
          }
        }

        for (const [entryPath, content] of Object.entries(entries)) {
          if (!entryPath.startsWith("media/") || entryPath.endsWith("/") || content.byteLength === 0) continue;
          const parts = entryPath.split("/");
          if (parts.length < 3) continue;
          const folderCandidate = parts[1];
          if (!VALID_FOLDERS.has(folderCandidate)) continue;
          const folder = folderCandidate as MediaFolder;
          const filename = parts.slice(2).join("/");
          const manifestItem = manifestByPath.get(entryPath);
          const resourceType = manifestItem?.resourceType ?? inferResourceType(folder, filename);
          const publicId = manifestItem?.publicId ?? inferPublicId(filename, resourceType);
          mediaFiles.push({
            zipPath: entryPath,
            folder,
            filename,
            publicId,
            resourceType,
            bytes: content,
          });
        }
      } else {
        const text = await file.text();
        rawJson = JSON.parse(text) as Record<string, unknown>;
      }

      const arr = (key: string) => (Array.isArray(rawJson[key]) ? (rawJson[key] as unknown[]) : undefined);
      const data = {
        profileSettings: arr("profileSettings"),
        skills: arr("skills"),
        projects: arr("projects"),
        certificates: arr("certificates"),
        blogPosts: arr("blogPosts"),
        blogComments: arr("blogComments"),
        contactMessages: arr("contactMessages"),
      };

      const counts = {
        profileSettings: data.profileSettings?.length ?? 0,
        skills: data.skills?.length ?? 0,
        projects: data.projects?.length ?? 0,
        certificates: data.certificates?.length ?? 0,
        blogPosts: data.blogPosts?.length ?? 0,
        blogComments: data.blogComments?.length ?? 0,
        contactMessages: data.contactMessages?.length ?? 0,
      };

      const totalDb = Object.values(counts).reduce((a, b) => a + b, 0);
      if (totalDb === 0 && mediaFiles.length === 0) {
        throw new Error("Backup file contains no recognizable portfolio records or media files.");
      }

      setParsedBackup({
        fileName: file.name,
        kind: isZip ? "zip" : "json",
        exportedAt: typeof rawJson.exportedAt === "string" ? rawJson.exportedAt : null,
        version: typeof rawJson.version === "string" ? rawJson.version : "1.0.0",
        data,
        counts,
        mediaFiles,
        totalMediaBytes: mediaFiles.reduce((sum, item) => sum + item.bytes.byteLength, 0),
      });
      setRestoreMedia(mediaFiles.length > 0);
    } catch (err) {
      toast.error(`Invalid backup file: ${err instanceof Error ? err.message : "Could not parse file"}`);
      setParsedBackup(null);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const executeRestore = async () => {
    if (!parsedBackup) return;
    setConfirmOpen(false);
    setConfirmText("");

    try {
      let mediaUploaded = 0;
      let mediaFailed = 0;

      // Step 1: Restore media directly from browser -> Cloudinary (bypasses Vercel 4.5MB limit)
      if (restoreMedia && parsedBackup.mediaFiles.length > 0) {
        const total = parsedBackup.mediaFiles.length;
        for (let i = 0; i < total; i += 1) {
          const item = parsedBackup.mediaFiles[i];
          setRestoreStatus({
            label: `Step 1/2 — Restoring media ${i + 1} / ${total}: ${item.filename}`,
            current: i + 1,
            total,
          });
          try {
            const sig = await getMediaRestoreSignature.mutateAsync({
              folder: item.folder,
              publicId: item.publicId,
              resourceType: item.resourceType,
              overwrite: restoreMode === "replace" || overwriteMedia,
            });

            const formData = new FormData();
            formData.append("file", new Blob([new Uint8Array(item.bytes)]), item.filename);
            formData.append("api_key", sig.apiKey);
            formData.append("timestamp", String(sig.timestamp));
            formData.append("signature", sig.signature);
            formData.append("folder", sig.folder);
            formData.append("public_id", sig.publicId);
            formData.append("overwrite", sig.overwrite);

            const uploadRes = await fetch(
              `https://api.cloudinary.com/v1_1/${sig.cloudName}/${sig.resourceType}/upload`,
              { method: "POST", body: formData }
            );
            if (uploadRes.ok) {
              mediaUploaded += 1;
            } else {
              mediaFailed += 1;
            }
          } catch {
            mediaFailed += 1;
          }
        }
      }

      // Step 2: Transactional database restore (never touches `users`)
      setRestoreStatus({ label: "Step 2/2 — Restoring database tables...", current: 1, total: 1 });
      const dbResult = await restoreBackup.mutateAsync({
        mode: restoreMode,
        data: parsedBackup.data as Parameters<typeof restoreBackup.mutateAsync>[0]["data"],
      });

      const restoredRows = Object.values(dbResult.counts).reduce((a, b) => a + b, 0);
      const mediaSummary =
        restoreMedia && parsedBackup.mediaFiles.length > 0
          ? ` · ${mediaUploaded} media uploaded${mediaFailed > 0 ? `, ${mediaFailed} failed` : ""}`
          : "";
      toast.success(`Restore complete (${restoreMode}): ${restoredRows} DB records${mediaSummary}`);
      setParsedBackup(null);
      void overview.refetch();
      onRestored?.();
    } catch (err) {
      toast.error(`Restore failed (rolled back): ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setRestoreStatus(null);
    }
  };

  const cliCommand = `DATABASE_URL="postgresql://..." node scripts/migrate-to-supabase.mjs portfolio-backup-YYYY-MM-DD.json`;
  const copyCli = async () => {
    try {
      await navigator.clipboard.writeText(cliCommand);
      setCopiedCli(true);
      setTimeout(() => setCopiedCli(false), 2000);
      toast.success("CLI command copied");
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const data = overview.data;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-foreground">
            <Database className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight text-foreground">Database &amp; Media Backup</h2>
            <p className="text-xs text-muted-foreground sm:text-sm">
              Export or restore Supabase data and Cloudinary media directly from your browser.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => void overview.refetch()}
          disabled={overview.isFetching}
        >
          <RefreshCw className={`h-4 w-4 ${overview.isFetching ? "animate-spin" : ""}`} />
          Refresh Stats
        </Button>
      </div>

      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
            <HardDrive className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-bold leading-tight text-foreground">
              {overview.isLoading ? "—" : (data?.totalContentRecords ?? 0).toLocaleString()}
            </p>
            <p className="truncate text-xs text-muted-foreground">Content Records</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
            <ImageIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-bold leading-tight text-foreground">
              {overview.isLoading
                ? "—"
                : data?.media.configured
                  ? `${data.media.count} (${formatBytes(data.media.totalBytes)})`
                  : "Not configured"}
            </p>
            <p className="truncate text-xs text-muted-foreground">Cloudinary Media</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
            <Clock className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-foreground">
              {overview.isLoading
                ? "—"
                : data?.lastBackupAt
                  ? new Date(data.lastBackupAt).toLocaleDateString()
                  : "Never"}
            </p>
            <p className="truncate text-xs text-muted-foreground">Last Backup</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
            <Cloud className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-foreground">Supabase + CDN</p>
            <p className="truncate text-xs text-muted-foreground">Users always protected</p>
          </div>
        </div>
      </div>

      {/* Main 2-column grid: Export & Restore */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* EXPORT CARD */}
        <section className="flex flex-col justify-between gap-5 rounded-xl border border-border bg-card p-5">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
                <Download className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-base font-semibold text-foreground">Export Backup</h3>
                <p className="text-xs text-muted-foreground">
                  Download JSON for fast database snapshots, or a full ZIP including all Cloudinary media.
                </p>
              </div>
            </div>

            {/* Table Breakdown */}
            <div className="rounded-lg border border-border bg-muted/40 p-3.5 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Include in backup</p>
              <label className="flex cursor-pointer items-center justify-between gap-2 text-sm text-foreground">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeContent}
                    onChange={e => setIncludeContent(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  Portfolio Content (Profile, Skills, Projects, Certs, Blog)
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {data
                    ? data.counts.profileSettings +
                      data.counts.skills +
                      data.counts.projects +
                      data.counts.certificates +
                      data.counts.blogPosts +
                      data.counts.blogComments
                    : "—"}
                </span>
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-2 text-sm text-foreground">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeMessages}
                    onChange={e => setIncludeMessages(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  Contact Messages
                </span>
                <span className="font-mono text-xs text-muted-foreground">{data?.counts.contactMessages ?? "—"}</span>
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-2 text-sm text-foreground">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeAuditLogs}
                    onChange={e => setIncludeAuditLogs(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  Audit Logs (latest 5,000)
                </span>
                <span className="font-mono text-xs text-muted-foreground">{data?.counts.auditLogs ?? "—"}</span>
              </label>

              <div className="flex items-center gap-2 border-t border-border/70 pt-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>Admin <code className="font-mono">users</code> table is excluded for security.</span>
              </div>
            </div>

            {exportStatus && (
              <div className="space-y-1.5 rounded-lg border border-border bg-muted/50 p-3">
                <div className="flex items-center justify-between text-xs text-foreground">
                  <span className="truncate">{exportStatus.label}</span>
                  <span className="font-mono">
                    {Math.round((exportStatus.current / Math.max(exportStatus.total, 1)) * 100)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary transition-all duration-200"
                    style={{ width: `${Math.min(100, Math.round((exportStatus.current / Math.max(exportStatus.total, 1)) * 100))}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Button
              type="button"
              variant="outline"
              className="w-full gap-2"
              disabled={isExporting || (!includeContent && !includeMessages && !includeAuditLogs)}
              onClick={() => void handleDownloadJson()}
            >
              <FileJson className="h-4 w-4" />
              Database Only (.json)
            </Button>
            <Button
              type="button"
              className="w-full gap-2"
              disabled={isExporting || (!includeContent && !includeMessages && !includeAuditLogs)}
              onClick={() => void handleDownloadFullZip()}
            >
              <Archive className="h-4 w-4" />
              Full Backup + Media (.zip)
            </Button>
          </div>
        </section>

        {/* RESTORE CARD */}
        <section className="flex flex-col justify-between gap-5 rounded-xl border border-border bg-card p-5">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
                <RotateCcw className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-base font-semibold text-foreground">Restore Backup</h3>
                <p className="text-xs text-muted-foreground">
                  Upload a <code className="font-mono">.json</code> (database) or <code className="font-mono">.zip</code> (database + media) archive exported from this panel.
                </p>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.zip,application/json,application/zip"
              className="hidden"
              onChange={e => void handleSelectFile(e.target.files?.[0] ?? null)}
            />

            {!parsedBackup ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  void handleSelectFile(e.dataTransfer.files?.[0] ?? null);
                }}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-muted/30 px-4 py-8 text-center transition-colors hover:border-primary/60 hover:bg-muted/60"
              >
                <Upload className="h-6 w-6 text-muted-foreground" />
                <span className="text-sm font-medium text-foreground">Click or drag backup file here</span>
                <span className="text-xs text-muted-foreground">Supports .json and .zip backups</span>
              </button>
            ) : (
              <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{parsedBackup.fileName}</p>
                    <p className="text-xs text-muted-foreground">
                      v{parsedBackup.version}
                      {parsedBackup.exportedAt ? ` · Exported ${new Date(parsedBackup.exportedAt).toLocaleString()}` : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    onClick={() => setParsedBackup(null)}
                    disabled={isRestoring}
                    aria-label="Clear selected backup"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Dry-run preview counts */}
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {parsedBackup.counts.projects > 0 && <span className="rounded-md border border-border bg-background px-2 py-0.5">{parsedBackup.counts.projects} Projects</span>}
                  {parsedBackup.counts.blogPosts > 0 && <span className="rounded-md border border-border bg-background px-2 py-0.5">{parsedBackup.counts.blogPosts} Blog Posts</span>}
                  {parsedBackup.counts.skills > 0 && <span className="rounded-md border border-border bg-background px-2 py-0.5">{parsedBackup.counts.skills} Skills</span>}
                  {parsedBackup.counts.certificates > 0 && <span className="rounded-md border border-border bg-background px-2 py-0.5">{parsedBackup.counts.certificates} Certificates</span>}
                  {parsedBackup.counts.profileSettings > 0 && <span className="rounded-md border border-border bg-background px-2 py-0.5">{parsedBackup.counts.profileSettings} Profile</span>}
                  {parsedBackup.counts.contactMessages > 0 && <span className="rounded-md border border-border bg-background px-2 py-0.5">{parsedBackup.counts.contactMessages} Messages</span>}
                  {parsedBackup.mediaFiles.length > 0 && (
                    <span className="rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 font-medium text-primary">
                      {parsedBackup.mediaFiles.length} Media ({formatBytes(parsedBackup.totalMediaBytes)})
                    </span>
                  )}
                </div>

                {/* Restore mode selector */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setRestoreMode("merge")}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      restoreMode === "merge"
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div className="font-semibold">Merge / Upsert</div>
                    <div className="mt-0.5 text-[11px] opacity-80">Safe default. Adds &amp; updates rows.</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestoreMode("replace")}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      restoreMode === "replace"
                        ? "border-destructive bg-destructive/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div className="font-semibold">Replace Content</div>
                    <div className="mt-0.5 text-[11px] opacity-80">Wipes &amp; replaces content tables.</div>
                  </button>
                </div>

                {parsedBackup.mediaFiles.length > 0 && (
                  <div className="space-y-1.5 border-t border-border/70 pt-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                      <input
                        type="checkbox"
                        checked={restoreMedia}
                        onChange={e => setRestoreMedia(e.target.checked)}
                        className="h-4 w-4 rounded border-border accent-primary"
                      />
                      Restore {parsedBackup.mediaFiles.length} media file(s) directly to Cloudinary
                    </label>
                    {restoreMedia && restoreMode === "merge" && (
                      <label className="flex cursor-pointer items-center gap-2 pl-6 text-xs text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={overwriteMedia}
                          onChange={e => setOverwriteMedia(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-border accent-primary"
                        />
                        Overwrite existing media files with same name
                      </label>
                    )}
                  </div>
                )}
              </div>
            )}

            {restoreStatus && (
              <div className="space-y-1.5 rounded-lg border border-border bg-muted/50 p-3">
                <div className="flex items-center justify-between text-xs text-foreground">
                  <span className="truncate">{restoreStatus.label}</span>
                  <span className="font-mono">
                    {Math.round((restoreStatus.current / Math.max(restoreStatus.total, 1)) * 100)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary transition-all duration-200"
                    style={{ width: `${Math.min(100, Math.round((restoreStatus.current / Math.max(restoreStatus.total, 1)) * 100))}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <Button
            type="button"
            variant={restoreMode === "replace" ? "destructive" : "default"}
            className="w-full gap-2"
            disabled={!parsedBackup || isRestoring}
            onClick={() => {
              setConfirmText("");
              setConfirmOpen(true);
            }}
          >
            <RotateCcw className="h-4 w-4" />
            {isRestoring ? "Restoring..." : "Review & Start Restore"}
          </Button>
        </section>
      </div>

      {/* Collapsible CLI Restore Note */}
      <Collapsible open={cliOpen} onOpenChange={setCliOpen}>
        <div className="rounded-xl border border-border bg-card px-4 py-3">
          <CollapsibleTrigger asChild>
            <button type="button" className="flex w-full items-center justify-between gap-2 text-left text-xs font-medium text-muted-foreground hover:text-foreground">
              <span className="flex items-center gap-2">
                <Terminal className="h-4 w-4" />
                Need full server-side CLI migration (including users)?
              </span>
              <ChevronDown className={`h-4 w-4 transition-transform ${cliOpen ? "rotate-180" : ""}`} />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/60 p-3 font-mono text-xs text-foreground">
              <code className="break-all">{cliCommand}</code>
              <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => void copyCli()}>
                {copiedCli ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCli ? "Copied" : "Copy"}
              </Button>
            </div>
          </CollapsibleContent>
        </div>
      </Collapsible>

      {/* Typed Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="border-border bg-card text-card-foreground sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Confirm Backup Restore
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Mode: <strong className="text-foreground">{restoreMode === "replace" ? "Replace Content" : "Merge / Upsert"}</strong>.{" "}
              {restoreMode === "replace"
                ? "Existing content tables in this backup will be replaced inside a single database transaction."
                : "Missing records will be inserted and matching records will be updated."}
              {" "}Your <code className="font-mono">users</code> table is never modified.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="restore-confirm-input" className="text-xs text-muted-foreground">
              Type <strong className="font-mono text-foreground">RESTORE</strong> to continue
            </Label>
            <Input
              id="restore-confirm-input"
              value={confirmText}
              onChange={e => setConfirmText(e.target.value)}
              placeholder="RESTORE"
              autoComplete="off"
              className="bg-background text-foreground"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              className="border-border bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={restoreMode === "replace" ? "destructive" : "default"}
              disabled={confirmText.trim() !== "RESTORE" || isRestoring}
              onClick={() => void executeRestore()}
            >
              Restore Now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
