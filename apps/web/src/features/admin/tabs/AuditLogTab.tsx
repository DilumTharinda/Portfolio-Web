import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { getFriendlyErrorMessage } from "@/lib/friendlyError";
import { Badge } from "@/components/ui/badge";
import {
  Activity, AlertCircle, ArrowLeft, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight,
  ClipboardList, Clock, Download, ExternalLink, FileText, Folder, Globe, Hash, Layers,
  LayoutGrid, MapPin, Monitor, RefreshCw, ShieldCheck, SlidersHorizontal, UserRound, XCircle, Zap,
} from "lucide-react";

const categories = ["authentication", "content", "media", "messages", "backups", "access", "system"] as const;
const severities = ["normal", "warning", "dangerous"] as const;
const retentionOptions = [
  { value: "never", label: "Never (Keep All)" },
  { value: "3m", label: "3 Months" },
  { value: "6m", label: "6 Months" },
  { value: "1y", label: "1 Year" },
] as const;
type RetentionPolicy = (typeof retentionOptions)[number]["value"];

function toLocalDayIso(dateStr: string, endOfDay: boolean): string | undefined {
  if (!dateStr) return undefined;
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  const dt = endOfDay
    ? new Date(y, m - 1, d, 23, 59, 59, 999)
    : new Date(y, m - 1, d, 0, 0, 0, 0);
  return dt.toISOString();
}

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

function parseUserAgentSummary(raw?: string | null): {
  browser: string;
  os: string;
  device: string;
} | null {
  if (!raw || !raw.trim()) return null;
  const ua = raw.trim();

  // Detect browser (ordered from most specific to most generic)
  let browser = "Unknown Browser";
  const matchVer = (re: RegExp) => ua.match(re)?.[1]?.split(".")[0] ?? "";
  if (/^\[Brave\]/i.test(ua) || /Brave/i.test(ua)) {
    browser = "Brave";
  } else if (/^\[Edge\]/i.test(ua) || /Edg(?:A|iOS)?\//i.test(ua)) {
    const v = matchVer(/Edg(?:A|iOS)?\/([\d.]+)/i);
    browser = v ? `Edge ${v}` : "Edge";
  } else if (/^\[Opera\]/i.test(ua) || /OPR\//i.test(ua)) {
    const v = matchVer(/OPR\/([\d.]+)/i);
    browser = v ? `Opera ${v}` : "Opera";
  } else if (/^\[Vivaldi\]/i.test(ua) || /Vivaldi\//i.test(ua)) {
    const v = matchVer(/Vivaldi\/([\d.]+)/i);
    browser = v ? `Vivaldi ${v}` : "Vivaldi";
  } else if (/SamsungBrowser\//i.test(ua)) {
    const v = matchVer(/SamsungBrowser\/([\d.]+)/i);
    browser = v ? `Samsung Internet ${v}` : "Samsung Internet";
  } else if (/Firefox\//i.test(ua) || /FxiOS\//i.test(ua)) {
    const v = matchVer(/(?:Firefox|FxiOS)\/([\d.]+)/i);
    browser = v ? `Firefox ${v}` : "Firefox";
  } else if (/Chrome\//i.test(ua) || /CriOS\//i.test(ua)) {
    const v = matchVer(/(?:Chrome|CriOS)\/([\d.]+)/i);
    browser = v ? `Chrome ${v}` : "Chrome";
  } else if (/Safari\//i.test(ua) && /Version\//i.test(ua)) {
    const v = matchVer(/Version\/([\d.]+)/i);
    browser = v ? `Safari ${v}` : "Safari";
  } else if (/curl\//i.test(ua)) {
    browser = "cURL";
  } else if (/PostmanRuntime/i.test(ua)) {
    browser = "Postman";
  } else if (/bot|crawler|spider|headless/i.test(ua)) {
    browser = "Automated Bot";
  }

  // Detect OS
  let os = "Unknown OS";
  if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/CrOS/i.test(ua)) os = "ChromeOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  // Detect device form factor
  let device = "Desktop";
  if (/iPad|Tablet/i.test(ua)) device = "Tablet";
  else if (/Mobile|Android|iPhone|iPod/i.test(ua)) device = "Mobile";
  else if (/curl|PostmanRuntime|bot|crawler|spider/i.test(ua)) device = "CLI / API";

  return { browser, os, device };
}

