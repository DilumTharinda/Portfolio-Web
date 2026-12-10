import { useEffect, useMemo, useRef, useState } from "react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  AlertCircle,
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCheck,
  Clock,
  Copy,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  MessageSquare,
  RefreshCw,
  Reply,
  Search,
  Send,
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

  // In-app Reply Email window state
  const [replyOpen, setReplyOpen] = useState(false);
  const [replySubject, setReplySubject] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [includeOriginal, setIncludeOriginal] = useState(true);

  const utils = trpc.useUtils();
  const refresh = () => {
    void utils.portfolio.getContactMessages.invalidate();
    void utils.portfolio.getNotifications.invalidate();
    void refetchMessages?.();
  };

  const { data: emailStatus } = trpc.portfolio.getMessageEmailStatus.useQuery();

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

  const replyMutation = trpc.portfolio.replyToContactMessage.useMutation({
    onSuccess: () => {
      toast.success("Reply sent from your portfolio email");
      setReplyOpen(false);
      setReplyBody("");
      refresh();
    },
    onError: err => toast.error(err.message || "Failed to send reply email"),
  });

  const syncReplies = trpc.portfolio.syncInboundReplies.useMutation({
    onSuccess: (res, vars) => {
      if (res.error) {
        if (vars?.force) toast.error(res.error);
        return;
      }
      if (res.syncedCount > 0) {
        toast.success(`Synced ${res.syncedCount} new ${res.syncedCount === 1 ? "reply" : "replies"} from email`);
        refresh();
      } else if (vars?.force) {
        toast.success("Inbox is up to date — no new email replies");
      }
    },
    onError: (err, vars) => {
      if (vars?.force) toast.error(err.message || "Could not sync email replies");
    },
  });

  // Trigger a throttled background sync once when opening the Messages tab
  const didAutoSync = useRef(false);
  useEffect(() => {
    if (didAutoSync.current) return;
    if (!emailStatus?.imapConfigured) return;
    didAutoSync.current = true;
    syncReplies.mutate({ force: false });
  }, [emailStatus?.imapConfigured]); // eslint-disable-line react-hooks/exhaustive-deps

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
        const replyMatch = Array.isArray(m.replies)
          ? m.replies.some(r => r.body?.toLowerCase().includes(q) || r.subject?.toLowerCase().includes(q))
          : false;
        return (
          replyMatch ||
          [m.name, m.email, m.subject, m.message].some(v => v?.toLowerCase().includes(q))
        );
      });
  }, [messages, filter, search]);

  const selectedMessage = useMemo(() => {
    if (selectedId != null) {
      const found = filteredMessages.find(m => m.id === selectedId) ?? messages.find(m => m.id === selectedId);
      if (found) return found;
    }
    return filteredMessages[0] ?? null;
  }, [filteredMessages, messages, selectedId]);

  const selectedReplies = useMemo(() => {
    if (!selectedMessage || !Array.isArray(selectedMessage.replies)) return [];
    return selectedMessage.replies;
  }, [selectedMessage]);

  const handleSelectMessage = (msg: ContactMsg) => {
    setSelectedId(msg.id);
    if (!msg.read) {
      updateStatus.mutate({ id: msg.id, read: true });
    }
  };

  const handleOpenReplyWindow = (msg: ContactMsg) => {
    const baseSubject = msg.subject.trim();
    const defaultSubject = /^re:/i.test(baseSubject) ? baseSubject : `Re: ${baseSubject}`;
    setReplySubject(defaultSubject);
    setReplyBody("");
    setIncludeOriginal(true);
    setReplyOpen(true);
  };

  const handleSendReply = () => {
    if (!selectedMessage) return;
    if (!replySubject.trim()) {
      toast.error("Please enter an email subject");
      return;
    }
    if (!replyBody.trim()) {
      toast.error("Please write a reply message");
      return;
    }
    replyMutation.mutate({
      id: selectedMessage.id,
      subject: replySubject.trim(),
      body: replyBody.trim(),
      includeOriginal,
    });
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
            <p>Read, reply directly from your portfolio email, and receive follow-up replies in one thread.</p>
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
          {emailStatus?.imapConfigured && (
            <Button
              type="button"
              variant="outline"
              className="backup-outline-btn blog-header-add-btn"
              disabled={syncReplies.isPending}
              onClick={() => syncReplies.mutate({ force: true })}
              title="Check portfolio inbox for visitor email replies"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncReplies.isPending ? "animate-spin" : ""}`} />
              <span>{syncReplies.isPending ? "Syncing..." : "Sync Replies"}</span>
            </Button>
          )}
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

          <div className="backup-scroll max-h-[580px] divide-y divide-[var(--backup-line)] overflow-y-auto">
            {filteredMessages.length === 0 ? (
              <div className="p-10 text-center text-[0.8125rem] text-[var(--backup-muted)]">
                {messages.length === 0
                  ? "No contact messages received yet."
                  : "No messages match this view."}
              </div>
            ) : (
              filteredMessages.map(msg => {
                const isSelected = selectedMessage?.id === msg.id;
                const replies = Array.isArray(msg.replies) ? msg.replies : [];
                const lastReply = replies.length > 0 ? replies[replies.length - 1] : null;
                const previewText = lastReply ? lastReply.body : msg.message;
                const previewTime = lastReply ? lastReply.sentAt : msg.createdAt;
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
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className={`truncate text-[0.85rem] text-[var(--backup-text)] ${!msg.read ? "font-bold" : "font-medium"}`}>
                            {msg.name}
                          </p>
                          {replies.length > 0 && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded border border-[var(--backup-line)] bg-[var(--backup-surface)] px-1.5 py-0.5 text-[0.65rem] font-medium text-[var(--backup-muted)]">
                              <MessageSquare className="h-2.5 w-2.5" />
                              {replies.length}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 text-[0.72rem] text-[var(--backup-muted)]">
                          {formatRelativeTime(previewTime)}
                        </span>
                      </div>
                      <p className={`truncate text-[0.8rem] ${!msg.read ? "font-semibold text-[var(--backup-text)]" : "text-[var(--backup-text)]/85"}`}>
                        {msg.subject}
                      </p>
                      <p className="line-clamp-1 text-[0.75rem] text-[var(--backup-muted)]">
                        {lastReply ? `${lastReply.direction === "outbound" ? "You: " : `${msg.name}: `}${previewText}` : previewText}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT: Message Reader & Conversation Thread */}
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
                    {selectedReplies.length > 0 && (
                      <span className="rounded-full border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-[0.7rem] font-medium text-[var(--backup-text)]">
                        {selectedReplies.length} {selectedReplies.length === 1 ? "Reply" : "Replies"}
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

              {/* Conversation Thread Body */}
              <div className="backup-scroll max-h-[460px] flex-1 space-y-4 overflow-y-auto p-5">
                {/* Original Visitor Inquiry */}
                <div className="rounded-xl border border-[var(--backup-line)] bg-[var(--backup-soft)]/40 p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[0.74rem] text-[var(--backup-muted)]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--backup-text)]">
                      <ArrowDownLeft className="h-3.5 w-3.5" />
                      {selectedMessage.name}
                      <span className="font-normal text-[var(--backup-muted)]">(Contact Form)</span>
                    </span>
                    <span>{new Date(selectedMessage.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-[0.875rem] leading-relaxed text-[var(--backup-text)]">
                    {selectedMessage.message}
                  </p>
                </div>

                {/* Replies Thread (Outbound Portfolio & Inbound Visitor Email Replies) */}
                {selectedReplies.map(reply => {
                  const isOutbound = reply.direction === "outbound";
                  return (
                    <div
                      key={reply.id}
                      className={`rounded-xl border p-4 ${
                        isOutbound
                          ? "ml-0 border-[var(--backup-line)] bg-[var(--backup-surface)] sm:ml-6"
                          : "mr-0 border-[var(--backup-line)] bg-[var(--backup-soft)]/70 sm:mr-6"
                      }`}
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[0.74rem] text-[var(--backup-muted)]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--backup-text)]">
                          {isOutbound ? (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                          )}
                          <span>{isOutbound ? `${reply.senderName} (Portfolio)` : reply.senderName}</span>
                          <span className="rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.5 text-[0.65rem] font-medium text-[var(--backup-muted)]">
                            {isOutbound ? "Sent" : "Email Reply"}
                          </span>
                        </span>
                        <span>{new Date(reply.sentAt).toLocaleString()}</span>
                      </div>
                      <p className="mb-1.5 text-[0.74rem] text-[var(--backup-muted)]">
                        {isOutbound ? `From: ${reply.senderEmail}` : `From: ${reply.senderEmail}`} · Subject: {reply.subject}
                      </p>
                      <p className="whitespace-pre-wrap text-[0.875rem] leading-relaxed text-[var(--backup-text)]">
                        {reply.body}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--backup-line)] bg-[var(--backup-soft)]/50 px-5 py-3">
                <p className="text-[0.74rem] text-[var(--backup-muted)]">
                  {emailStatus?.configured
                    ? `Replies send from ${emailStatus.fromFormatted}`
                    : "Configure PORTFOLIO_SMTP_USER & PORTFOLIO_SMTP_PASS to send replies."}
                </p>
                <Button
                  type="button"
                  className="backup-primary-btn blog-header-add-btn"
                  onClick={() => handleOpenReplyWindow(selectedMessage)}
                >
                  <Reply className="h-3.5 w-3.5" />
                  <span>Reply</span>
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

      {/* IN-APP REPLY EMAIL WINDOW */}
      <Dialog open={replyOpen} onOpenChange={open => { if (!replyMutation.isPending) setReplyOpen(open); }}>
        <DialogContent className="border-border bg-card text-card-foreground sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Reply className="h-4 w-4" />
              <span>Reply to {selectedMessage?.name}</span>
            </DialogTitle>
            <DialogDescription>
              Send an email directly from your portfolio account. Replies from the recipient will sync back into this thread.
            </DialogDescription>
          </DialogHeader>

          {!emailStatus?.configured && (
            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/50 p-3 text-[0.78rem] text-muted-foreground">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
              <div>
                <p className="font-semibold text-foreground">Portfolio email is not configured yet</p>
                <p className="mt-0.5">
                  Add <code>PORTFOLIO_SMTP_USER</code> and <code>PORTFOLIO_SMTP_PASS</code> (Gmail App Password) to your server environment variables.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-3.5 py-1">
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-muted/30 p-3 text-[0.78rem]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-muted-foreground">From</span>
                <span className="truncate font-medium text-foreground">
                  {emailStatus?.configured ? emailStatus.fromFormatted : "Not configured"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-muted-foreground">To</span>
                <span className="truncate text-foreground">
                  {selectedMessage?.name} &lt;{selectedMessage?.email}&gt;
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reply-subject" className="text-[0.78rem]">Subject</Label>
              <Input
                id="reply-subject"
                value={replySubject}
                onChange={e => setReplySubject(e.target.value)}
                placeholder="Re: Inquiry"
                disabled={replyMutation.isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reply-body" className="text-[0.78rem]">Message</Label>
              <Textarea
                id="reply-body"
                rows={7}
                value={replyBody}
                onChange={e => setReplyBody(e.target.value)}
                placeholder={`Hi ${selectedMessage?.name?.split(" ")[0] || "there"},\n\nThank you for reaching out...`}
                disabled={replyMutation.isPending}
                className="resize-y"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-[0.78rem] text-muted-foreground">
              <input
                type="checkbox"
                checked={includeOriginal}
                onChange={e => setIncludeOriginal(e.target.checked)}
                disabled={replyMutation.isPending}
                className="h-4 w-4 rounded border-border accent-foreground"
              />
              <span>Include original message quote below my reply</span>
            </label>
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={replyMutation.isPending}
              onClick={() => setReplyOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={replyMutation.isPending || !emailStatus?.configured || !replyBody.trim() || !replySubject.trim()}
              onClick={handleSendReply}
            >
              {replyMutation.isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                  <span>Send Reply</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
