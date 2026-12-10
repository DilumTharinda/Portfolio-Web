import { useEffect, useMemo, useState } from "react";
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
import {
  Archive,
  Bell,
  Check,
  CheckCheck,
  Mail,
  MessageSquare,
  Search,
  Send,
  Server,
  Settings,
  ShieldAlert,
  Trash2,
} from "lucide-react";

type AdminNotification = RouterOutputs["portfolio"]["getNotifications"]["items"][number];

export function formatRelativeTime(value: string | Date) {
  const diffMs = Date.now() - new Date(value).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(value).toLocaleDateString();
}

export function getNotificationIcon(type: string) {
  switch (type) {
    case "comment":
      return MessageSquare;
    case "message":
      return Mail;
    case "security":
      return ShieldAlert;
    default:
      return Server;
  }
}

export function getNotificationTypeLabel(type: string) {
  switch (type) {
    case "comment":
      return "Comment";
    case "message":
      return "Message";
    case "security":
      return "Security";
    default:
      return "System";
  }
}

function getTimeBucket(dateStr: string | Date): "TODAY" | "THIS WEEK" | "EARLIER" {
  const d = new Date(dateStr);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
  const ts = d.getTime();
  if (ts >= startOfToday) return "TODAY";
  if (ts >= startOfWeek) return "THIS WEEK";
  return "EARLIER";
}