function getSeverityStyle(severity: string) {
  if (severity === "dangerous") return "bg-red-500/10 text-red-500";
  if (severity === "warning") return "bg-amber-500/10 text-amber-500";
  return "bg-emerald-500/10 text-emerald-500";
}

export function AuditLogTab({
  focusTarget,
}: {
  focusTarget?: { resourceId: string; nonce: number } | null;
} = {}) {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [category, setCategory] = useState<(typeof categories)[number] | "">("");
  const [severity, setSeverity] = useState<(typeof severities)[number] | "">("");
  const [outcome, setOutcome] = useState<"success" | "failure" | "">("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pendingRetention, setPendingRetention] = useState<RetentionPolicy | null>(null);
  const pageSize = 50;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Deep-link from a clicked security/audit notification straight to the relevant audit category
  const lastFocusNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!focusTarget || focusTarget.nonce === lastFocusNonceRef.current) return;
    lastFocusNonceRef.current = focusTarget.nonce;
    setSelectedId(null);
    setPage(1);
    if (focusTarget.resourceId === "auth:failed") {
      setCategory("authentication");
      setOutcome("failure");
      setFiltersOpen(true);
    } else if (focusTarget.resourceId === "auth:login") {
      setCategory("authentication");
      setOutcome("");
      setFiltersOpen(true);
    } else if (focusTarget.resourceId === "backups") {
      setCategory("backups");
      setOutcome("");
      setFiltersOpen(true);
    }
  }, [focusTarget]);

  const filters = {
    from: toLocalDayIso(fromDate, false),
    to: toLocalDayIso(toDate, true),
    category: category || undefined,
    severity: severity || undefined,
    outcome: outcome || undefined,
    search: debouncedSearch || undefined,
  };
  const utils = trpc.useUtils();
  const logs = trpc.portfolio.getAuditLogs.useQuery(
    { ...filters, page, pageSize },
    {
      placeholderData: previous => previous,
      staleTime: 0,
      refetchInterval: selectedId === null ? 5_000 : false,
      refetchIntervalInBackground: false,
    },
  );
  const retentionQuery = trpc.portfolio.getAuditRetention.useQuery(undefined, {
    staleTime: 60_000,
  });
  const updateRetention = trpc.portfolio.updateAuditRetention.useMutation({
    onSuccess: (res) => {
      const label = retentionOptions.find(o => o.value === res.policy)?.label ?? res.policy;
      const cleanupMsg = res.deletedCount > 0 ? ` Deleted ${res.deletedCount} expired log(s).` : "";
      toast.success(`Audit retention set to ${label}.${cleanupMsg}`);
      void retentionQuery.refetch();
      void logs.refetch();
    },
    onError: (err) => {
      toast.error(getFriendlyErrorMessage(err, "Could not update retention policy."));
    },
  });
  const currentRetention: RetentionPolicy = retentionQuery.data?.policy ?? "never";

  const handleRetentionSelect = (next: RetentionPolicy) => {
    if (next === currentRetention) return;
    if (next === "never") {
      updateRetention.mutate({ policy: "never", applyNow: false });
      return;
    }
    setPendingRetention(next);
  };

  const confirmRetentionChange = () => {
    if (!pendingRetention) return;
    const chosen = pendingRetention;
    setPendingRetention(null);
    updateRetention.mutate({ policy: chosen, applyNow: true });
  };
  const selectedEntry = trpc.portfolio.getAuditLogEntry.useQuery(
    { id: selectedId ?? 1 },
    { enabled: selectedId !== null, staleTime: 60_000 },
  );
  const exportReport = trpc.portfolio.exportAuditReport.useMutation();

  const resetPage = () => setPage(1);
  const setFilter = (update: () => void) => {
    update();
    resetPage();
  };

  const openEntry = (id: number) => {
    void utils.portfolio.getAuditLogEntry.prefetch({ id });
    setSelectedId(id);
  };

  const refreshAuditLog = async () => {
    const [listResult, detailResult] = await Promise.all([
      logs.refetch(),
      selectedId === null ? Promise.resolve(null) : selectedEntry.refetch(),
    ]);
    if (listResult.isError || detailResult?.isError) {
      toast.error("Could not refresh the audit log. Please try again.");
      return;
    }
    toast.success("Audit log refreshed");
  };

  const downloadReport = async (format: "json" | "csv") => {
    try {
      const report = await exportReport.mutateAsync({ ...filters, format, maxRows: 5000 });
      const blobUrl = URL.createObjectURL(new Blob([report.content], { type: report.mimeType }));
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = report.fileName;
      link.click();
      URL.revokeObjectURL(blobUrl);
      toast.success(`Audit report downloaded (${format.toUpperCase()})`);
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, "Could not download audit report."));
    }
  };

  const totalPages = Math.max(1, Math.ceil((logs.data?.total ?? 0) / pageSize));
  const totalEvents = logs.data?.total ?? 0;
  const firstEvent = totalEvents === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastEvent = Math.min(page * pageSize, totalEvents);
  const pageNumbers = Array.from(
    new Set([1, page - 1, page, page + 1, totalPages].filter(value => value >= 1 && value <= totalPages)),
  ).sort((a, b) => a - b);
  const activeFilterCount = [
    search.trim(),
    fromDate || toDate,
    category,
    severity,
    outcome,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearch("");
    setFromDate("");
    setToDate("");
    setCategory("");
    setSeverity("");
    setOutcome("");
    setPage(1);
  };

  return (
    <div className="admin-audit-page w-full min-w-0">
      {selectedId === null && (
        <div className="audit-summary-header">
          <div className="audit-title-group">
            <span className="audit-title-icon"><ShieldCheck /></span>
            <div>
              <h2>Audit Log</h2>
              <p>Read-only activity history. IP-based location is approximate and may be unavailable for private addresses.</p>
            </div>
          </div>
          <div className="audit-header-actions">
            <Select
              value={currentRetention}
              disabled={retentionQuery.isLoading || updateRetention.isPending}
              onValueChange={val => {
                if (retentionOptions.some(o => o.value === val)) {
                  handleRetentionSelect(val as RetentionPolicy);
                }
              }}
            >
              <SelectTrigger
                aria-label="Audit log retention policy"
                className="audit-retention-trigger"
              >
                <Clock className="h-4 w-4 shrink-0 opacity-80" />
                <SelectValue>
                  Keep: {retentionOptions.find(o => o.value === currentRetention)?.label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                {retentionOptions.map(opt => (
                  <SelectItem key={opt.value} value={opt.value}>
                    Keep: {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="button" variant="outline" onClick={() => void refreshAuditLog()} disabled={logs.isFetching || selectedEntry.isFetching}>
              <RefreshCw className={`h-4 w-4 ${(logs.isFetching || selectedEntry.isFetching) ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>
            <Button type="button" variant="outline" onClick={() => void downloadReport("csv")} disabled={exportReport.isPending}>
              <FileText className="h-4 w-4" />
              <span>CSV</span>
            </Button>
            <Button type="button" variant="outline" onClick={() => void downloadReport("json")} disabled={exportReport.isPending}>
              <Download className="h-4 w-4" />
              <span>JSON</span>
            </Button>
          </div>
        </div>
      )}
      {selectedId === null && (
        <div className="audit-summary-grid">
          {[
            { label: "Total Events", value: totalEvents, Icon: Activity },
            { label: "Active Actors", value: logs.data?.summary.activeActors ?? 0, Icon: UserRound },
            { label: "Event Types", value: logs.data?.summary.eventTypes ?? 0, Icon: Layers },
            { label: "Unique Locations", value: logs.data?.summary.uniqueLocations ?? 0, Icon: MapPin },
          ].map(({ label, value, Icon }) => (
            <div className="audit-summary-card" key={label}>
              <span className="audit-summary-icon"><Icon /></span>
              <div><strong>{logs.isLoading ? "—" : value.toLocaleString()}</strong><span>{label}</span></div>
            </div>
          ))}
        </div>
      )}
      <section className={`audit-content-panel ${selectedId !== null ? "is-detail" : ""}`}>
        <div className="audit-content-inner">
          {selectedId === null ? (
            <>
          <div className="audit-toolbar">
            <Input
              aria-label="Search audit logs"
              placeholder="Search action, actor, resource, IP"
              value={search}
              onChange={event => setFilter(() => setSearch(event.target.value))}
              className="audit-search-input min-w-0 flex-1"
            />
            <Collapsible open={filtersOpen} onOpenChange={setFiltersOpen} className="audit-filter-control min-w-0 sm:shrink-0">
              <div className="flex gap-2">
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="outline" className="audit-filter-button" aria-expanded={filtersOpen}>
                    <SlidersHorizontal className="mr-2 h-4 w-4" />
                    Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
                    <ChevronDown className={`ml-2 h-4 w-4 transition-transform ${filtersOpen ? "rotate-180" : ""}`} />
                  </Button>
                </CollapsibleTrigger>
                {activeFilterCount > 0 && (
                  <Button type="button" variant="ghost" className="audit-clear-button" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )}
              </div>
              <CollapsibleContent className="audit-filter-options mt-3 rounded-lg border border-border/70 bg-muted/20 p-3">
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                  <Input aria-label="From date" type="date" value={fromDate} onChange={event => setFilter(() => setFromDate(event.target.value))} className="min-w-0 w-full" />
                  <Input aria-label="To date" type="date" value={toDate} onChange={event => setFilter(() => setToDate(event.target.value))} className="min-w-0 w-full" />
                  <select
                    aria-label="Filter by category"
                    value={category}
                    onChange={event => setFilter(() => setCategory(categories.find(value => value === event.target.value) ?? ""))}
                    className="h-10 min-w-0 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">All categories</option>
                    {categories.map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                  <select
                    aria-label="Filter by severity"
                    value={severity}
                    onChange={event => setFilter(() => setSeverity(severities.find(value => value === event.target.value) ?? ""))}
                    className="h-10 min-w-0 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">All severities</option>
                    {severities.map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                  <select
                    aria-label="Filter by outcome"
                    value={outcome}
                    onChange={event => setFilter(() => setOutcome(event.target.value === "success" || event.target.value === "failure" ? event.target.value : ""))}
                    className="h-10 min-w-0 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">All outcomes</option>
                    <option value="success">Success</option>
                    <option value="failure">Failure</option>
                  </select>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>
          <div className="audit-results-toolbar">
            <p><strong>{totalEvents.toLocaleString()}</strong> matching events <i /> Showing {firstEvent}-{lastEvent} · up to {pageSize} events per page</p>
            <nav className="audit-pagination" aria-label="Audit log pages">
              <Button type="button" variant="outline" aria-label="Previous page" disabled={page <= 1 || logs.isFetching} onClick={() => setPage(value => value - 1)}>
                <ChevronLeft />
              </Button>
              {pageNumbers.map((pageNumber, index) => (
                <span className="audit-page-number-wrap" key={pageNumber}>
                  {index > 0 && pageNumber - pageNumbers[index - 1] > 1 && <span className="audit-page-ellipsis">…</span>}
                  <Button
                    type="button"
                    variant="outline"
                    aria-current={pageNumber === page ? "page" : undefined}
                    disabled={logs.isFetching}
                    onClick={() => setPage(pageNumber)}
                  >{pageNumber}</Button>
                </span>
              ))}
              <Button type="button" variant="outline" aria-label="Next page" disabled={page >= totalPages || logs.isFetching} onClick={() => setPage(value => value + 1)}>
                <ChevronRight />
              </Button>
            </nav>
          </div>

          {logs.isLoading ? (
            <div className="space-y-3 py-4" aria-label="Loading audit events">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="h-12 animate-pulse rounded-lg bg-muted/60" />
              ))}
            </div>
          ) : logs.isError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-8 text-center text-destructive">
              Could not load audit events: {logs.error.message}
              <Button type="button" variant="outline" className="ml-3" onClick={() => void refreshAuditLog()}>Try again</Button>
            </div>
          ) : logs.data?.items.length ? (
            <div className="audit-list w-full min-w-0 overflow-x-auto">
              <div aria-hidden="true" className="audit-list-header">
                <span>Actor / time</span>
                <span>Activity / resource</span>
                <span>Category / status</span>
                <span>Location / IP</span>
                <span>Details</span>
              </div>
              <ul aria-label="Audit events" className="divide-y divide-border/70">
                {logs.data.items.map(entry => (
                  <li
                    key={entry.id}
                    data-selected={selectedId === entry.id ? "true" : undefined}
                    className={`audit-list-row ${selectedId === entry.id ? "is-selected" : ""}`}
                  >
                    <div className="audit-list-field">
                      <span className="audit-actor-icon"><UserRound /></span>
                      <div className="audit-actor-copy">
                        <span className="audit-list-value">{entry.actorName || entry.actorIdentifier || entry.actorType}</span>
                        <span className="audit-list-secondary">{entry.actorRole || entry.actorType}</span>
                        <span className="audit-list-secondary audit-list-date"><CalendarDays />{formatDate(entry.occurredAt)}</span>
                      </div>
                    </div>
                    <div className="audit-list-field">
                      <span className="audit-activity-icon">{entry.resourceType?.includes("blog") ? <FileText /> : entry.resourceType?.includes("project") ? <Folder /> : <Activity />}</span>
                      <div>
                        <span className="audit-list-value">{entry.action}</span>
                        <span className="audit-list-secondary">{entry.resourceType || "—"}{entry.resourceId ? ` #${entry.resourceId}` : ""}</span>
                      </div>
                    </div>
                    <div className="audit-list-field">
                      <span className="audit-list-value capitalize">{entry.category}</span>
                      <div className="audit-status-badges">
                        <Badge className={`border-0 capitalize ${getSeverityStyle(entry.severity)}`}>
                          {entry.severity}
                        </Badge>
                        <Badge className={`border-0 ${entry.outcome === "success" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-red-500/10 text-red-600 dark:text-red-400"}`}>
                          {entry.outcome}
                        </Badge>
                      </div>
                    </div>
                    <div className="audit-list-field">
                      <span className="audit-location-icon"><MapPin /></span>
                      <div>
                        <span className="audit-list-value">{[entry.geoCity, entry.geoRegion, entry.geoCountry].filter(Boolean).join(", ") || "Unknown location"}</span>
                        <span className="audit-list-secondary audit-list-ip">{entry.ipAddress || "No IP"}</span>
                      </div>
                    </div>
                    <div className="audit-list-action">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`View details for ${entry.action}`}
                        className="audit-details-button"
                        onMouseEnter={() => void utils.portfolio.getAuditLogEntry.prefetch({ id: entry.id })}
                        onFocus={() => void utils.portfolio.getAuditLogEntry.prefetch({ id: entry.id })}
                        onClick={() => openEntry(entry.id)}
                      >
                        View details <ExternalLink />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed py-12 text-center">
              <ShieldCheck className="mx-auto h-8 w-8 text-muted-foreground/50" />
              <p className="mt-3 font-medium">No audit events found</p>
              <p className="mt-1 text-sm text-muted-foreground">Adjust or clear your filters to see more results.</p>
            </div>
          )}

            </>
          ) : (
            <div className="audit-detail-view">
              <div className="audit-detail-header">
                <div className="audit-detail-title-group">
                  <span className="audit-detail-title-icon">
                    <ClipboardList />
                  </span>
                  <div className="min-w-0">
                    <h2>Audit Details</h2>
                    <p>Detailed information about this audit event.</p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="audit-detail-back-button"
                  onClick={() => setSelectedId(null)}
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back to audit list</span>
                </Button>
              </div>

              <div className="audit-detail-body">
                {selectedEntry.isLoading ? (
                  <div className="grid gap-5 py-2 md:grid-cols-2" aria-label="Loading event details">
                    {Array.from({ length: 8 }, (_, index) => (
                      <div key={index} className="h-12 animate-pulse rounded-lg bg-muted/60" />
                    ))}
                  </div>
                ) : selectedEntry.isError ? (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-6 text-sm text-destructive">
                    Could not load event: {selectedEntry.error.message}
                  </div>
                ) : selectedEntry.data ? (() => {
                  const detail = selectedEntry.data;
                  const locationText = [detail.geoCity, detail.geoRegion, detail.geoCountry].filter(Boolean).join(", ");
                  const actorText = detail.actorName || detail.actorIdentifier || detail.actorType;
                  const changedList = Array.isArray(detail.changedFields) ? detail.changedFields.filter(Boolean) : [];
                  const hasBefore = detail.beforeData != null && Object.keys(detail.beforeData as Record<string, unknown>).length > 0;
                  const hasAfter = detail.afterData != null && Object.keys(detail.afterData as Record<string, unknown>).length > 0;
                  const detailObj = detail.details && typeof detail.details === "object"
                    ? detail.details as Record<string, unknown>
                    : null;
                  const detailInput = detailObj?.input && typeof detailObj.input === "object"
                    ? detailObj.input as Record<string, unknown>
                    : null;
                  const extraDetails = detailObj
                    ? Object.fromEntries(
                        Object.entries(detailObj).filter(([k, v]) => {
                          if (k === "input" && detailInput && Object.keys(detailInput).length === 0) return false;
                          return v != null;
                        }),
                      )
                    : null;
                  const hasExtraDetails = extraDetails !== null && Object.keys(extraDetails).length > 0;
                  const hasAnyChangeSummary = changedList.length > 0 || hasBefore || hasAfter || hasExtraDetails;

                  return (
                    <>
                      <div className="audit-detail-grid">
                        {/* Left column */}
                        <div className="audit-detail-column">
                          <div className="audit-detail-row">
                            <span className="audit-detail-icon"><Clock /></span>
                            <div className="audit-detail-field">
                              <span className="audit-detail-label">Time</span>
                              <span className="audit-detail-value">{formatDate(detail.occurredAt)}</span>
                            </div>
                          </div>

                          <div className="audit-detail-row">
                            <span className="audit-detail-icon"><Zap /></span>
                            <div className="audit-detail-field">
                              <span className="audit-detail-label">Action</span>
                              <span className="audit-detail-value audit-detail-mono">{detail.action}</span>
                            </div>
                          </div>

                          <div className="audit-detail-row">
                            <span className="audit-detail-icon"><AlertCircle /></span>
                            <div className="audit-detail-field">
                              <span className="audit-detail-label">Severity</span>
                              <div className="audit-detail-badge-wrap">
                                <span className={`audit-detail-pill ${getSeverityStyle(detail.severity)}`}>
                                  {detail.severity === "normal" ? <Check className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                                  <span className="capitalize">{detail.severity}</span>
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="audit-detail-row">
                            <span className="audit-detail-icon"><Globe /></span>
                            <div className="audit-detail-field">
                              <span className="audit-detail-label">IP Address</span>
                              <span className="audit-detail-value audit-detail-mono">{detail.ipAddress || "—"}</span>
                            </div>
                          </div>

                          <div className="audit-detail-row">
                            <span className="audit-detail-icon"><Monitor /></span>
                            <div className="audit-detail-field">
                              <span className="audit-detail-label">Browser &amp; Device</span>
                              {(() => {
                                const parsed = parseUserAgentSummary(detail.userAgent);
                                if (!parsed) {
                                  return <span className="audit-detail-value">—</span>;
                                }
                                return (
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-[0.72rem] font-semibold text-[var(--backup-text)]">
                                        {parsed.browser}
                                      </span>
                                      <span className="rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-[0.72rem] font-medium text-[var(--backup-text)]">
                                        {parsed.os}
                                      </span>
                                      <span className="rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-[0.72rem] text-[var(--backup-muted)]">
                                        {parsed.device}
                                      </span>
                                    </div>
                                    <span className="audit-detail-value audit-detail-ua block text-[0.7rem] opacity-70">
                                      {detail.userAgent}
                                    </span>
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        </div>

                        {/* Right column */}
                        <div className="audit-detail-column">
                          <div className="audit-detail-row">
                            <span className="audit-detail-icon"><UserRound /></span>
                            <div className="audit-detail-field">
                              <span className="audit-detail-label">Actor</span>
                              <span className="audit-detail-value">
                                {actorText}
                                {detail.actorRole && detail.actorRole !== actorText ? (
                                  <span className="audit-detail-subvalue"> · {detail.actorRole}</span>
                                ) : null}
                              </span>
                            </div>
                          </div>

                          <div className="audit-detail-row">
                            <span className="audit-detail-icon"><LayoutGrid /></span>
                            <div className="audit-detail-field">
                              <span className="audit-detail-label">Category</span>
                              <span className="audit-detail-value capitalize">{detail.category}</span>
                            </div>
                          </div>

                          <div className="audit-detail-row">
                            <span className="audit-detail-icon"><Check /></span>
                            <div className="audit-detail-field">
                              <span className="audit-detail-label">Outcome</span>
                              <div className="audit-detail-badge-wrap">
                                <span
                                  className={`audit-detail-pill ${
                                    detail.outcome === "success"
                                      ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                      : "bg-red-500/12 text-red-600 dark:text-red-400"
                                  }`}
                                >
                                  {detail.outcome === "success" ? <Check className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                                  <span>{detail.outcome}</span>
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="audit-detail-row">
                            <span className="audit-detail-icon"><MapPin /></span>
                            <div className="audit-detail-field">
                              <span className="audit-detail-label">Location</span>
                              <span className="audit-detail-value">{locationText || "—"}</span>
                            </div>
                          </div>

                          <div className="audit-detail-row">
                            <span className="audit-detail-icon"><Hash /></span>
                            <div className="audit-detail-field">
                              <span className="audit-detail-label">Request ID</span>
                              <span className="audit-detail-value audit-detail-mono break-all">{detail.requestId || "—"}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="audit-change-summary">
                        <div className="audit-change-summary-head">
                          <span className="audit-change-summary-icon"><FileText /></span>
                          <div className="min-w-0 flex-1">
                            <h3>Change Summary</h3>
                            {!hasAnyChangeSummary ? (
                              <p className="audit-change-summary-empty">No specific changes were recorded for this event.</p>
                            ) : (
                              <p className="audit-change-summary-empty">
                                {detail.resourceType ? `Resource: ${detail.resourceType}${detail.resourceId ? ` #${detail.resourceId}` : ""}` : "Recorded payload and field snapshots for this event."}
                              </p>
                            )}
                          </div>
                        </div>

                        {hasAnyChangeSummary && (
                          <div className="audit-change-summary-content">
                            {changedList.length > 0 && (
                              <div className="audit-change-block">
                                <span className="audit-change-block-label">Changed Fields</span>
                                <div className="flex flex-wrap gap-1.5">
                                  {changedList.map(field => (
                                    <span key={String(field)} className="audit-change-chip">{String(field)}</span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {(hasBefore || hasAfter) && (
                              <div className="grid gap-3 md:grid-cols-2">
                                {hasBefore && (
                                  <div className="audit-change-block">
                                    <span className="audit-change-block-label">Before Data</span>
                                    <pre className="audit-change-pre">{JSON.stringify(detail.beforeData, null, 2)}</pre>
                                  </div>
                                )}
                                {hasAfter && (
                                  <div className="audit-change-block">
                                    <span className="audit-change-block-label">After Data</span>
                                    <pre className="audit-change-pre">{JSON.stringify(detail.afterData, null, 2)}</pre>
                                  </div>
                                )}
                              </div>
                            )}

                            {hasExtraDetails && (
                              <div className="audit-change-block">
                                <span className="audit-change-block-label">Additional Details</span>
                                <pre className="audit-change-pre">{JSON.stringify(extraDetails, null, 2)}</pre>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </>
                  );
                })() : null}
              </div>
            </div>
          )}
        </div>
      </section>

      <Dialog open={pendingRetention !== null} onOpenChange={open => { if (!open) setPendingRetention(null); }}>
        <DialogContent className="border-border bg-card text-card-foreground sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">Update Audit Log Retention?</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Setting retention to{" "}
              <strong className="font-semibold text-foreground">
                {retentionOptions.find(o => o.value === pendingRetention)?.label}
              </strong>{" "}
              will immediately delete any audit log records older than that period, and automatically clean up
              expired records every day.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              className="border-border bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground"
              onClick={() => setPendingRetention(null)}
            >
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={confirmRetentionChange} disabled={updateRetention.isPending}>
              {updateRetention.isPending ? "Applying..." : "Save & Clean Up Old Logs"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
