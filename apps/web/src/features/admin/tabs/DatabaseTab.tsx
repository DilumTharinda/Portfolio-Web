import { useEffect, useRef, useState } from "react";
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
import { toast } from "sonner";
import {
  AlertTriangle,
  Archive,
  Clock,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  HardDrive,
  Image as ImageIcon,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";

const SAFE_FOLDER_REGEX = /^[a-z0-9_-]{1,64}$/i;

type MediaItem = {
  publicId: string;
  folder: string;
  filename: string;
  resourceType: "image" | "raw" | "video";
  bytes: number;
  format?: string;
  url: string;
};

type MediaFolderInfo = {
  name: string;
  label: string;
  count: number;
  totalBytes: number;
  items: MediaItem[];
};

type ParsedMediaFile = {
  zipPath: string;
  folder: string;
  filename: string;
  publicId: string;
  resourceType: "image" | "raw" | "video";
  bytes: Uint8Array;
};

type ParsedBackup = {
  fileName: string;
  exportedAt: string | null;
  tables: Record<string, Record<string, unknown>[]>;
  tableLabels: Record<string, string>;
  mediaFiles: ParsedMediaFile[];
  mediaFolderCounts: Record<string, { count: number; bytes: number }>;
  totalMediaBytes: number;
};

const LEGACY_KEY_MAP: Record<string, string> = {
  profileSettings: "profile_settings",
  blogPosts: "blog_posts",
  blogComments: "blog_comments",
  contactMessages: "contact_messages",
  auditLogs: "audit_logs",
  trafficVisits: "traffic_visits",
  appSettings: "app_settings",
};

const FRIENDLY_NAMES: Record<string, string> = {
  profile_settings: "Profile Settings",
  skills: "Skills",
  projects: "Projects",
  certificates: "Certificates",
  blog_posts: "Blog Posts",
  blog_comments: "Blog Comments",
  contact_messages: "Contact Messages",
  audit_logs: "Activity Logs",
  traffic_visits: "Visitor Analytics",
  app_settings: "System Preferences",
  cv: "CV / Resume",
  profile: "Profile Photos",
  blog: "Blog Media",
};

function friendlyLabel(name: string): string {
  if (FRIENDLY_NAMES[name]) return FRIENDLY_NAMES[name];
  return name.replace(/[_-]+/g, " ").replace(/\b\w/g, c => c.toUpperCase());
}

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

function formatPreviewCell(value: unknown): string {
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") {
    const str = JSON.stringify(value);
    return str.length > 80 ? `${str.slice(0, 80)}…` : str;
  }
  const text = String(value);
  return text.length > 90 ? `${text.slice(0, 90)}…` : text;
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

function inferResourceType(folder: string, filename: string): "image" | "raw" | "video" {
  if (folder.toLowerCase() === "cv") return "raw";
  const lower = filename.toLowerCase();
  if (/\.(mp4|webm|mov|mkv)$/.test(lower)) return "video";
  if (/\.(pdf|txt|doc|docx|json|csv|zip)$/.test(lower)) return "raw";
  return "image";
}

function inferPublicId(filename: string, resourceType: "image" | "raw" | "video"): string {
  return resourceType === "raw" ? filename : filename.replace(/\.[^./]+$/, "");
}

export function DatabaseTab({ onRestored }: { onRestored?: () => void }) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Dynamic selection states (auto-initialized from live overview)
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [selectedFolders, setSelectedFolders] = useState<string[]>([]);
  const [tablesInitialized, setTablesInitialized] = useState(false);
  const [foldersInitialized, setFoldersInitialized] = useState(false);

  // Preview modals
  const [previewTableName, setPreviewTableName] = useState<string | null>(null);
  const [previewTableSearch, setPreviewTableSearch] = useState("");
  const [previewFolder, setPreviewFolder] = useState<MediaFolderInfo | null>(null);

  // Export progress
  const [exportStatus, setExportStatus] = useState<{ label: string; current: number; total: number } | null>(null);

  // Restore state
  const [parsedBackup, setParsedBackup] = useState<ParsedBackup | null>(null);
  const [restoreTables, setRestoreTables] = useState<string[]>([]);
  const [restoreFolders, setRestoreFolders] = useState<string[]>([]);
  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");
  const [overwriteMedia, setOverwriteMedia] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [restoreStatus, setRestoreStatus] = useState<{ label: string; current: number; total: number } | null>(null);

  const overview = trpc.portfolio.getBackupOverview.useQuery(undefined, { staleTime: 30_000 });
  const tablePreview = trpc.portfolio.previewBackupTable.useQuery(
    { table: previewTableName ?? "projects", limit: 50 },
    { enabled: previewTableName !== null, staleTime: 15_000 }
  );
  const downloadBackup = trpc.portfolio.downloadBackup.useMutation();
  const getMediaRestoreSignature = trpc.portfolio.getMediaRestoreSignature.useMutation();
  const restoreBackup = trpc.portfolio.restoreBackup.useMutation();

  const liveTables = overview.data?.tables ?? [];
  const liveFolders = overview.data?.media.folders ?? [];

  // Initialize & keep selections synced whenever live tables or media folders change
  useEffect(() => {
    if (!overview.data) return;
    const validTableNames = new Set(liveTables.map(t => t.name));
    if (!tablesInitialized) {
      setSelectedTables(liveTables.filter(t => t.defaultSelected).map(t => t.name));
      setTablesInitialized(true);
    } else {
      setSelectedTables(prev => prev.filter(name => validTableNames.has(name)));
    }
  }, [overview.data, liveTables, tablesInitialized]);

  useEffect(() => {
    if (!overview.data) return;
    const validFolderNames = new Set(liveFolders.map(f => f.name));
    if (!foldersInitialized) {
      setSelectedFolders(liveFolders.filter(f => f.count > 0).map(f => f.name));
      setFoldersInitialized(true);
    } else {
      setSelectedFolders(prev => prev.filter(name => validFolderNames.has(name)));
    }
  }, [overview.data, liveFolders, foldersInitialized]);

  const isExporting = downloadBackup.isPending || exportStatus !== null;
  const isRestoring = restoreBackup.isPending || restoreStatus !== null;

  const toggleTable = (name: string) => {
    setSelectedTables(prev => (prev.includes(name) ? prev.filter(t => t !== name) : [...prev, name]));
  };

  const toggleFolder = (name: string) => {
    setSelectedFolders(prev => (prev.includes(name) ? prev.filter(f => f !== name) : [...prev, name]));
  };

  const handleDownloadDataOnly = async () => {
    if (selectedTables.length === 0) {
      toast.error("Please select at least one website data section.");
      return;
    }
    try {
      const result = await downloadBackup.mutateAsync({
        tables: selectedTables,
        mediaFolders: [],
      });
      const fileName = `portfolio-data-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
      triggerBlobDownload(blob, fileName);

      const totalRecords = Object.values(result.tables).reduce((sum, rows) => sum + rows.length, 0);
      toast.success(`Backup saved: ${fileName} (${totalRecords.toLocaleString()} records)`);
      void overview.refetch();
    } catch (err) {
      toast.error(`Could not create backup: ${err instanceof Error ? err.message : "Unknown error"}`);
    }
  };

  const handleDownloadFullBackup = async () => {
    if (selectedTables.length === 0 && selectedFolders.length === 0) {
      toast.error("Please select at least one data section or media folder.");
      return;
    }
    try {
      setExportStatus({ label: "Preparing your backup...", current: 0, total: 1 });
      const result = await downloadBackup.mutateAsync({
        tables: selectedTables,
        mediaFolders: selectedFolders,
      });

      const manifest: MediaItem[] = result.mediaManifest ?? [];
      const files: Record<string, Uint8Array> = {
        "database.json": strToU8(JSON.stringify(result, null, 2)),
        "media-manifest.json": strToU8(JSON.stringify(manifest, null, 2)),
      };

      let downloaded = 0;
      let skipped = 0;
      const total = manifest.length;

      for (let i = 0; i < manifest.length; i += 1) {
        const item = manifest[i];
        setExportStatus({
          label: `Saving media ${i + 1} of ${total}: ${item.filename}`,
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

      setExportStatus({ label: "Finishing backup archive...", current: total, total: Math.max(total, 1) });
      const zipped = zipSync(files, { level: 0 });
      const fileName = `portfolio-full-backup-${new Date().toISOString().slice(0, 10)}.zip`;
      triggerBlobDownload(new Blob([new Uint8Array(zipped)], { type: "application/zip" }), fileName);

      const skippedNote = skipped > 0 ? ` (${skipped} skipped)` : "";
      toast.success(`Full backup saved: ${fileName} (${downloaded} media file${downloaded === 1 ? "" : "s"}${skippedNote})`);
      void overview.refetch();
    } catch (err) {
      toast.error(`Could not create backup: ${err instanceof Error ? err.message : "Unknown error"}`);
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
          throw new Error("This backup archive is missing its website data file.");
        }
        rawJson = JSON.parse(strFromU8(dbEntry)) as Record<string, unknown>;

        const manifestEntry = entries["media-manifest.json"];
        const manifestByPath = new Map<string, MediaItem>();
        if (manifestEntry) {
          try {
            const list = JSON.parse(strFromU8(manifestEntry)) as MediaItem[];
            for (const item of list) {
              manifestByPath.set(`media/${item.folder}/${item.filename}`, item);
            }
          } catch {
            // Fall back to inferring folder & filename from archive path
          }
        }

        for (const [entryPath, content] of Object.entries(entries)) {
          if (!entryPath.startsWith("media/") || entryPath.endsWith("/") || content.byteLength === 0) continue;
          const parts = entryPath.split("/");
          if (parts.length < 3) continue;
          const folder = parts[1];
          if (!SAFE_FOLDER_REGEX.test(folder)) continue;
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

      // Support both v3 (`tables: { ... }`) and legacy v1/v2 top-level arrays
      const tables: Record<string, Record<string, unknown>[]> = {};
      const tableLabels: Record<string, string> = {};

      if (rawJson.tables && typeof rawJson.tables === "object" && !Array.isArray(rawJson.tables)) {
        const providedLabels =
          rawJson.tableLabels && typeof rawJson.tableLabels === "object"
            ? (rawJson.tableLabels as Record<string, string>)
            : {};
        for (const [name, rows] of Object.entries(rawJson.tables as Record<string, unknown>)) {
          if (name === "users" || !Array.isArray(rows)) continue;
          tables[name] = rows as Record<string, unknown>[];
          tableLabels[name] = providedLabels[name] ?? friendlyLabel(name);
        }
      } else {
        for (const [key, val] of Object.entries(rawJson)) {
          if (key === "users" || key === "mediaManifest" || !Array.isArray(val)) continue;
          const normalized = LEGACY_KEY_MAP[key] ?? key;
          if (normalized === "users") continue;
          tables[normalized] = val as Record<string, unknown>[];
          tableLabels[normalized] = friendlyLabel(normalized);
        }
      }

      const mediaFolderCounts: Record<string, { count: number; bytes: number }> = {};
      for (const mf of mediaFiles) {
        const entry = mediaFolderCounts[mf.folder] ?? { count: 0, bytes: 0 };
        entry.count += 1;
        entry.bytes += mf.bytes.byteLength;
        mediaFolderCounts[mf.folder] = entry;
      }

      const tableKeys = Object.keys(tables);
      const folderKeys = Object.keys(mediaFolderCounts);
      if (tableKeys.length === 0 && folderKeys.length === 0) {
        throw new Error("No portfolio data or media files were found in this file.");
      }

      setParsedBackup({
        fileName: file.name,
        exportedAt: typeof rawJson.exportedAt === "string" ? rawJson.exportedAt : null,
        tables,
        tableLabels,
        mediaFiles,
        mediaFolderCounts,
        totalMediaBytes: mediaFiles.reduce((sum, item) => sum + item.bytes.byteLength, 0),
      });
      setRestoreTables(tableKeys.filter(k => (tables[k]?.length ?? 0) > 0));
      setRestoreFolders(folderKeys);
    } catch (err) {
      toast.error(`Could not read backup file: ${err instanceof Error ? err.message : "Invalid file"}`);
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

      const filesToRestore = parsedBackup.mediaFiles.filter(f => restoreFolders.includes(f.folder));
      if (filesToRestore.length > 0) {
        const total = filesToRestore.length;
        for (let i = 0; i < total; i += 1) {
          const item = filesToRestore[i];
          setRestoreStatus({
            label: `Restoring media ${i + 1} of ${total}: ${item.filename}`,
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
            if (uploadRes.ok) mediaUploaded += 1;
            else mediaFailed += 1;
          } catch {
            mediaFailed += 1;
          }
        }
      }

      let restoredRows = 0;
      if (restoreTables.length > 0) {
        setRestoreStatus({ label: "Restoring website data...", current: 1, total: 1 });
        const payloadTables: Record<string, Record<string, unknown>[]> = {};
        for (const t of restoreTables) {
          if (parsedBackup.tables[t]) payloadTables[t] = parsedBackup.tables[t];
        }
        const dbResult = await restoreBackup.mutateAsync({
          mode: restoreMode,
          tables: payloadTables,
        });
        restoredRows = Object.values(dbResult.counts).reduce((a, b) => a + b, 0);
      }

      const parts: string[] = [];
      if (restoreTables.length > 0) parts.push(`${restoredRows.toLocaleString()} records restored`);
      if (filesToRestore.length > 0) {
        parts.push(`${mediaUploaded} media file${mediaUploaded === 1 ? "" : "s"} restored${mediaFailed > 0 ? ` (${mediaFailed} skipped)` : ""}`);
      }
      toast.success(`Restore complete: ${parts.join(" · ")}`);
      setParsedBackup(null);
      void overview.refetch();
      onRestored?.();
    } catch (err) {
      toast.error(`Restore could not be completed: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setRestoreStatus(null);
    }
  };

  const data = overview.data;
  const filteredPreviewRows = (tablePreview.data?.rows ?? []).filter(row => {
    const q = previewTableSearch.trim().toLowerCase();
    if (!q) return true;
    return Object.values(row).some(v => String(v ?? "").toLowerCase().includes(q));
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-foreground">
            <Database className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight text-foreground">Backup &amp; Restore</h2>
            <p className="text-xs text-muted-foreground sm:text-sm">
              Save a copy of your portfolio content and media files, or restore from an earlier backup.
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
          Refresh
        </Button>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
            <HardDrive className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-bold leading-tight text-foreground">
              {overview.isLoading ? "—" : (data?.totalRecords ?? 0).toLocaleString()}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              Website Records ({liveTables.length} sections)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
            <ImageIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold leading-tight text-foreground">
              {overview.isLoading
                ? "—"
                : data?.media.configured
                  ? `${data.media.totalFiles} (${formatBytes(data.media.totalBytes)})`
                  : "Not connected"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              Media Files ({liveFolders.length} folders)
            </p>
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
                  : "No backups yet"}
            </p>
            <p className="truncate text-xs text-muted-foreground">Last Backup</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-foreground">Protected</p>
            <p className="truncate text-xs text-muted-foreground">Login accounts stay safe</p>
          </div>
        </div>
      </div>

      {/* Main 2-column grid: Create Backup & Restore Backup */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* CREATE BACKUP CARD */}
        <section className="flex flex-col justify-between gap-5 rounded-xl border border-border bg-card p-5">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
                <Download className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-base font-semibold text-foreground">Create a Backup</h3>
                <p className="text-xs text-muted-foreground">
                  Choose which website sections and media folders to include. Preview any item before downloading.
                </p>
              </div>
            </div>

            {/* Website Data Table-by-Table Selector */}
            <div className="rounded-lg border border-border bg-muted/35 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 pb-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Website Data ({selectedTables.length}/{liveTables.length})
                </p>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => setSelectedTables(liveTables.map(t => t.name))}
                  >
                    Select all
                  </button>
                  <span className="text-muted-foreground">·</span>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground hover:underline"
                    onClick={() => setSelectedTables([])}
                  >
                    Clear
                  </button>
                </div>
              </div>

              {overview.isLoading ? (
                <div className="space-y-2 py-2">
                  {Array.from({ length: 4 }, (_, i) => (
                    <div key={i} className="h-8 animate-pulse rounded bg-muted/70" />
                  ))}
                </div>
              ) : (
                <div className="max-h-56 divide-y divide-border/50 overflow-y-auto pr-1">
                  {liveTables.map(tbl => {
                    const checked = selectedTables.includes(tbl.name);
                    return (
                      <div key={tbl.name} className="flex items-center justify-between gap-2 py-2">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm text-foreground">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTable(tbl.name)}
                            className="h-4 w-4 shrink-0 rounded border-border accent-primary"
                          />
                          <span className="truncate font-medium">{tbl.label}</span>
                          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                            {tbl.count.toLocaleString()}
                          </span>
                        </label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 shrink-0 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setPreviewTableSearch("");
                            setPreviewTableName(tbl.name);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Media Folders Folder-by-Folder Selector */}
            <div className="rounded-lg border border-border bg-muted/35 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 pb-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Media Folders ({selectedFolders.length}/{liveFolders.length})
                </p>
                {liveFolders.length > 0 && (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      onClick={() => setSelectedFolders(liveFolders.map(f => f.name))}
                    >
                      Select all
                    </button>
                    <span className="text-muted-foreground">·</span>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground hover:underline"
                      onClick={() => setSelectedFolders([])}
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {overview.isLoading ? (
                <div className="space-y-2 py-2">
                  {Array.from({ length: 3 }, (_, i) => (
                    <div key={i} className="h-8 animate-pulse rounded bg-muted/70" />
                  ))}
                </div>
              ) : liveFolders.length === 0 ? (
                <p className="py-2 text-xs text-muted-foreground">No media folders found.</p>
              ) : (
                <div className="max-h-48 divide-y divide-border/50 overflow-y-auto pr-1">
                  {liveFolders.map(folder => {
                    const checked = selectedFolders.includes(folder.name);
                    return (
                      <div key={folder.name} className="flex items-center justify-between gap-2 py-2">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm text-foreground">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleFolder(folder.name)}
                            className="h-4 w-4 shrink-0 rounded border-border accent-primary"
                          />
                          <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="truncate font-medium">{folder.label}</span>
                          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                            {folder.count} {folder.count === 1 ? "file" : "files"} · {formatBytes(folder.totalBytes)}
                          </span>
                        </label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 shrink-0 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => setPreviewFolder(folder)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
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
              disabled={isExporting || selectedTables.length === 0}
              onClick={() => void handleDownloadDataOnly()}
            >
              <FileText className="h-4 w-4" />
              Download Data Only
            </Button>
            <Button
              type="button"
              className="w-full gap-2"
              disabled={isExporting || (selectedTables.length === 0 && selectedFolders.length === 0)}
              onClick={() => void handleDownloadFullBackup()}
            >
              <Archive className="h-4 w-4" />
              Download Full Backup
            </Button>
          </div>
        </section>

        {/* RESTORE BACKUP CARD */}
        <section className="flex flex-col justify-between gap-5 rounded-xl border border-border bg-card p-5">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
                <RotateCcw className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-base font-semibold text-foreground">Restore from a Backup</h3>
                <p className="text-xs text-muted-foreground">
                  Upload a backup file previously downloaded from this page. You can choose exactly what to restore.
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
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-muted/30 px-4 py-12 text-center transition-colors hover:border-primary/60 hover:bg-muted/60"
              >
                <Upload className="h-6 w-6 text-muted-foreground" />
                <span className="text-sm font-medium text-foreground">Click or drag your backup file here</span>
                <span className="text-xs text-muted-foreground">Accepts Data backups and Full Backup archives</span>
              </button>
            ) : (
              <div className="space-y-3.5 rounded-xl border border-border bg-muted/35 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{parsedBackup.fileName}</p>
                    <p className="text-xs text-muted-foreground">
                      {parsedBackup.exportedAt
                        ? `Created on ${new Date(parsedBackup.exportedAt).toLocaleString()}`
                        : "Ready to restore"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    onClick={() => setParsedBackup(null)}
                    disabled={isRestoring}
                    aria-label="Remove selected backup"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Selectable Data Sections in Backup */}
                {Object.keys(parsedBackup.tables).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Website Data in Backup
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(parsedBackup.tables).map(([tbl, rows]) => {
                        const active = restoreTables.includes(tbl);
                        return (
                          <button
                            key={tbl}
                            type="button"
                            onClick={() =>
                              setRestoreTables(prev =>
                                prev.includes(tbl) ? prev.filter(x => x !== tbl) : [...prev, tbl]
                              )
                            }
                            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                              active
                                ? "border-primary bg-primary/10 text-foreground"
                                : "border-border bg-background text-muted-foreground opacity-65"
                            }`}
                          >
                            {parsedBackup.tableLabels[tbl] ?? friendlyLabel(tbl)} ({rows.length})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Selectable Media Folders in Backup */}
                {Object.keys(parsedBackup.mediaFolderCounts).length > 0 && (
                  <div className="space-y-1.5 border-t border-border/70 pt-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Media Folders in Backup ({formatBytes(parsedBackup.totalMediaBytes)})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(parsedBackup.mediaFolderCounts).map(([folder, info]) => {
                        const active = restoreFolders.includes(folder);
                        return (
                          <button
                            key={folder}
                            type="button"
                            onClick={() =>
                              setRestoreFolders(prev =>
                                prev.includes(folder) ? prev.filter(x => x !== folder) : [...prev, folder]
                              )
                            }
                            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                              active
                                ? "border-primary bg-primary/10 text-foreground"
                                : "border-border bg-background text-muted-foreground opacity-65"
                            }`}
                          >
                            {friendlyLabel(folder)} ({info.count})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Restore Mode Selector */}
                <div className="grid grid-cols-1 gap-2 border-t border-border/70 pt-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setRestoreMode("merge")}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      restoreMode === "merge"
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div className="font-semibold">Add &amp; Update Only</div>
                    <div className="mt-0.5 text-[11px] opacity-80">Safe default. Keeps current items and adds missing ones.</div>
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
                    <div className="font-semibold">Replace Existing</div>
                    <div className="mt-0.5 text-[11px] opacity-80">Replaces the selected sections with the backup.</div>
                  </button>
                </div>

                {restoreFolders.length > 0 && restoreMode === "merge" && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={overwriteMedia}
                      onChange={e => setOverwriteMedia(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-border accent-primary"
                    />
                    Replace existing media files that have the same name
                  </label>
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
            disabled={!parsedBackup || isRestoring || (restoreTables.length === 0 && restoreFolders.length === 0)}
            onClick={() => {
              setConfirmText("");
              setConfirmOpen(true);
            }}
          >
            <RotateCcw className="h-4 w-4" />
            {isRestoring ? "Restoring..." : "Review & Restore Backup"}
          </Button>
        </section>
      </div>

      {/* WEBSITE DATA PREVIEW MODAL */}
      <Dialog open={previewTableName !== null} onOpenChange={open => { if (!open) setPreviewTableName(null); }}>
        <DialogContent className="flex max-h-[85vh] flex-col border-border bg-card text-card-foreground sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="text-foreground">
              {tablePreview.data?.label ?? (previewTableName ? friendlyLabel(previewTableName) : "Data Preview")}
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {tablePreview.data
                ? `Showing ${filteredPreviewRows.length} of ${tablePreview.data.totalCount.toLocaleString()} saved records (up to 50 most recent).`
                : "Loading saved records..."}
            </DialogDescription>
          </DialogHeader>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={previewTableSearch}
              onChange={e => setPreviewTableSearch(e.target.value)}
              placeholder="Filter preview rows..."
              className="bg-background pl-9 text-sm text-foreground"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border">
            {tablePreview.isLoading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 5 }, (_, i) => (
                  <div key={i} className="h-9 animate-pulse rounded bg-muted/70" />
                ))}
              </div>
            ) : tablePreview.isError ? (
              <div className="p-6 text-center text-sm text-destructive">
                Could not load preview: {tablePreview.error.message}
              </div>
            ) : filteredPreviewRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">No records found.</div>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-muted text-muted-foreground">
                  <tr>
                    {(tablePreview.data?.columns ?? []).slice(0, 8).map(col => (
                      <th key={col.name} className="whitespace-nowrap border-b border-border px-3 py-2 font-semibold">
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredPreviewRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-muted/40">
                      {(tablePreview.data?.columns ?? []).slice(0, 8).map(col => (
                        <td key={col.name} className="max-w-[240px] truncate px-3 py-2 text-foreground" title={String(row[col.name] ?? "")}>
                          {formatPreviewCell(row[col.name])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="border-border bg-transparent text-foreground hover:bg-accent"
              onClick={() => setPreviewTableName(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MEDIA FOLDER PREVIEW MODAL */}
      <Dialog open={previewFolder !== null} onOpenChange={open => { if (!open) setPreviewFolder(null); }}>
        <DialogContent className="flex max-h-[85vh] flex-col border-border bg-card text-card-foreground sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-foreground">
              {previewFolder?.label ?? "Media Folder"}
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {previewFolder
                ? `${previewFolder.count} ${previewFolder.count === 1 ? "file" : "files"} · ${formatBytes(previewFolder.totalBytes)} total`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            {!previewFolder || previewFolder.items.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                This folder is currently empty.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {previewFolder.items.map(item => (
                  <div
                    key={`${item.folder}/${item.filename}`}
                    className="flex flex-col overflow-hidden rounded-lg border border-border bg-background"
                  >
                    <div className="flex aspect-video items-center justify-center overflow-hidden bg-muted/60">
                      {item.resourceType === "image" ? (
                        <img
                          src={item.url}
                          alt={item.filename}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <FileText className="h-9 w-9 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 p-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-foreground" title={item.filename}>
                          {item.filename}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{formatBytes(item.bytes)}</p>
                      </div>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                        title="Open file in new tab"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="border-border bg-transparent text-foreground hover:bg-accent"
              onClick={() => setPreviewFolder(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* RESTORE CONFIRMATION DIALOG */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="border-border bg-card text-card-foreground sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Confirm Restore
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Mode: <strong className="text-foreground">{restoreMode === "replace" ? "Replace Existing" : "Add & Update Only"}</strong>.{" "}
              {restoreMode === "replace"
                ? "The selected sections will be replaced with the contents of this backup."
                : "Existing items will be kept, and missing or updated items from the backup will be added."}
              {" "}Your login accounts are never changed.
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
