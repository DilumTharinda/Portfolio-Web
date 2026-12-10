import { useMemo, useState } from "react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  CheckCheck,
  Clock,
  Copy,
  Inbox,
  Mail,
  MailOpen,
  Reply,
  Search,
  Trash2,
} from "lucide-react";

type ContactMsg = RouterOutputs["portfolio"]["getContactMessages"][number];

function formatRelativeTime(value: string | Date) {
  const diffMs = Date.now() - new Date(value).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(value).toLocaleDateString();
}

export function MessagesTab({
  messages,
  refetchMessages,
}: {
  messages: RouterOutputs["portfolio"]["getContactMessages"];
  refetchMessages?: () => unknown;
}) {
  const [filter, setFilter] = useState<"unread" | "all" | "archived">("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContactMsg | null>(null);

  const utils = trpc.useUtils();
  const refresh = () => {
    void utils.portfolio.getContactMessages.invalidate();
    void refetchMessages?.();
  };

  const updateStatus = trpc.portfolio.updateContactMessageStatus.useMutation({
    onSuccess: refresh,
    onError: err => toast.error(err.message || "Could not update message"),
  });

  const markAllRead = trpc.portfolio.markAllMessagesRead.useMutation({
    onSuccess: () => {
      toast.success("All messages marked as read");
      refresh();
    },
    onError: err => toast.error(err.message || "Could not mark messages read"),
  });

  const deleteMessage = trpc.portfolio.deleteContactMessage.useMutation({
    onSuccess: () => {
      toast.success("Message deleted");
      if (deleteTarget && selectedId === deleteTarget.id) setSelectedId(null);
      setDeleteTarget(null);
      refresh();
    },
    onError: err => toast.error(err.message || "Could not delete message"),
  });

  const stats = useMemo(() => {
    const unread = messages.filter(m => !m.read && !m.archived).length;
    const read = messages.filter(m => m.read && !m.archived).length;
    const archived = messages.filter(m => m.archived).length;
    return { total: messages.length, unread, read, archived };
  }, [messages]);

  const filteredMessages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return messages
      .filter(m => {
        if (filter === "archived") return Boolean(m.archived);
        if (filter === "unread") return !m.read && !m.archived;
        return !m.archived;
      })
      .filter(m => {
        if (!q) return true;
        return [m.name, m.email, m.subject, m.message].some(v => v?.toLowerCase().includes(q));
      });
  }, [messages, filter, search]);

  const selectedMessage = useMemo(() => {
    if (selectedId != null) {
      const found = filteredMessages.find(m => m.id === selectedId) ?? messages.find(m => m.id === selectedId);
      if (found) return found;
    }
    return filteredMessages[0] ?? null;
  }, [filteredMessages, messages, selectedId]);

  const handleSelectMessage = (msg: ContactMsg) => {
    setSelectedId(msg.id);
    if (!msg.read) {
      updateStatus.mutate({ id: msg.id, read: true });
    }
  };

  const handleCopyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      toast.success("Email copied to clipboard");
    } catch {
      toast.error("Could not copy email");
    }
  };

  return (
    <div className="backup-page space-y-4">
      {/* HERO HEADER */}
      <div className="backup-hero-header">
        <div className="backup-hero-title">
          <span className="backup-hero-icon">
            <Mail />
          </span>
          <div className="min-w-0">
            <h2>Messages</h2>
            <p>Read, reply to, and organize inquiries sent from your portfolio contact form.</p>
          </div>
        </div>
        <div className="blog-header-actions flex flex-wrap items-center gap-2">
          <div className="blog-header-tabs inline-flex items-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-0.5">
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={`blog-header-tab ${filter === "unread" ? "is-active" : ""}`}
            >
              Unread ({stats.unread})
            </button>
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`blog-header-tab ${filter === "all" ? "is-active" : ""}`}
            >
              All ({stats.unread + stats.read})
            </button>
            <button
              type="button"
              onClick={() => setFilter("archived")}
              className={`blog-header-tab ${filter === "archived" ? "is-active" : ""}`}
            >
              Archived ({stats.archived})
            </button>
          </div>
          {stats.unread > 0 && (
            <Button
              type="button"
              variant="outline"
              className="backup-outline-btn blog-header-add-btn"
              disabled={markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Mark All Read</span>
            </Button>
          )}
        </div>
      </div>

      {/* 4 STAT CARDS */}
      <div className="backup-stats-grid">
        <div className="backup-stat-card">
          <span className="backup-stat-icon"><Inbox /></span>
          <div className="min-w-0">
            <strong>{stats.total}</strong>
            <span>Total Messages</span>
          </div>
        </div>
        <div className="backup-stat-card">
          <span className="backup-stat-icon"><Mail /></span>
          <div className="min-w-0">
            <strong>{stats.unread}</strong>
            <span>Unread</span>
          </div>
        </div>
        <div className="backup-stat-card">
          <span className="backup-stat-icon"><MailOpen /></span>
          <div className="min-w-0">
            <strong>{stats.read}</strong>
            <span>Read</span>
          </div>
        </div>
        <div className="backup-stat-card">
          <span className="backup-stat-icon"><Archive /></span>
          <div className="min-w-0">
            <strong>{stats.archived}</strong>
            <span>Archived</span>
          </div>
        </div>
      </div>

      {/* 2-COLUMN SPLIT INBOX */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* LEFT: Message List */}
        <section className="backup-panel flex flex-col xl:col-span-5">
          <div className="border-b border-[var(--backup-line)] bg-[var(--backup-soft)]/50 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--backup-muted)]" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search sender, email, subject, or message..."
                className="h-8 border-[var(--backup-line)] bg-[var(--backup-surface)] pl-8 text-[0.8125rem]"
              />
            </div>
          </div>

          <div className="backup-scroll max-h-[540px] divide-y divide-[var(--backup-line)] overflow-y-auto">
            {filteredMessages.length === 0 ? (
              <div className="p-10 text-center text-[0.8125rem] text-[var(--backup-muted)]">
                {messages.length === 0
                  ? "No contact messages received yet."
                  : "No messages match this view."}
              </div>
            ) : (
              filteredMessages.map(msg => {
                const isSelected = selectedMessage?.id === msg.id;
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => handleSelectMessage(msg)}
                    className={`flex w-full items-start gap-3 p-3.5 text-left transition-colors ${
                      isSelected
                        ? "bg-[var(--backup-soft)]"
                        : "hover:bg-[var(--backup-soft)]/60"
                    }`}
                  >
                    <span className="mt-1.5 flex h-2 w-2 shrink-0 items-center justify-center">
                      {!msg.read && (
                        <span className="h-2 w-2 rounded-full bg-[var(--backup-primary-bg)]" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className={`truncate text-[0.85rem] text-[var(--backup-text)] ${!msg.read ? "font-bold" : "font-medium"}`}>
                          {msg.name}
                        </p>
                        <span className="shrink-0 text-[0.72rem] text-[var(--backup-muted)]">
                          {formatRelativeTime(msg.createdAt)}
                        </span>
                      </div>
                      <p className={`truncate text-[0.8rem] ${!msg.read ? "font-semibold text-[var(--backup-text)]" : "text-[var(--backup-text)]/85"}`}>
                        {msg.subject}
                      </p>
                      <p className="line-clamp-1 text-[0.75rem] text-[var(--backup-muted)]">
                        {msg.message}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT: Message Reader */}
        <section className="backup-panel flex flex-col xl:col-span-7">
          {selectedMessage ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--backup-line)] p-5">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[1.05rem] font-bold text-[var(--backup-text)]">
                      {selectedMessage.subject}
                    </h3>
                    {!selectedMessage.read && (
                      <span className="rounded-full bg-[var(--backup-primary-bg)] px-2 py-0.5 text-[0.7rem] font-semibold text-[var(--backup-primary-fg)]">
                        Unread
                      </span>
                    )}
                    {selectedMessage.archived && (
                      <span className="rounded-full border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-[0.7rem] font-medium text-[var(--backup-muted)]">
                        Archived
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.78rem] text-[var(--backup-muted)]">
                    <span className="font-semibold text-[var(--backup-text)]">{selectedMessage.name}</span>
                    <span>&lt;{selectedMessage.email}&gt;</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyEmail(selectedMessage.email)}
                      className="inline-flex items-center gap-1 rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.5 text-[0.7rem] text-[var(--backup-text)] hover:bg-[var(--backup-surface)]"
                      title="Copy email address"
                    >
                      <Copy className="h-3 w-3" /> Copy
                    </button>
                  </div>
                  <p className="inline-flex items-center gap-1 text-[0.75rem] text-[var(--backup-muted)]">
                    <Clock className="h-3 w-3" />
                    {new Date(selectedMessage.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="backup-outline-btn h-8 px-2.5 text-[0.75rem]"
                    onClick={() =>
                      updateStatus.mutate({ id: selectedMessage.id, read: !selectedMessage.read })
                    }
                  >
                    {selectedMessage.read ? <Mail className="h-3.5 w-3.5" /> : <MailOpen className="h-3.5 w-3.5" />}
                    <span>{selectedMessage.read ? "Mark Unread" : "Mark Read"}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="backup-outline-btn h-8 px-2.5 text-[0.75rem]"
                    onClick={() =>
                      updateStatus.mutate({
                        id: selectedMessage.id,
                        archived: !selectedMessage.archived,
                      })
                    }
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>{selectedMessage.archived ? "Unarchive" : "Archive"}</span>
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-destructive"
                    title="Delete message"
                    onClick={() => setDeleteTarget(selectedMessage)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="flex-1 p-5">
                <p className="whitespace-pre-wrap text-[0.875rem] leading-relaxed text-[var(--backup-text)]">
                  {selectedMessage.message}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--backup-line)] bg-[var(--backup-soft)]/50 px-5 py-3">
                <Button type="button" className="backup-primary-btn blog-header-add-btn" asChild>
                  <a
                    href={`mailto:${encodeURIComponent(selectedMessage.email)}?subject=${encodeURIComponent(`Re: ${selectedMessage.subject}`)}`}
                  >
                    <Reply className="h-3.5 w-3.5" />
                    <span>Reply via Email</span>
                  </a>
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-12 text-center text-[0.8125rem] text-[var(--backup-muted)]">
              <Mail className="mb-2 h-8 w-8 opacity-40" />
              <p>Select a message to read its full contents.</p>
            </div>
          )}
        </section>
      </div>

      {/* DELETE CONFIRMATION */}
      <Dialog open={deleteTarget !== null} onOpenChange={open => { if (!open) setDeleteTarget(null); }}>
        <DialogContent className="border-border bg-card text-card-foreground sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Message</DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete the message from{" "}
              <strong>{deleteTarget?.name}</strong>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMessage.isPending}
              onClick={() => {
                if (deleteTarget) deleteMessage.mutate({ id: deleteTarget.id });
              }}
            >
              {deleteMessage.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