export function NotificationSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const settingsQuery = trpc.portfolio.getNotificationSettings.useQuery(undefined, {
    enabled: open,
  });

  const [alertEmail, setAlertEmail] = useState("");
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [evMessage, setEvMessage] = useState(true);
  const [evComment, setEvComment] = useState(true);
  const [evSecurity, setEvSecurity] = useState(true);
  const [evSystem, setEvSystem] = useState(false);

  useEffect(() => {
    const s = settingsQuery.data?.settings;
    if (!s) return;
    setAlertEmail(s.alertEmail);
    setEmailEnabled(s.emailEnabled);
    setEvMessage(s.events.message);
    setEvComment(s.events.comment);
    setEvSecurity(s.events.security);
    setEvSystem(s.events.system);
  }, [settingsQuery.data]);

  const saveSettings = trpc.portfolio.updateNotificationSettings.useMutation({
    onSuccess: () => {
      toast.success("Notification alert settings saved");
      void settingsQuery.refetch();
      onOpenChange(false);
    },
    onError: err => toast.error(err.message || "Could not save settings"),
  });

  const sendTest = trpc.portfolio.sendTestNotificationEmail.useMutation({
    onSuccess: () => toast.success(`Test alert sent to ${alertEmail.trim()}`),
    onError: err => toast.error(err.message || "Could not send test email"),
  });

  const emailConfigured = settingsQuery.data?.emailConfigured ?? false;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveSettings.mutate({
      alertEmail: alertEmail.trim(),
      emailEnabled,
      events: {
        message: evMessage,
        comment: evComment,
        security: evSecurity,
        system: evSystem,
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card text-card-foreground sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="h-4 w-4" />
            <span>Email Alert Settings</span>
          </DialogTitle>
          <DialogDescription>
            Receive important portfolio alerts directly in your personal email inbox.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
            <span className="font-semibold text-foreground">Email Delivery Status: </span>
            {emailConfigured ? (
              <span className="text-foreground">Connected</span>
            ) : (
              <span className="text-muted-foreground">
                Not connected yet (add <code className="font-mono">RESEND_API_KEY</code> in .env / Vercel)
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="alert-email" className="text-xs font-semibold">
              Personal Alert Email
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="alert-email"
                type="email"
                value={alertEmail}
                onChange={e => setAlertEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="h-9 text-sm"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 shrink-0 gap-1.5"
                disabled={!alertEmail.trim() || !emailConfigured || sendTest.isPending}
                onClick={() => sendTest.mutate({ email: alertEmail.trim() })}
              >
                <Send className="h-3.5 w-3.5" />
                <span>{sendTest.isPending ? "Sending..." : "Test"}</span>
              </Button>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input
              type="checkbox"
              checked={emailEnabled}
              onChange={e => setEmailEnabled(e.target.checked)}
              className="backup-checkbox"
            />
            <span>Enable personal email alerts</span>
          </label>

          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Send Email For
            </p>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={evMessage}
                disabled={!emailEnabled}
                onChange={e => setEvMessage(e.target.checked)}
                className="backup-checkbox"
              />
              <span>New Contact Messages</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={evComment}
                disabled={!emailEnabled}
                onChange={e => setEvComment(e.target.checked)}
                className="backup-checkbox"
              />
              <span>New Blog Comments</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={evSecurity}
                disabled={!emailEnabled}
                onChange={e => setEvSecurity(e.target.checked)}
                className="backup-checkbox"
              />
              <span>Security Alerts (Owner logins &amp; failed attempts)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={evSystem}
                disabled={!emailEnabled}
                onChange={e => setEvSystem(e.target.checked)}
                className="backup-checkbox"
              />
              <span>Backup &amp; System Events</span>
            </label>
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveSettings.isPending}>
              {saveSettings.isPending ? "Saving..." : "Save Settings"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NotificationsTab({
  onNavigate,
}: {
  onNavigate?: (section: string, resourceId?: string | null) => void;
}) {
  const [filter, setFilter] = useState<"unread" | "all" | "archived">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "message" | "comment" | "security" | "system">("all");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const utils = trpc.useUtils();
  const query = trpc.portfolio.getNotifications.useQuery(
    { filter, type: typeFilter, limit: 100 },
    { refetchInterval: 30_000 }
  );

  const refreshAll = () => {
    void utils.portfolio.getNotifications.invalidate();
  };

  const markRead = trpc.portfolio.markNotificationsRead.useMutation({
    onSuccess: () => {
      setSelectedIds([]);
      refreshAll();
    },
    onError: err => toast.error(err.message || "Could not update notification"),
  });

  const markAllRead = trpc.portfolio.markAllNotificationsRead.useMutation({
    onSuccess: () => {
      toast.success("All notifications marked as read");
      setSelectedIds([]);
      refreshAll();
    },
    onError: err => toast.error(err.message || "Could not mark all read"),
  });

  const archiveMutation = trpc.portfolio.archiveNotifications.useMutation({
    onSuccess: () => {
      setSelectedIds([]);
      refreshAll();
    },
    onError: err => toast.error(err.message || "Could not archive notification"),
  });

  const deleteMutation = trpc.portfolio.deleteNotifications.useMutation({
    onSuccess: () => {
      toast.success("Notification deleted");
      setSelectedIds([]);
      refreshAll();
    },
    onError: err => toast.error(err.message || "Could not delete notification"),
  });

  const items = useMemo(() => {
    const raw = query.data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter(n =>
      [n.title, n.subtitle, n.body, n.type].some(v => v?.toLowerCase().includes(q))
    );
  }, [query.data, search]);

  const grouped = useMemo(() => {
    const buckets: Record<"TODAY" | "THIS WEEK" | "EARLIER", AdminNotification[]> = {
      TODAY: [],
      "THIS WEEK": [],
      EARLIER: [],
    };
    for (const item of items) {
      buckets[getTimeBucket(item.createdAt)].push(item);
    }
    return buckets;
  }, [items]);

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleRowClick = (item: AdminNotification) => {
    if (!item.read) {
      markRead.mutate({ ids: [item.id], read: true });
    }
    if (item.targetSection && onNavigate) {
      onNavigate(item.targetSection, item.resourceId);
    }
  };

  const unreadCount = query.data?.unreadCount ?? 0;

  return (
    <div className="backup-page space-y-4">
      {/* HEADER */}
      <div className="backup-hero-header">
        <div className="backup-hero-title">
          <span className="backup-hero-icon">
            <Bell />
          </span>
          <div className="min-w-0">
            <h2>Notifications</h2>
            <p>Manage your inbox, comments, security alerts, and personal email alerts.</p>
          </div>
        </div>
        <div className="blog-header-actions flex flex-wrap items-center gap-2">
          <div className="blog-header-tabs inline-flex items-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-0.5">
            <button
              type="button"
              onClick={() => { setFilter("unread"); setSelectedIds([]); }}
              className={`blog-header-tab ${filter === "unread" ? "is-active" : ""}`}
            >
              Unread ({unreadCount})
            </button>
            <button
              type="button"
              onClick={() => { setFilter("all"); setSelectedIds([]); }}
              className={`blog-header-tab ${filter === "all" ? "is-active" : ""}`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => { setFilter("archived"); setSelectedIds([]); }}
              className={`blog-header-tab ${filter === "archived" ? "is-active" : ""}`}
            >
              Archived
            </button>
          </div>

          <Button
            type="button"
            className="backup-primary-btn blog-header-add-btn"
            disabled={unreadCount === 0 || markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>Mark All Read</span>
          </Button>

          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-text)] hover:bg-[var(--backup-soft)]"
            title="Email Alert Settings"
            aria-label="Email Alert Settings"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* FILTER & BULK ACTION BAR */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--backup-line)] bg-[var(--backup-surface)] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--backup-muted)]" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Filter notifications..."
              className="h-8 border-[var(--backup-line)] bg-[var(--backup-soft)] pl-8 text-[0.8125rem]"
            />
          </div>

          <Select
            value={typeFilter}
            onValueChange={(v: "all" | "message" | "comment" | "security" | "system") => setTypeFilter(v)}
          >
            <SelectTrigger className="h-8 w-full border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.78rem] sm:w-[135px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="message">Message</SelectItem>
              <SelectItem value="comment">Comment</SelectItem>
              <SelectItem value="security">Security</SelectItem>
              <SelectItem value="system">System</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[0.75rem] font-medium text-[var(--backup-muted)]">
              {selectedIds.length} selected
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="backup-outline-btn h-8 px-2.5 text-[0.75rem]"
              onClick={() => markRead.mutate({ ids: selectedIds, read: true })}
            >
              <Check className="h-3.5 w-3.5" />
              <span>Mark Read</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="backup-outline-btn h-8 px-2.5 text-[0.75rem]"
              onClick={() =>
                archiveMutation.mutate({ ids: selectedIds, archived: filter !== "archived" })
              }
            >
              <Archive className="h-3.5 w-3.5" />
              <span>{filter === "archived" ? "Unarchive" : "Archive"}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="backup-outline-btn h-8 px-2.5 text-[0.75rem] hover:text-destructive"
              onClick={() => deleteMutation.mutate({ ids: selectedIds })}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </Button>
          </div>
        )}
      </div>

      {/* GROUPED NOTIFICATIONS LIST */}
      <section className="backup-panel overflow-hidden">
        {query.isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg bg-[var(--backup-soft)]" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center text-[0.8125rem] text-[var(--backup-muted)]">
            <Bell className="mx-auto mb-2 h-8 w-8 opacity-40" />
            <p>No notifications in this view.</p>
          </div>
        ) : (
          <div>
            {(["TODAY", "THIS WEEK", "EARLIER"] as const).map(bucket => {
              const rows = grouped[bucket];
              if (rows.length === 0) return null;
              return (
                <div key={bucket}>
                  <div className="border-b border-[var(--backup-line)] bg-[var(--backup-soft)]/70 px-4 py-2 text-[0.7rem] font-semibold uppercase tracking-wider text-[var(--backup-muted)]">
                    {bucket}
                  </div>
                  <div className="divide-y divide-[var(--backup-line)]">
                    {rows.map(item => {
                      const Icon = getNotificationIcon(item.type);
                      const checked = selectedIds.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleRowClick(item)}
                          className="flex cursor-pointer flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--backup-soft)]/60 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <div
                              className="mt-1 flex items-center gap-2.5"
                              onClick={e => e.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSelect(item.id)}
                                className="backup-checkbox"
                                aria-label={`Select ${item.title}`}
                              />
                              <span className="flex h-2 w-2 items-center justify-center">
                                {!item.read && (
                                  <span className="h-2 w-2 rounded-full bg-[var(--backup-primary-bg)]" />
                                )}
                              </span>
                            </div>

                            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                              <Icon className="h-4 w-4" />
                            </span>

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className={`truncate text-[0.85rem] text-[var(--backup-text)] ${!item.read ? "font-bold" : "font-semibold"}`}>
                                {item.title}
                              </p>
                              {item.subtitle && (
                                <p className="truncate text-[0.76rem] text-[var(--backup-muted)]">
                                  {item.subtitle}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                {item.body && (
                                  <p className="line-clamp-1 max-w-2xl text-[0.76rem] text-[var(--backup-muted)]">
                                    {item.body}
                                  </p>
                                )}
                                <span className="inline-flex shrink-0 items-center rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.2 text-[0.7rem] font-medium text-[var(--backup-muted)]">
                                  {getNotificationTypeLabel(item.type)}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div
                            className="flex shrink-0 items-center justify-end gap-2 pl-12 sm:pl-0"
                            onClick={e => e.stopPropagation()}
                          >
                            <span className="mr-1 text-[0.74rem] text-[var(--backup-muted)]">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                              title={item.archived ? "Unarchive" : "Archive"}
                              onClick={() =>
                                archiveMutation.mutate({ ids: [item.id], archived: !item.archived })
                              }
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-[var(--backup-muted)] hover:text-destructive"
                              title="Delete"
                              onClick={() => deleteMutation.mutate({ ids: [item.id] })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                            {!item.read && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                                title="Mark as read"
                                onClick={() => markRead.mutate({ ids: [item.id], read: true })}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <NotificationSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}
