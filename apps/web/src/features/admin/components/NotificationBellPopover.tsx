import { useEffect, useMemo, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Bell, Settings } from "lucide-react";
import { formatRelativeTime } from "../utils/formatters";
import {
  getNotificationIcon,
  NotificationSettingsDialog,
} from "./NotificationSettingsDialog";

function getShortBucket(dateStr: string | Date): "TODAY" | "YESTERDAY" | "EARLIER" {
  const d = new Date(dateStr);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const ts = d.getTime();
  if (ts >= startOfToday) return "TODAY";
  if (ts >= startOfYesterday) return "YESTERDAY";
  return "EARLIER";
}

export function NotificationBellPopover({
  onNavigate,
}: {
  onNavigate: (section: string, resourceId?: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread" | "system">("all");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const utils = trpc.useUtils();
  const query = trpc.portfolio.getNotifications.useQuery(
    {
      filter: tab === "unread" ? "unread" : "all",
      type: tab === "system" ? "system" : "all",
      limit: 25,
    },
    { refetchInterval: 30_000, refetchIntervalInBackground: false }
  );

  const markRead = trpc.portfolio.markNotificationsRead.useMutation({
    onSuccess: () => void utils.portfolio.getNotifications.invalidate(),
  });

  const markAllRead = trpc.portfolio.markAllNotificationsRead.useMutation({
    onSuccess: () => {
      toast.success("All notifications marked as read");
      void utils.portfolio.getNotifications.invalidate();
    },
  });

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const items = useMemo(() => query.data?.items ?? [], [query.data]);
  const unreadCount = query.data?.unreadCount ?? 0;

  const grouped = useMemo(() => {
    const buckets: Record<"TODAY" | "YESTERDAY" | "EARLIER", typeof items> = {
      TODAY: [],
      YESTERDAY: [],
      EARLIER: [],
    };
    for (const item of items) {
      buckets[getShortBucket(item.createdAt)].push(item);
    }
    return buckets;
  }, [items]);

  return (
    <div ref={containerRef} className="admin-topbar-bell relative shrink-0">
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        title="Notifications"
        onClick={() => setOpen(v => !v)}
        className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-accent"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <span className="pointer-events-none absolute -right-1 -top-1 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-foreground px-1 text-[9px] font-bold leading-none text-background ring-2 ring-background">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="backup-page fixed left-3 right-3 top-[60px] z-50 overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[370px]">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-[0.875rem] font-bold leading-none text-foreground">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[0.7rem] font-semibold leading-none text-foreground">
                  {unreadCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={unreadCount === 0 || markAllRead.isPending}
                onClick={() => markAllRead.mutate()}
                className="text-[0.75rem] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
              >
                Mark all read
              </button>
              <button
                type="button"
                title="Email Alert Settings"
                aria-label="Email Alert Settings"
                onClick={() => {
                  setOpen(false);
                  setSettingsOpen(true);
                }}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Compact Tabs */}
          <div className="border-b border-border px-3 py-2">
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/50 p-0.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "unread", label: "Unread" },
                  { id: "system", label: "System" },
                ] as const
              ).map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-md py-1 text-[0.74rem] font-medium transition-colors ${
                    tab === t.id
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Notification Items */}
          <div className="backup-scroll max-h-[340px] overflow-y-auto">
            {items.length === 0 ? (
              <div className="p-8 text-center text-[0.78rem] text-muted-foreground">
                You&apos;re all caught up!
              </div>
            ) : (
              (["TODAY", "YESTERDAY", "EARLIER"] as const).map(bucket => {
                const rows = grouped[bucket];
                if (rows.length === 0) return null;
                return (
                  <div key={bucket}>
                    <div className="bg-muted/40 px-4 py-1.5 text-[0.68rem] font-semibold uppercase tracking-wider text-muted-foreground">
                      {bucket}
                    </div>
                    <div className="divide-y divide-border/70">
                      {rows.map(item => {
                        const Icon = getNotificationIcon(item.type);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              if (!item.read) markRead.mutate({ ids: [item.id], read: true });
                              setOpen(false);
                              onNavigate(item.targetSection || "notifications", item.resourceId);
                            }}
                            className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-muted/50"
                          >
                            <span className="mt-2 flex h-1.5 w-1.5 shrink-0 items-center justify-center">
                              {!item.read && <span className="h-1.5 w-1.5 rounded-full bg-foreground" />}
                            </span>
                            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground">
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className={`truncate text-[0.8rem] leading-snug text-foreground ${!item.read ? "font-semibold" : "font-medium"}`}>
                                {item.title}
                              </div>
                              <div className="mt-0.5 truncate text-[0.72rem] leading-snug text-muted-foreground">
                                {formatRelativeTime(item.createdAt)}
                                {item.body ? ` · ${item.body}` : item.subtitle ? ` · ${item.subtitle}` : ""}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-border bg-muted/30 px-4 py-2.5 text-center">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate("notifications");
              }}
              className="text-[0.76rem] font-semibold text-foreground transition-colors hover:underline"
            >
              View all notifications →
            </button>
          </div>
        </div>
      )}

      <NotificationSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}
