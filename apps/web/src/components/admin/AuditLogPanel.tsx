import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import {
  Activity, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock, Download, ExternalLink,
  FileText, Folder, Layers, MapPin, RefreshCw, ShieldCheck, SlidersHorizontal, UserRound,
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

function getSeverityStyle(severity: string) {
  if (severity === "dangerous") return "bg-red-500/10 text-red-500";
  if (severity === "warning") return "bg-amber-500/10 text-amber-500";
  return "bg-emerald-500/10 text-emerald-500";
}

export function AuditLogPanel() {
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
      staleTime: 10_000,
      refetchInterval: selectedId === null ? 30_000 : false,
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
      toast.error(`Could not update retention policy: ${err.message}`);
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
      toast.error(`Could not download audit report: ${error instanceof Error ? error.message : "Unknown error"}`);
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
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <select
                aria-label="Audit log retention policy"
                value={currentRetention}
                disabled={retentionQuery.isLoading || updateRetention.isPending}
                onChange={event => {
                  const val = event.target.value as RetentionPolicy;
                  if (retentionOptions.some(o => o.value === val)) handleRetentionSelect(val);
                }}
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
              >
                {retentionOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>Keep: {opt.label}</option>
                ))}
              </select>
            </div>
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
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>Audit Event #{selectedId}</CardTitle>
              <CardDescription>Read-only event detail</CardDescription>
            </div>
            <Button type="button" variant="outline" onClick={() => setSelectedId(null)}>
              <ChevronLeft className="mr-2 h-4 w-4" />
              Back to audit list
            </Button>
          </CardHeader>
          <CardContent>
            {selectedEntry.isLoading ? (
              <p>Loading event details…</p>
            ) : selectedEntry.isError ? (
              <p className="text-destructive">Could not load event: {selectedEntry.error.message}</p>
            ) : selectedEntry.data ? (
              <dl className="grid gap-4 sm:grid-cols-2">
                {Object.entries({
                  Time: formatDate(selectedEntry.data.occurredAt),
                  Actor: selectedEntry.data.actorName || selectedEntry.data.actorIdentifier || selectedEntry.data.actorType,
                  Action: selectedEntry.data.action,
                  Category: selectedEntry.data.category,
                  Severity: selectedEntry.data.severity,
                  Outcome: selectedEntry.data.outcome,
                  "IP address": selectedEntry.data.ipAddress,
                  Location: [selectedEntry.data.geoCity, selectedEntry.data.geoRegion, selectedEntry.data.geoCountry].filter(Boolean).join(", "),
                  "User agent": selectedEntry.data.userAgent,
                  "Request ID": selectedEntry.data.requestId,
                  "Changed fields": selectedEntry.data.changedFields,
                  "Before data": selectedEntry.data.beforeData,
                  "After data": selectedEntry.data.afterData,
                  "Additional details": selectedEntry.data.details,
                }).map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
                    <dd className="mt-1 break-words text-sm">
                      {value == null || value === "" ? "—" : typeof value === "object" ? (
                        <pre className="overflow-x-auto whitespace-pre-wrap rounded bg-muted p-3 text-xs">{JSON.stringify(value, null, 2)}</pre>
                      ) : String(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </CardContent>
        </Card>
          )}
        </div>
      </section>

      <Dialog open={pendingRetention !== null} onOpenChange={open => { if (!open) setPendingRetention(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Audit Log Retention?</DialogTitle>
            <DialogDescription>
              Setting retention to{" "}
              <strong>{retentionOptions.find(o => o.value === pendingRetention)?.label}</strong> will
              immediately delete any audit log records older than that period, and automatically clean up
              expired records every day.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingRetention(null)}>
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
