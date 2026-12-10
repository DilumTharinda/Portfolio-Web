import { useEffect, useMemo, useRef, useState } from "react";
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
  ArrowLeft,
  Bold,
  Code,
  Copy,
  Download,
  ExternalLink,
  FileEdit,
  FileText,
  Image as ImageIcon,
  Italic,
  Link2,
  Loader2,
  Mail,
  MailOpen,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";

type ContactMsg = RouterOutputs["portfolio"]["getContactMessages"][number];

type MessageAttachment = {
  name: string;
  url: string;
  contentType?: string;
  size?: number;
};

type SavedDraft = {
  subject: string;
  body: string;
  includeOriginal: boolean;
  attachments?: MessageAttachment[];
  savedAt: string;
};

const DRAFT_PREFIX = "portfolio_msg_draft_";
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_ATTACHMENTS = 5;

function readDraft(messageId: number): SavedDraft | null {
  try {
    const raw = window.localStorage.getItem(`${DRAFT_PREFIX}${messageId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDraft>;
    if (typeof parsed.body !== "string") return null;
    return {
      subject: typeof parsed.subject === "string" ? parsed.subject : "",
      body: parsed.body,
      includeOriginal: typeof parsed.includeOriginal === "boolean" ? parsed.includeOriginal : true,
      attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeDraft(messageId: number, draft: SavedDraft): void {
  try {
    window.localStorage.setItem(`${DRAFT_PREFIX}${messageId}`, JSON.stringify(draft));
  } catch {
    // ignore storage quota errors
  }
}

function clearDraft(messageId: number): void {
  try {
    window.localStorage.removeItem(`${DRAFT_PREFIX}${messageId}`);
  } catch {
    // ignore
  }
}

function listDraftMessageIds(): Set<number> {
  const ids = new Set<number>();
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(DRAFT_PREFIX)) {
        const id = Number(key.slice(DRAFT_PREFIX.length));
        if (Number.isFinite(id)) ids.add(id);
      }
    }
  } catch {
    // ignore
  }
  return ids;
}

function formatListTime(value: string | Date): string {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  const diffDays = Math.floor((now.getTime() - date.getTime()) / 86_400_000);
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function formatHeaderTime(value: string | Date): string {
  const date = new Date(value);
  const now = new Date();
  const timeStr = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (date.toDateString() === now.toDateString()) return `Today, ${timeStr}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday, ${timeStr}`;
  return `${date.toLocaleDateString([], { month: "short", day: "numeric" })}, ${timeStr}`;
}

function formatBubbleTime(value: string | Date): string {
  const date = new Date(value);
  const now = new Date();
  const timeStr = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (date.toDateString() === now.toDateString()) return timeStr;
  return `${date.toLocaleDateString([], { month: "short", day: "numeric" })}, ${timeStr}`;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isImageAttachment(att: MessageAttachment): boolean {
  if (att.contentType?.toLowerCase().startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i.test(att.name || att.url);
}

function getDefaultReplySubject(subject: string): string {
  const clean = subject.trim();
  return /^re:/i.test(clean) ? clean : `Re: ${clean}`;
}

function AttachmentList({
  attachments,
  inverted,
}: {
  attachments: MessageAttachment[];
  inverted: boolean;
}) {
  if (!attachments.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {attachments.map((att, index) => {
        const isImg = isImageAttachment(att);
        const sizeLabel = formatFileSize(att.size);
        return (
          <div
            key={`${att.url}-${index}`}
            className={`group flex max-w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[0.74rem] transition-colors ${
              inverted
                ? "border-current/20 bg-current/10 text-[var(--backup-primary-fg)]"
                : "border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]"
            }`}
          >
            {isImg ? (
              <a
                href={att.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 min-w-0"
                title={`View ${att.name}`}
              >
                <img
                  src={att.url}
                  alt={att.name}
                  className="h-8 w-8 shrink-0 rounded object-cover border border-current/15"
                />
                <div className="min-w-0">
                  <p className="max-w-[160px] truncate font-medium">{att.name}</p>
                  {sizeLabel && <p className="text-[0.66rem] opacity-70">{sizeLabel}</p>}
                </div>
              </a>
            ) : (
              <a
                href={att.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 min-w-0"
                title={`Open ${att.name}`}
              >
                <FileText className="h-4 w-4 shrink-0 opacity-80" />
                <div className="min-w-0">
                  <p className="max-w-[170px] truncate font-medium">{att.name}</p>
                  {sizeLabel && <p className="text-[0.66rem] opacity-70">{sizeLabel}</p>}
                </div>
              </a>
            )}
            <div className="ml-1 flex shrink-0 items-center gap-1">
              <a
                href={att.url}
                target="_blank"
                rel="noopener noreferrer"
                title="View file"
                className="rounded p-1 opacity-75 transition-opacity hover:opacity-100"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href={att.url}
                download={att.name}
                title="Download file"
                className="rounded p-1 opacity-75 transition-opacity hover:opacity-100"
              >
                <Download className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MessagesTab({
  messages,
  refetchMessages,
  focusTarget,
}: {
  messages: RouterOutputs["portfolio"]["getContactMessages"];
  refetchMessages?: () => unknown;
  focusTarget?: { resourceId: string; nonce: number } | null;
}) {
  const [filter, setFilter] = useState<"all" | "unread" | "replied" | "archived">("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ContactMsg | null>(null);
  const [syncBadge, setSyncBadge] = useState<string | null>(null);
  const [draftIds, setDraftIds] = useState<Set<number>>(() => listDraftMessageIds());

  // Inline composer state
  const [replySubject, setReplySubject] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [includeOriginal, setIncludeOriginal] = useState(true);
  const [replyAttachments, setReplyAttachments] = useState<MessageAttachment[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [activeDraftSavedAt, setActiveDraftSavedAt] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const utils = trpc.useUtils();
  const refresh = () => {
    void utils.portfolio.getContactMessages.invalidate();
    void utils.portfolio.getNotifications.invalidate();
    void refetchMessages?.();
  };

  const { data: emailStatus } = trpc.portfolio.getMessageEmailStatus.useQuery();
  const getUploadSignature = trpc.portfolio.getMediaUploadSignature.useMutation();

  const updateStatus = trpc.portfolio.updateContactMessageStatus.useMutation({
    onSuccess: refresh,
    onError: err => toast.error(err.message || "Could not update message"),
  });

  const deleteMessage = trpc.portfolio.deleteContactMessage.useMutation({
    onSuccess: () => {
      toast.success("Message deleted");
      if (deleteTarget) {
        clearDraft(deleteTarget.id);
        setDraftIds(listDraftMessageIds());
        if (selectedId === deleteTarget.id) setSelectedId(null);
      }
      setDeleteTarget(null);
      refresh();
    },
    onError: err => toast.error(err.message || "Could not delete message"),
  });

  const replyMutation = trpc.portfolio.replyToContactMessage.useMutation({
    onSuccess: (data, vars) => {
      toast.success("Reply sent from your portfolio email");
      clearDraft(vars.id);
      setDraftIds(listDraftMessageIds());
      setReplyBody("");
      setReplyAttachments([]);
      setActiveDraftSavedAt(null);
      // Immediately update local cache so the new bubble appears without waiting for a network refetch
      if (data?.reply) {
        utils.portfolio.getContactMessages.setData(undefined, prev =>
          prev?.map(m =>
            m.id === vars.id
              ? { ...m, read: true, replies: [...(Array.isArray(m.replies) ? m.replies : []), data.reply] }
              : m
          )
        );
      }
      refresh();
      setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: "smooth" }), 60);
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
        const label = `Synced ${res.syncedCount} new ${res.syncedCount === 1 ? "reply" : "replies"}`;
        setSyncBadge(label);
        toast.success(label);
        refresh();
      } else if (vars?.force) {
        setSyncBadge("Inbox up to date");
        toast.success("Inbox is up to date — no new replies");
      }
    },
    onError: (err, vars) => {
      if (vars?.force) toast.error(err.message || "Could not sync email replies");
    },
  });

  // Live auto-refresh: poll messages every 5s and sync Gmail IMAP replies every 12s while tab is visible
  const syncInFlightRef = useRef(false);
  useEffect(() => {
    syncInFlightRef.current = syncReplies.isPending;
  }, [syncReplies.isPending]);

  useEffect(() => {
    const triggerRefresh = () => {
      if (document.visibilityState !== "visible") return;
      void utils.portfolio.getContactMessages.invalidate();
      void refetchMessages?.();
    };

    const triggerImapSync = () => {
      if (document.visibilityState !== "visible") return;
      if (!emailStatus?.imapConfigured || syncInFlightRef.current) return;
      syncReplies.mutate({ force: false });
    };

    // Run an initial background IMAP sync right away when opening Messages
    triggerImapSync();

    const dbPollTimer = window.setInterval(triggerRefresh, 5_000);
    const imapPollTimer = window.setInterval(triggerImapSync, 12_000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        triggerRefresh();
        triggerImapSync();
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(dbPollTimer);
      window.clearInterval(imapPollTimer);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [emailStatus?.imapConfigured]); // eslint-disable-line react-hooks/exhaustive-deps

  const unreadCount = useMemo(
    () => messages.filter(m => !m.read && !m.archived).length,
    [messages]
  );

  const filteredMessages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return messages
      .filter(m => {
        const replies = Array.isArray(m.replies) ? m.replies : [];
        if (filter === "archived") return Boolean(m.archived);
        if (filter === "unread") return !m.read && !m.archived;
        if (filter === "replied") return !m.archived && replies.length > 0;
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

  // Deep-link from a clicked notification straight into the exact conversation thread
  const lastHandledFocusNonce = useRef<number | null>(null);
  useEffect(() => {
    if (!focusTarget || focusTarget.nonce === lastHandledFocusNonce.current) return;
    const targetId = Number(focusTarget.resourceId);
    if (!Number.isFinite(targetId) || targetId <= 0) return;
    lastHandledFocusNonce.current = focusTarget.nonce;

    const targetMsg = messages.find(m => m.id === targetId);
    setFilter(targetMsg?.archived ? "archived" : "all");
    setSearch("");
    setSelectedId(targetId);
    setMobileShowThread(true);
    if (targetMsg && !targetMsg.read) {
      updateStatus.mutate({ id: targetId, read: true });
    }
  }, [focusTarget, messages]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedReplies = useMemo(() => {
    if (!selectedMessage || !Array.isArray(selectedMessage.replies)) return [];
    return selectedMessage.replies;
  }, [selectedMessage]);

  // Auto-scroll to the latest bubble when new messages arrive in the open conversation
  const prevReplyCountRef = useRef<{ msgId: number | null; count: number }>({ msgId: null, count: 0 });
  useEffect(() => {
    const msgId = selectedMessage?.id ?? null;
    const count = selectedReplies.length;
    if (msgId != null && prevReplyCountRef.current.msgId === msgId && count > prevReplyCountRef.current.count) {
      threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    prevReplyCountRef.current = { msgId, count };
  }, [selectedMessage?.id, selectedReplies.length]);

  // Load saved draft (or reset composer) whenever the selected message changes
  const lastLoadedMsgId = useRef<number | null>(null);
  useEffect(() => {
    if (!selectedMessage) {
      lastLoadedMsgId.current = null;
      return;
    }
    if (lastLoadedMsgId.current === selectedMessage.id) return;
    lastLoadedMsgId.current = selectedMessage.id;

    const draft = readDraft(selectedMessage.id);
    if (draft) {
      setReplySubject(draft.subject || getDefaultReplySubject(selectedMessage.subject));
      setReplyBody(draft.body);
      setIncludeOriginal(draft.includeOriginal);
      setReplyAttachments(draft.attachments ?? []);
      setActiveDraftSavedAt(draft.savedAt);
    } else {
      setReplySubject(getDefaultReplySubject(selectedMessage.subject));
      setReplyBody("");
      setIncludeOriginal(true);
      setReplyAttachments([]);
      setActiveDraftSavedAt(null);
    }
  }, [selectedMessage]);

  const handleSelectMessage = (msg: ContactMsg) => {
    setSelectedId(msg.id);
    setMobileShowThread(true);
    if (!msg.read) {
      updateStatus.mutate({ id: msg.id, read: true });
    }
  };

  const handleAttachFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = MAX_ATTACHMENTS - replyAttachments.length;
    if (remaining <= 0) {
      toast.error(`Maximum ${MAX_ATTACHMENTS} attachments per reply`);
      return;
    }

    const toUpload = Array.from(files).slice(0, remaining);
    setUploadingAttachment(true);
    try {
      const sig = await getUploadSignature.mutateAsync({ folder: "message_attachments" });
      const uploadedList: MessageAttachment[] = [];

      for (const file of toUpload) {
        if (file.size > MAX_ATTACHMENT_BYTES) {
          toast.error(`${file.name} exceeds the 10 MB limit`);
          continue;
        }
        const isImage = file.type.startsWith("image/");
        const resourceType = isImage ? "image" : "raw";
        const formData = new FormData();
        formData.append("file", file);
        formData.append("api_key", sig.apiKey);
        formData.append("timestamp", String(sig.timestamp));
        formData.append("signature", sig.signature);
        formData.append("folder", sig.folder);

        const res = await fetch(
          `https://api.cloudinary.com/v1_1/${sig.cloudName}/${resourceType}/upload`,
          { method: "POST", body: formData }
        );
        if (!res.ok) {
          toast.error(`Failed to upload ${file.name}`);
          continue;
        }
        const data = (await res.json()) as {
          public_id?: string;
          format?: string;
          resource_type?: string;
          secure_url?: string;
          bytes?: number;
        };
        const prefix = `${sig.folder}/`;
        const relativeId = data.public_id?.startsWith(prefix)
          ? data.public_id.slice(prefix.length)
          : data.public_id?.split("/").pop() || file.name;
        const ext = data.format ? `.${data.format}` : "";
        const filename =
          resourceType === "raw"
            ? relativeId
            : ext && !relativeId.toLowerCase().endsWith(ext.toLowerCase())
              ? `${relativeId}${ext}`
              : relativeId;
        const rtQuery = resourceType === "raw" ? "?rt=raw" : "";
        const appUrl = `/media/message_attachments/${filename
          .split("/")
          .map(encodeURIComponent)
          .join("/")}${rtQuery}`;

        uploadedList.push({
          name: file.name,
          url: appUrl,
          contentType: file.type || undefined,
          size: data.bytes ?? file.size,
        });
      }

      if (uploadedList.length > 0) {
        setReplyAttachments(prev => [...prev, ...uploadedList]);
        toast.success(`Attached ${uploadedList.length} ${uploadedList.length === 1 ? "file" : "files"}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not upload attachment");
    } finally {
      setUploadingAttachment(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSaveDraft = () => {
    if (!selectedMessage) return;
    if (!replyBody.trim() && replyAttachments.length === 0) {
      clearDraft(selectedMessage.id);
      setDraftIds(listDraftMessageIds());
      setActiveDraftSavedAt(null);
      toast.info("Empty draft cleared");
      return;
    }
    const savedAt = new Date().toISOString();
    writeDraft(selectedMessage.id, {
      subject: replySubject.trim() || getDefaultReplySubject(selectedMessage.subject),
      body: replyBody,
      includeOriginal,
      attachments: replyAttachments,
      savedAt,
    });
    setDraftIds(listDraftMessageIds());
    setActiveDraftSavedAt(savedAt);
    toast.success("Draft saved");
  };

  const handleSendReply = () => {
    if (!selectedMessage) return;
    const subj = replySubject.trim() || getDefaultReplySubject(selectedMessage.subject);
    if (!replyBody.trim()) {
      toast.error("Please write a reply message");
      return;
    }
    replyMutation.mutate({
      id: selectedMessage.id,
      subject: subj,
      body: replyBody.trim(),
      includeOriginal,
      ...(replyAttachments.length > 0 ? { attachments: replyAttachments } : {}),
    });
  };

  const insertMarkdown = (before: string, after = "", placeholder = "text") => {
    const el = textareaRef.current;
    if (!el) {
      setReplyBody(prev => `${prev}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart ?? replyBody.length;
    const end = el.selectionEnd ?? replyBody.length;
    const selected = replyBody.slice(start, end) || placeholder;
    const next = `${replyBody.slice(0, start)}${before}${selected}${after}${replyBody.slice(end)}`;
    setReplyBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + before.length;
      el.setSelectionRange(cursorStart, cursorStart + selected.length);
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

  const latestActivityTime = useMemo(() => {
    if (!selectedMessage) return "";
    if (selectedReplies.length > 0) {
      return selectedReplies[selectedReplies.length - 1].sentAt;
    }
    return selectedMessage.createdAt;
  }, [selectedMessage, selectedReplies]);

  const providerLabel = emailStatus?.configured
    ? `${emailStatus.provider === "smtp" ? "Gmail SMTP" : "Resend"} · ${emailStatus.fromEmail}`
    : "Email not configured";

  return (
    <div className="backup-page space-y-4">
      {/* TOP BAR HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <h2 className="text-[1.45rem] font-bold tracking-tight text-[var(--backup-text)]">
            Messages
          </h2>
          <div className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2.5 py-1 text-[0.74rem] text-[var(--backup-muted)]">
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{providerLabel}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {emailStatus?.imapConfigured && (
            <Button
              type="button"
              variant="outline"
              className="backup-outline-btn h-9 gap-1.5 px-3 text-[0.8rem]"
              disabled={syncReplies.isPending}
              onClick={() => syncReplies.mutate({ force: true })}
              title="Check portfolio inbox for visitor email replies"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncReplies.isPending ? "animate-spin" : ""}`} />
              <span>{syncReplies.isPending ? "Syncing..." : "Sync Replies"}</span>
            </Button>
          )}
          {syncBadge && (
            <span className="inline-flex h-9 items-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] px-3 text-[0.76rem] font-medium text-[var(--backup-muted)]">
              {syncBadge}
            </span>
          )}
        </div>
      </div>

      {/* UNIFIED SPLIT INBOX CONTAINER */}
      <div className="backup-panel overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* LEFT PANE: Search, Filter Tabs, Message Cards (hidden on mobile when viewing a thread) */}
          <aside className={`${mobileShowThread ? "hidden lg:flex" : "flex"} flex-col border-b border-[var(--backup-line)] lg:col-span-4 lg:border-b-0 lg:border-r xl:col-span-4`}>
            <div className="space-y-3 p-3.5">
              {/* Search */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--backup-muted)]" />
                <Input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search messages..."
                  className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)]/50 pl-9 text-[0.8125rem] text-[var(--backup-text)] placeholder:text-[var(--backup-muted)]"
                />
              </div>

              {/* 4-Tab Segmented Bar: All | Unread (N) | Replied | Archived */}
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-1">
                {(
                  [
                    { key: "all", label: "All" },
                    { key: "unread", label: `Unread (${unreadCount})` },
                    { key: "replied", label: "Replied" },
                    { key: "archived", label: "Archived" },
                  ] as const
                ).map(tab => {
                  const active = filter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilter(tab.key)}
                      className={`truncate rounded-md px-1.5 py-1.5 text-[0.72rem] font-medium transition-colors ${
                        active
                          ? "bg-[var(--backup-surface)] text-[var(--backup-text)] shadow-xs"
                          : "text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Message Cards List */}
            <div className="backup-scroll max-h-[65vh] flex-1 space-y-2 overflow-y-auto px-3.5 pb-3.5 lg:max-h-[620px]">
              {filteredMessages.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--backup-line)] p-8 text-center text-[0.8rem] text-[var(--backup-muted)]">
                  {messages.length === 0
                    ? "No contact messages received yet."
                    : "No messages match this filter."}
                </div>
              ) : (
                filteredMessages.map(msg => {
                  const isSelected = selectedMessage?.id === msg.id;
                  const replies = Array.isArray(msg.replies) ? msg.replies : [];
                  const totalMsgs = 1 + replies.length;
                  const lastReply = replies.length > 0 ? replies[replies.length - 1] : null;
                  const previewText = lastReply ? lastReply.body : msg.message;
                  const previewTime = lastReply ? lastReply.sentAt : msg.createdAt;
                  const hasDraft = draftIds.has(msg.id);

                  const rightBadge = hasDraft
                    ? "Draft"
                    : totalMsgs > 1
                      ? `${totalMsgs} msgs`
                      : !msg.read
                        ? "Unread"
                        : null;

                  return (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => handleSelectMessage(msg)}
                      className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                        isSelected
                          ? "border-[var(--backup-text)]/55 bg-[var(--backup-soft)] shadow-xs"
                          : "border-[var(--backup-line)] bg-[var(--backup-surface)] hover:border-[var(--backup-text)]/25 hover:bg-[var(--backup-soft)]/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {!msg.read && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--backup-text)]" />
                          )}
                          <p className={`truncate text-[0.84rem] text-[var(--backup-text)] ${!msg.read ? "font-bold" : "font-semibold"}`}>
                            {msg.name}
                          </p>
                        </div>
                        <span className="shrink-0 text-[0.7rem] text-[var(--backup-muted)]">
                          {formatListTime(previewTime)}
                        </span>
                      </div>

                      <p className="mt-1 truncate text-[0.78rem] font-medium text-[var(--backup-text)]/90">
                        {msg.subject}
                      </p>

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <p className="line-clamp-1 text-[0.74rem] text-[var(--backup-muted)]">
                          {previewText}
                        </p>
                        {rightBadge && (
                          <span className="shrink-0 rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.5 text-[0.66rem] font-medium text-[var(--backup-muted)]">
                            {rightBadge}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* RIGHT PANE: Thread Header + Black & White Chat Bubbles + Inline Reply Composer */}
          <section className={`${mobileShowThread ? "flex" : "hidden lg:flex"} min-h-[540px] flex-col lg:col-span-8 xl:col-span-8`}>
            {selectedMessage ? (
              <>
                {/* Thread Header */}
                <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[var(--backup-line)] px-4 py-3.5 sm:px-5 sm:py-4">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      onClick={() => setMobileShowThread(false)}
                      className="mt-0.5 h-8 w-8 shrink-0 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)] lg:hidden"
                      title="Back to messages"
                      aria-label="Back to messages"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="truncate text-[1rem] font-bold text-[var(--backup-text)] sm:text-[1.05rem]">
                        {selectedMessage.subject}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.74rem] text-[var(--backup-muted)] sm:text-[0.76rem]">
                        <span className="truncate">
                          {selectedMessage.name} &lt;{selectedMessage.email}&gt;
                        </span>
                        <span>·</span>
                        <span>{formatHeaderTime(latestActivityTime)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                      title={selectedMessage.archived ? "Unarchive" : "Archive"}
                      onClick={() =>
                        updateStatus.mutate({
                          id: selectedMessage.id,
                          archived: !selectedMessage.archived,
                        })
                      }
                    >
                      <Archive className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                      title={selectedMessage.read ? "Mark as Unread" : "Mark as Read"}
                      onClick={() =>
                        updateStatus.mutate({
                          id: selectedMessage.id,
                          read: !selectedMessage.read,
                        })
                      }
                    >
                      {selectedMessage.read ? <Mail className="h-4 w-4" /> : <MailOpen className="h-4 w-4" />}
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                      title="Copy sender email"
                      onClick={() => void handleCopyEmail(selectedMessage.email)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-destructive"
                      title="Delete conversation"
                      onClick={() => setDeleteTarget(selectedMessage)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Conversation Thread Bubbles (Black & White Chat Shapes for Light & Dark Mode) */}
                <div className="backup-scroll max-h-[380px] flex-1 space-y-3.5 overflow-y-auto bg-[var(--backup-soft)]/35 px-4 py-4 sm:px-5 lg:max-h-[420px]">
                  {/* Original Visitor Contact Form Bubble (Left — White in Light Mode / Dark in Dark Mode) */}
                  <div className="mr-auto max-w-[90%] rounded-2xl rounded-bl-sm border border-[var(--backup-line)] bg-[var(--backup-surface)] px-4 py-3.5 text-[var(--backup-text)] shadow-xs sm:max-w-[80%]">
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-[0.72rem]">
                      <span className="font-semibold text-[var(--backup-text)]">
                        {selectedMessage.name}{" "}
                        <span className="font-normal text-[var(--backup-muted)]">· Contact Form</span>
                      </span>
                      <span className="shrink-0 text-[0.68rem] text-[var(--backup-muted)]">
                        {formatBubbleTime(selectedMessage.createdAt)}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-[0.84rem] leading-relaxed text-[var(--backup-text)]">
                      {selectedMessage.message}
                    </p>
                  </div>

                  {/* Outbound (Inverted Solid B&W Bubble) & Inbound (Surface B&W Bubble) */}
                  {selectedReplies.map((reply, idx) => {
                    const isOutbound = reply.direction === "outbound";
                    const isNewestInbound = !isOutbound && idx === selectedReplies.length - 1;
                    const attachments = Array.isArray(reply.attachments) ? reply.attachments : [];
                    return (
                      <div
                        key={reply.id}
                        className={`max-w-[90%] rounded-2xl px-4 py-3.5 shadow-xs sm:max-w-[80%] ${
                          isOutbound
                            ? "ml-auto rounded-br-sm bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                            : "mr-auto rounded-bl-sm border border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-text)]"
                        }`}
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-3 text-[0.72rem]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold">
                              {isOutbound ? "You" : reply.senderName}
                            </span>
                            <span className={isOutbound ? "opacity-70" : "text-[var(--backup-muted)]"}>
                              · {isOutbound ? "Portfolio Email" : "Email Reply"}
                            </span>
                            {isNewestInbound && (
                              <span className="rounded-full bg-[var(--backup-primary-bg)] px-2 py-0.5 text-[0.64rem] font-semibold text-[var(--backup-primary-fg)]">
                                New
                              </span>
                            )}
                          </div>
                          <span className={`shrink-0 text-[0.68rem] ${isOutbound ? "opacity-70" : "text-[var(--backup-muted)]"}`}>
                            {formatBubbleTime(reply.sentAt)}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-[0.84rem] leading-relaxed">
                          {reply.body}
                        </p>
                        <AttachmentList attachments={attachments} inverted={isOutbound} />
                      </div>
                    );
                  })}
                  <div ref={threadEndRef} />
                </div>

                {/* Inline Reply Composer Dock */}
                <div className="border-t border-[var(--backup-line)] bg-[var(--backup-surface)] px-4 py-4 sm:px-5">
                  {/* Hidden file input for attachments */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={e => void handleAttachFiles(e.target.files)}
                  />

                  {/* From & Subject */}
                  <div className="mb-3 space-y-1 text-[0.78rem]">
                    <div className="flex flex-wrap items-center gap-2 text-[var(--backup-muted)]">
                      <span>From:</span>
                      <span className="truncate font-medium text-[var(--backup-text)]">
                        {emailStatus?.configured ? emailStatus.fromEmail : "Not configured"}
                      </span>
                      {activeDraftSavedAt && (
                        <span className="ml-auto inline-flex items-center gap-1 rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.5 text-[0.68rem] text-[var(--backup-muted)]">
                          <FileEdit className="h-2.5 w-2.5" />
                          Draft saved {formatBubbleTime(activeDraftSavedAt)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 text-[var(--backup-muted)]">Subject:</span>
                      <input
                        type="text"
                        value={replySubject}
                        onChange={e => setReplySubject(e.target.value)}
                        disabled={replyMutation.isPending}
                        className="w-full bg-transparent text-[0.8rem] font-semibold text-[var(--backup-text)] outline-none placeholder:text-[var(--backup-muted)]"
                        placeholder={getDefaultReplySubject(selectedMessage.subject)}
                      />
                    </div>
                  </div>

                  {/* Pending Outbound Attachments */}
                  {replyAttachments.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap gap-1.5">
                      {replyAttachments.map((att, idx) => (
                        <span
                          key={`${att.url}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2.5 py-1 text-[0.74rem] text-[var(--backup-text)]"
                        >
                          {isImageAttachment(att) ? (
                            <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[var(--backup-muted)]" />
                          ) : (
                            <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--backup-muted)]" />
                          )}
                          <span className="max-w-[160px] truncate">{att.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setReplyAttachments(prev => prev.filter((_, i) => i !== idx))
                            }
                            className="rounded p-0.5 text-[var(--backup-muted)] hover:text-destructive"
                            title="Remove attachment"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Reply Textarea */}
                  <textarea
                    ref={textareaRef}
                    rows={3}
                    value={replyBody}
                    onChange={e => setReplyBody(e.target.value)}
                    disabled={replyMutation.isPending}
                    placeholder="Type your reply here... (Markdown supported · Social links from your Profile are attached automatically)"
                    className="backup-scroll w-full resize-y rounded-xl border border-[var(--backup-line)] bg-[var(--backup-soft)]/50 px-3.5 py-2.5 text-[0.84rem] text-[var(--backup-text)] placeholder:text-[var(--backup-muted)] focus:border-[var(--backup-text)]/40 focus:outline-none"
                  />

                  {/* Bottom Toolbar: Include Quote Toggle | Attach + Markdown + Save Draft + Send Reply */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2.5 select-none">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={includeOriginal}
                        disabled={replyMutation.isPending}
                        onClick={() => setIncludeOriginal(prev => !prev)}
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                          includeOriginal
                            ? "border-[var(--backup-primary-bg)] bg-[var(--backup-primary-bg)]"
                            : "border-[var(--backup-line)] bg-[var(--backup-soft)]"
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                            includeOriginal
                              ? "translate-x-4 bg-[var(--backup-primary-fg)]"
                              : "translate-x-0.5 bg-[var(--backup-muted)]"
                          }`}
                        />
                      </button>
                      <span className="text-[0.76rem] text-[var(--backup-muted)]">
                        Include original quote
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {/* Attach & Markdown quick-format icons */}
                      <div className="mr-1 flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={replyMutation.isPending || uploadingAttachment || replyAttachments.length >= MAX_ATTACHMENTS}
                          className="rounded-md p-1.5 text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)] disabled:opacity-40"
                          title="Attach files (max 5, 10 MB each)"
                        >
                          {uploadingAttachment ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Paperclip className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => insertMarkdown("**", "**", "bold")}
                          disabled={replyMutation.isPending}
                          className="rounded-md p-1.5 text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                          title="Bold"
                        >
                          <Bold className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => insertMarkdown("*", "*", "italic")}
                          disabled={replyMutation.isPending}
                          className="rounded-md p-1.5 text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                          title="Italic"
                        >
                          <Italic className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => insertMarkdown("[", "](https://)", "link")}
                          disabled={replyMutation.isPending}
                          className="rounded-md p-1.5 text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                          title="Insert link"
                        >
                          <Link2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => insertMarkdown("`", "`", "code")}
                          disabled={replyMutation.isPending}
                          className="rounded-md p-1.5 text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                          title="Inline code"
                        >
                          <Code className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Save Draft Button */}
                      <Button
                        type="button"
                        variant="outline"
                        className="backup-outline-btn h-8 gap-1.5 px-3 text-[0.78rem]"
                        disabled={replyMutation.isPending}
                        onClick={handleSaveDraft}
                      >
                        <FileEdit className="h-3.5 w-3.5" />
                        <span>Save Draft</span>
                      </Button>

                      {/* Send Reply Button */}
                      <Button
                        type="button"
                        className="backup-primary-btn h-8 gap-1.5 px-3.5 text-[0.78rem]"
                        disabled={replyMutation.isPending || uploadingAttachment || !emailStatus?.configured || !replyBody.trim()}
                        onClick={handleSendReply}
                      >
                        {replyMutation.isPending ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Sending...</span>
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            <span>Send Reply</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-12 text-center text-[0.82rem] text-[var(--backup-muted)]">
                <Mail className="mb-2.5 h-8 w-8 opacity-40" />
                <p>Select a conversation to view messages and reply.</p>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* DELETE CONFIRMATION */}
      <Dialog open={deleteTarget !== null} onOpenChange={open => { if (!open) setDeleteTarget(null); }}>
        <DialogContent className="border-border bg-card text-card-foreground sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Conversation</DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete the conversation with{" "}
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
