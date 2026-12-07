import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, ChevronLeft, ChevronRight, Download, FileDown, RefreshCw, ShieldCheck, SlidersHorizontal } from "lucide-react";

const categories = ["authentication", "content", "media", "messages", "backups", "access", "system"] as const;
const severities = ["normal", "warning", "dangerous"] as const;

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
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const pageSize = 50;

  const filters = {
    from: fromDate ? new Date(`${fromDate}T00:00:00.000Z`).toISOString() : undefined,
    to: toDate ? new Date(`${toDate}T23:59:59.999Z`).toISOString() : undefined,
    category: category || undefined,
    severity: severity || undefined,
    outcome: outcome || undefined,
    search: search.trim() || undefined,
  };
  const utils = trpc.useUtils();
  const logs = trpc.portfolio.getAuditLogs.useQuery(
    { ...filters, page, pageSize },
    {
      placeholderData: previous => previous,
      staleTime: 10_000,
      refetchInterval: selectedId === null ? 5_000 : false,
    },
  );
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
    <div className="w-full min-w-0 space-y-6">
      <section className="w-full min-w-0 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
        <div className="flex flex-col gap-4 border-b border-border/70 bg-gradient-to-r from-sky-500/[0.08] via-transparent to-violet-500/[0.06] p-5 md:flex-row md:items-center md:justify-between md:p-6">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-xl bg-sky-500/10 p-2.5 text-sky-500">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Audit Log</h2>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                Read-only activity history. IP-based location is approximate and may be unavailable for private addresses.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => void refreshAuditLog()} disabled={logs.isFetching || selectedEntry.isFetching}>
              <RefreshCw className={`mr-2 h-4 w-4 ${(logs.isFetching || selectedEntry.isFetching) ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button type="button" variant="outline" onClick={() => void downloadReport("csv")} disabled={exportReport.isPending}>
              <FileDown className="mr-2 h-4 w-4" />
              CSV
            </Button>
            <Button type="button" variant="outline" onClick={() => void downloadReport("json")} disabled={exportReport.isPending}>
              <Download className="mr-2 h-4 w-4" />
              JSON
            </Button>
          </div>
        </div>
        <div className="space-y-4 p-4 md:p-6">
          {selectedId === null ? (
            <>
          <div className="flex min-w-0 flex-col gap-3 sm:flex-row">
            <Input
              aria-label="Search audit logs"
              placeholder="Search action, actor, resource, IP"
              value={search}
              onChange={event => setFilter(() => setSearch(event.target.value))}
              className="min-w-0 flex-1"
            />
            <Collapsible open={filtersOpen} onOpenChange={setFiltersOpen} className="min-w-0 sm:shrink-0">
              <div className="flex gap-2">
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="outline" aria-expanded={filtersOpen}>
                    <SlidersHorizontal className="mr-2 h-4 w-4" />
                    Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
                    <ChevronDown className={`ml-2 h-4 w-4 transition-transform ${filtersOpen ? "rotate-180" : ""}`} />
                  </Button>
                </CollapsibleTrigger>
                {activeFilterCount > 0 && (
                  <Button type="button" variant="ghost" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )}
              </div>
              <CollapsibleContent className="mt-3 rounded-lg border border-border/70 bg-muted/20 p-3">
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
          <div className="flex min-w-0 flex-col justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 sm:flex-row sm:items-center">
            <p className="min-w-0 break-words text-sm text-muted-foreground sm:text-right">
              <span className="font-semibold text-foreground">{logs.data?.total ?? 0}</span> matching events
              <span className="mx-2 text-border">|</span>
              Showing page {page} of {totalPages} · up to {pageSize} events per page
            </p>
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
            <div className="audit-list w-full min-w-0 overflow-x-auto rounded-xl border border-border/80">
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
                      <span className="audit-list-label">Actor / time</span>
                      <span className="audit-list-value">{entry.actorName || entry.actorIdentifier || entry.actorType}</span>
                      <span className="audit-list-secondary">{entry.actorRole || entry.actorType}</span>
                      <span className="audit-list-secondary audit-list-date">{formatDate(entry.occurredAt)}</span>
                    </div>
                    <div className="audit-list-field">
                      <span className="audit-list-label">Activity / resource</span>
                      <span className="audit-list-value">{entry.action}</span>
                      <span className="audit-list-secondary">{entry.resourceType || "—"}{entry.resourceId ? ` #${entry.resourceId}` : ""}</span>
                    </div>
                    <div className="audit-list-field">
                      <span className="audit-list-label">Category / status</span>
                      <span className="audit-list-value capitalize">{entry.category}</span>
                      <div className="mt-1 flex flex-wrap justify-center gap-1.5">
                        <Badge className={`border-0 capitalize ${getSeverityStyle(entry.severity)}`}>
                          {entry.severity}
                        </Badge>
                        <Badge className={`border-0 ${entry.outcome === "success" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-red-500/10 text-red-600 dark:text-red-400"}`}>
                          {entry.outcome}
                        </Badge>
                      </div>
                    </div>
                    <div className="audit-list-field">
                      <span className="audit-list-label">Location / IP</span>
                      <span className="audit-list-value">{[entry.geoCity, entry.geoRegion, entry.geoCountry].filter(Boolean).join(", ") || "Unknown location"}</span>
                      <span className="audit-list-secondary audit-list-ip">{entry.ipAddress || "No IP"}</span>
                    </div>
                    <div className="audit-list-action">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`View details for ${entry.action}`}
                        className="h-auto px-0 py-1 text-base font-semibold text-blue-500 hover:bg-transparent hover:text-blue-600"
                        onMouseEnter={() => void utils.portfolio.getAuditLogEntry.prefetch({ id: entry.id })}
                        onFocus={() => void utils.portfolio.getAuditLogEntry.prefetch({ id: entry.id })}
                        onClick={() => openEntry(entry.id)}
                      >
                        View details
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

          <div className="flex items-center justify-between border-t border-border/70 pt-4">
            <Button type="button" variant="outline" disabled={page <= 1 || logs.isFetching} onClick={() => setPage(value => value - 1)}>
              <ChevronLeft className="mr-1 h-4 w-4" /> Previous
            </Button>
            <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
            <Button type="button" variant="outline" disabled={page >= totalPages || logs.isFetching} onClick={() => setPage(value => value + 1)}>
              Next <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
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
    </div>
  );
}
