import { useEffect, useMemo, useRef, useState } from "react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import {
  BLOG_CATEGORIES,
  normalizeBlogCategory,
  type BlogAttachment,
  type BlogAttachmentKind,
  type BlogCategory,
} from "@shared/const";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { MediaUploadInput } from "@/features/admin/components/MediaUploadInput";
import { AdminLoadingState } from "@/features/admin/components/AdminLoadingState";
import { Streamdown } from "streamdown";
import { toast } from "sonner";
import { getFriendlyErrorMessage } from "@/lib/friendlyError";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Bold,
  BookOpen,
  Calendar,
  Clock,
  Code,
  ExternalLink,
  Eye,
  FileText,
  Heading2,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  Quote,
  Search,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from "lucide-react";

type AdminBlogPost = RouterOutputs["portfolio"]["getAdminBlogPosts"][number];
type BlogStatus = "Draft" | "Published" | "Archived";

function resolveStatus(post: AdminBlogPost): BlogStatus {
  if (post.status === "Draft" || post.status === "Published" || post.status === "Archived") {
    return post.status;
  }
  return post.published === false ? "Draft" : "Published";
}

function estimateReadTime(content: string) {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.ceil(words / 200));
  return `${mins} min read`;
}

const ATTACHMENT_ACCEPT =
  "image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation";

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const MAX_ATTACHMENTS_PER_POST = 15;

function detectAttachmentKind(file: File): BlogAttachmentKind | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (file.type.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(ext)) return "image";
  if (file.type === "application/pdf" || ext === "pdf") return "pdf";
  if (ext === "doc" || ext === "docx" || file.type.includes("word")) return "word";
  if (ext === "xls" || ext === "xlsx" || ext === "csv" || file.type.includes("spreadsheet") || file.type.includes("excel")) return "excel";
  if (ext === "ppt" || ext === "pptx" || file.type.includes("presentation") || file.type.includes("powerpoint")) return "powerpoint";
  return null;
}

function attachmentBadgeLabel(kind: BlogAttachmentKind) {
  switch (kind) {
    case "pdf": return "PDF";
    case "word": return "DOCX";
    case "excel": return "XLSX";
    case "powerpoint": return "PPTX";
    case "image": return "IMG";
    default: return "FILE";
  }
}

function getAttachmentPreviewSrc(att: BlogAttachment): string | null {
  if (att.kind === "image") return att.url;
  if (att.kind === "pdf" && att.url.startsWith("/media/") && !att.url.includes("rt=raw")) {
    return att.url.includes("?") ? `${att.url}&preview=1` : `${att.url}?preview=1`;
  }
  return null;
}

function formatBytes(bytes: number) {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / 1024 ** idx;
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

export function BlogTab({
  blogPosts,
  refetchBlog,
  focusTarget,
}: {
  blogPosts: RouterOutputs["portfolio"]["getAdminBlogPosts"];
  refetchBlog: () => unknown;
  focusTarget?: { resourceId: string; nonce: number } | null;
}) {
  const [view, setView] = useState<"list" | "form" | "comments">("list");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | BlogStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"latest" | "likes" | "comments" | "title">("latest");
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [failedAttachmentThumbs, setFailedAttachmentThumbs] = useState<Record<string, boolean>>({});
  const [coverPreviewError, setCoverPreviewError] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminBlogPost | null>(null);

  // Form state
  const [blogId, setBlogId] = useState<number | undefined>();
  const [blogTitle, setBlogTitle] = useState("");
  const [blogSlug, setBlogSlug] = useState("");
  const [blogExternalUrl, setBlogExternalUrl] = useState("");
  const [blogSummary, setBlogSummary] = useState("");
  const [blogContent, setBlogContent] = useState("");
  const [blogCategory, setBlogCategory] = useState<BlogCategory>("DevOps & Cloud");
  const [blogTags, setBlogTags] = useState("");
  const [blogCoverImage, setBlogCoverImage] = useState("");
  const [blogAttachments, setBlogAttachments] = useState<BlogAttachment[]>([]);
  const [isUploadingAttachments, setIsUploadingAttachments] = useState(false);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [blogReadTime, setBlogReadTime] = useState("");
  const [blogStatus, setBlogStatus] = useState<BlogStatus>("Published");
  const [editorMode, setEditorMode] = useState<"write" | "preview">("write");

  const getUploadSignature = trpc.portfolio.getMediaUploadSignature.useMutation();
  const deleteMediaByUrl = trpc.portfolio.deleteMediaByUrl.useMutation();

  // Comments moderation state
  const utils = trpc.useUtils();
  const [commentPostFilter, setCommentPostFilter] = useState<string>("all");
  const [commentSearch, setCommentSearch] = useState("");
  const [replyContent, setReplyContent] = useState("");

  const commentsQuery = trpc.portfolio.getAdminBlogComments.useQuery(
    commentPostFilter === "all" ? undefined : { blogId: Number(commentPostFilter) },
    { enabled: view === "comments" }
  );

  // Deep-link from a clicked blog comment notification straight to Comments filtered to that exact post
  const lastFocusNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!focusTarget || focusTarget.nonce === lastFocusNonceRef.current) return;
    lastFocusNonceRef.current = focusTarget.nonce;
    const postId = Number(focusTarget.resourceId);
    setView("comments");
    setCommentPostFilter(Number.isFinite(postId) && postId > 0 ? String(postId) : "all");
    setCommentSearch("");
  }, [focusTarget]);

  const resetForm = () => {
    setBlogId(undefined);
    setBlogTitle("");
    setBlogSlug("");
    setBlogExternalUrl("");
    setBlogSummary("");
    setBlogContent("");
    setBlogCategory("DevOps & Cloud");
    setBlogTags("");
    setBlogCoverImage("");
    setBlogAttachments([]);
    setCoverPreviewError(false);
    setBlogReadTime("");
    setBlogStatus("Published");
    setEditorMode("write");
  };

  const openCreateForm = () => {
    resetForm();
    setView("form");
  };

  const openEditForm = (post: AdminBlogPost) => {
    setBlogId(post.id);
    setBlogTitle(post.title);
    setBlogSlug(post.slug);
    setBlogExternalUrl(post.externalUrl ?? "");
    setBlogSummary(post.summary ?? "");
    setBlogContent(post.content ?? "");
    setBlogCategory(normalizeBlogCategory(post.category));
    setBlogTags(post.tags ?? "");
    setBlogCoverImage(post.coverImage ?? "");
    setBlogAttachments(Array.isArray(post.attachments) ? post.attachments : []);
    setCoverPreviewError(false);
    setBlogReadTime(post.readTime || "");
    setBlogStatus(resolveStatus(post));
    setEditorMode("write");
    setView("form");
  };

  const insertMarkdown = (before: string, after = "", placeholder = "text") => {
    const textarea = contentTextareaRef.current;
    if (!textarea) {
      setBlogContent(prev => `${prev}${before}${placeholder}${after}`);
      return;
    }
    const start = textarea.selectionStart ?? blogContent.length;
    const end = textarea.selectionEnd ?? blogContent.length;
    const selected = blogContent.slice(start, end) || placeholder;
    const next = `${blogContent.slice(0, start)}${before}${selected}${after}${blogContent.slice(end)}`;
    setBlogContent(next);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursorStart = start + before.length;
      textarea.setSelectionRange(cursorStart, cursorStart + selected.length);
    });
  };

  const handleUploadAttachments = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    if (blogAttachments.length + files.length > MAX_ATTACHMENTS_PER_POST) {
      toast.error(`You can attach up to ${MAX_ATTACHMENTS_PER_POST} files per blog post.`);
      return;
    }

    setIsUploadingAttachments(true);
    const uploaded: BlogAttachment[] = [];
    try {
      for (const file of files) {
        const kind = detectAttachmentKind(file);
        if (!kind) {
          toast.error(`Unsupported file type: ${file.name}. Allowed: Image, PDF, Word, Excel, PowerPoint.`);
          continue;
        }
        if (file.size > MAX_ATTACHMENT_BYTES) {
          toast.error(`${file.name} exceeds the 20 MB limit.`);
          continue;
        }

        const sig = await getUploadSignature.mutateAsync({ folder: "blog_attachments" });
        const formData = new FormData();
        formData.append("file", file);
        formData.append("api_key", sig.apiKey);
        formData.append("timestamp", String(sig.timestamp));
        formData.append("signature", sig.signature);
        formData.append("folder", sig.folder);

        const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/auto/upload`, {
          method: "POST",
          body: formData,
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody?.error?.message || `Failed to upload ${file.name}`);
        }
        const data = await res.json();
        const prefix = `${sig.folder}/`;
        const rawId =
          typeof data.public_id === "string" && data.public_id.startsWith(prefix)
            ? data.public_id.slice(prefix.length)
            : String(data.public_id ?? "").split("/").pop() ?? "";
        const resourceType = String(data.resource_type ?? "raw");
        const format = typeof data.format === "string" ? data.format : "";
        const filename =
          resourceType === "raw" || !format || rawId.endsWith(`.${format}`)
            ? rawId
            : `${rawId}.${format}`;
        const rtQuery = resourceType !== "image" ? `?rt=${resourceType}` : "";
        const cleanUrl = filename
          ? `/media/blog_attachments/${filename.split("/").map(encodeURIComponent).join("/")}${rtQuery}`
          : String(data.secure_url ?? "");

        uploaded.push({
          name: file.name,
          url: cleanUrl,
          mimeType: file.type || "application/octet-stream",
          size: file.size,
          kind,
        });
      }

      if (uploaded.length > 0) {
        setBlogAttachments(prev => [...prev, ...uploaded]);
        toast.success(`Attached ${uploaded.length} file${uploaded.length === 1 ? "" : "s"}`);
      }
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Could not upload attachment."));
    } finally {
      setIsUploadingAttachments(false);
    }
  };

  const handleRemoveAttachment = async (target: BlogAttachment) => {
    setBlogAttachments(prev => prev.filter(item => item.url !== target.url));
    if (!blogId) {
      await deleteMediaByUrl.mutateAsync({ url: target.url }).catch(() => {});
    }
  };

  const upsertBlogPost = trpc.portfolio.upsertBlogPost.useMutation({
    onSuccess: () => {
      toast.success(blogId ? "Blog post updated" : "Blog post saved");
      void refetchBlog();
      resetForm();
      setView("list");
    },
    onError: (err) => toast.error(getFriendlyErrorMessage(err, "Could not save blog post.")),
  });

  const deleteBlogPost = trpc.portfolio.deleteBlogPost.useMutation({
    onSuccess: () => {
      toast.success("Blog post deleted");
      setDeleteTarget(null);
      void refetchBlog();
      void utils.portfolio.getAdminBlogComments.invalidate();
      if (view === "comments") void commentsQuery.refetch();
    },
    onError: (err) => toast.error(getFriendlyErrorMessage(err, "Could not delete blog post.")),
  });

  const addAdminReply = trpc.portfolio.addAdminBlogComment.useMutation({
    onSuccess: () => {
      toast.success("Author reply posted");
      setReplyContent("");
      void utils.portfolio.getAdminBlogComments.invalidate();
      void commentsQuery.refetch();
      void refetchBlog();
    },
    onError: (err) => toast.error(getFriendlyErrorMessage(err, "Could not post reply.")),
  });

  const deleteComment = trpc.portfolio.deleteBlogComment.useMutation({
    onSuccess: () => {
      toast.success("Comment deleted");
      void utils.portfolio.getAdminBlogComments.invalidate();
      void commentsQuery.refetch();
      void refetchBlog();
    },
    onError: (err) => toast.error(getFriendlyErrorMessage(err, "Could not delete comment.")),
  });

  const stats = useMemo(() => {
    const published = blogPosts.filter(p => resolveStatus(p) === "Published").length;
    const drafts = blogPosts.filter(p => resolveStatus(p) === "Draft").length;
    const archived = blogPosts.filter(p => resolveStatus(p) === "Archived").length;
    const totalComments = blogPosts.reduce((sum, p) => sum + (p.commentCount ?? 0), 0);
    const totalLikes = blogPosts.reduce((sum, p) => sum + (p.likes ?? 0), 0);
    return { total: blogPosts.length, published, drafts, archived, totalComments, totalLikes };
  }, [blogPosts]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blogPosts
      .filter(p => statusFilter === "all" || resolveStatus(p) === statusFilter)
      .filter(p => categoryFilter === "all" || normalizeBlogCategory(p.category) === categoryFilter)
      .filter(p => {
        if (!q) return true;
        return [p.title, p.summary, p.category, p.tags].some(v => v?.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (sortBy === "title") return a.title.localeCompare(b.title);
        if (sortBy === "likes") return (b.likes ?? 0) - (a.likes ?? 0);
        if (sortBy === "comments") return (b.commentCount ?? 0) - (a.commentCount ?? 0);
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [blogPosts, search, statusFilter, categoryFilter, sortBy]);

  const featuredPost = useMemo(() => {
    return (
      filteredPosts.find(p => resolveStatus(p) === "Published") ??
      filteredPosts[0] ??
      blogPosts.find(p => resolveStatus(p) === "Published") ??
      blogPosts[0] ??
      null
    );
  }, [filteredPosts, blogPosts]);

  const filteredComments = useMemo(() => {
    const list = commentsQuery.data ?? [];
    const q = commentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(c =>
      [c.name, c.content, c.postTitle].some(v => v?.toLowerCase().includes(q))
    );
  }, [commentsQuery.data, commentSearch]);

  const parsedTagPills = useMemo(() => {
    return blogTags
      .split(",")
      .map(t => t.trim())
      .filter(Boolean);
  }, [blogTags]);

  const submitPost = (overrideStatus?: BlogStatus) => {
    if (!blogTitle.trim() || !blogSummary.trim() || !blogContent.trim()) {
      toast.error("Title, Category, Summary, and Content are required");
      return;
    }
    upsertBlogPost.mutate({
      id: blogId,
      title: blogTitle.trim(),
      slug: blogSlug || undefined,
      summary: blogSummary.trim(),
      content: blogContent,
      category: blogCategory,
      tags: blogTags.trim() || null,
      coverImage: blogCoverImage.trim() || null,
      externalUrl: blogExternalUrl.trim() || null,
      attachments: blogAttachments,
      status: overrideStatus ?? blogStatus,
      readTime: blogReadTime.trim() || estimateReadTime(blogContent),
    });
  };

  const handleSavePost = (e: React.FormEvent) => {
    e.preventDefault();
    submitPost();
  };

  const handleReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (commentPostFilter === "all" || !replyContent.trim()) return;
    addAdminReply.mutate({
      blogId: Number(commentPostFilter),
      content: replyContent.trim(),
    });
  };

  return (
    <div className="backup-page space-y-4">
      {/* CREATE / EDIT POST VIEW */}
      {view === "form" ? (
        <form onSubmit={handleSavePost} className="space-y-4">
          {/* Top Action Header (Matches Mockups 2 & 3) */}
          <div className="space-y-3">
            <div>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setView("list");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-surface)] px-3 py-1.5 text-[0.8125rem] font-medium text-[var(--backup-text)] transition-colors hover:bg-[var(--backup-soft)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Posts</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-[1.5rem] font-bold leading-[1.8rem] tracking-[-0.025em] text-[var(--backup-text)]">
                    {blogId ? "Edit Blog Post" : "Add Blog Post"}
                  </h2>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.72rem] font-semibold ${
                      blogStatus === "Published"
                        ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                        : "border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-muted)]"
                    }`}
                  >
                    {blogStatus}
                  </span>
                </div>
                <p className="mt-1 text-[0.8125rem] leading-[1.25rem] text-[var(--backup-muted)]">
                  Fill in article details, choose a category, and write Markdown content.
                </p>
              </div>
            </div>
          </div>

          {/* 2-Column Editor Layout */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* LEFT COLUMN: Title, Summary, Markdown Content */}
            <section className="backup-panel p-5 space-y-4 lg:col-span-7 xl:col-span-8">
              <div className="space-y-1.5">
                <Label className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                  Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  value={blogTitle}
                  onChange={e => setBlogTitle(e.target.value)}
                  placeholder="e.g. Architecting Resilient Multi-Region Kubernetes Failover"
                  className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                  Summary <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  value={blogSummary}
                  onChange={e => setBlogSummary(e.target.value)}
                  placeholder="Short summary shown on the Home Page blog card..."
                  rows={3}
                  className="border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem] text-[var(--backup-text)] resize-none"
                  required
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-[0.78rem] font-semibold text-[var(--backup-text)]">
                    Content <span className="text-destructive">*</span>{" "}
                    <span className="font-normal text-[var(--backup-muted)]">(Markdown supported)</span>
                  </Label>
                  <div className="inline-flex rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-0.5 text-[0.78rem]">
                    <button
                      type="button"
                      onClick={() => setEditorMode("write")}
                      className={`rounded-md px-3 py-1 font-medium transition-colors ${
                        editorMode === "write"
                          ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                          : "text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                      }`}
                    >
                      Write
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode("preview")}
                      className={`inline-flex items-center gap-1 rounded-md px-3 py-1 font-medium transition-colors ${
                        editorMode === "preview"
                          ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                          : "text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                  </div>
                </div>

                {editorMode === "write" ? (
                  <div className="overflow-hidden rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                    {/* Markdown Toolbar */}
                    <div className="flex flex-wrap items-center gap-0.5 border-b border-[var(--backup-line)] bg-[var(--backup-surface)] px-2 py-1.5">
                      <button
                        type="button"
                        title="Bold"
                        onClick={() => insertMarkdown("**", "**", "bold text")}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                      >
                        <Bold className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Italic"
                        onClick={() => insertMarkdown("*", "*", "italic text")}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                      >
                        <Italic className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Heading"
                        onClick={() => insertMarkdown("## ", "", "Section Heading")}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                      >
                        <Heading2 className="h-3.5 w-3.5" />
                      </button>
                      <span className="mx-1 h-4 w-px bg-[var(--backup-line)]" />
                      <button
                        type="button"
                        title="Link"
                        onClick={() => insertMarkdown("[", "](https://)", "link text")}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Inline Code"
                        onClick={() => insertMarkdown("`", "`", "code")}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                      >
                        <Code className="h-3.5 w-3.5" />
                      </button>
                      <span className="mx-1 h-4 w-px bg-[var(--backup-line)]" />
                      <button
                        type="button"
                        title="Bullet List"
                        onClick={() => insertMarkdown("- ", "", "list item")}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                      >
                        <List className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Numbered List"
                        onClick={() => insertMarkdown("1. ", "", "list item")}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                      >
                        <ListOrdered className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Blockquote"
                        onClick={() => insertMarkdown("> ", "", "quote")}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                      >
                        <Quote className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <Textarea
                      ref={contentTextareaRef}
                      className="backup-scroll min-h-[340px] border-0 bg-transparent font-mono text-[0.8125rem] leading-relaxed text-[var(--backup-text)] focus-visible:ring-0"
                      value={blogContent}
                      onChange={e => setBlogContent(e.target.value)}
                      placeholder="## Introduction&#10;&#10;Write your article in Markdown..."
                      required
                    />
                  </div>
                ) : (
                  <div className="backup-scroll prose dark:prose-invert min-h-[380px] max-h-[520px] max-w-none overflow-y-auto rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-5">
                    {blogContent.trim() ? (
                      <Streamdown>{blogContent}</Streamdown>
                    ) : (
                      <p className="text-sm italic text-[var(--backup-muted)]">Nothing to preview yet.</p>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* RIGHT COLUMN: Post Settings, Cover Image, Attached Documents */}
            <div className="space-y-4 lg:col-span-5 xl:col-span-4">
              {/* Post Settings Card */}
              <section className="backup-panel p-4 space-y-3.5">
                <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Post Settings</h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-[0.78rem] text-[var(--backup-muted)]">Status</Label>
                    <Select value={blogStatus} onValueChange={(val: BlogStatus) => setBlogStatus(val)}>
                      <SelectTrigger className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Published">Published</SelectItem>
                        <SelectItem value="Draft">Draft</SelectItem>
                        <SelectItem value="Archived">Archived</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[0.78rem] text-[var(--backup-muted)]">
                      Category <span className="text-destructive">*</span>
                    </Label>
                    <Select value={blogCategory} onValueChange={(val: BlogCategory) => setBlogCategory(val)}>
                      <SelectTrigger className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BLOG_CATEGORIES.map(cat => (
                          <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-[0.78rem] text-[var(--backup-muted)]">Read Time (Optional)</Label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={blogReadTime}
                        onChange={e => setBlogReadTime(e.target.value)}
                        placeholder="5 min read"
                        className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                      />
                      <button
                        type="button"
                        onClick={() => setBlogReadTime(estimateReadTime(blogContent))}
                        className="h-9 shrink-0 rounded-md border border-[var(--backup-line)] bg-[var(--backup-surface)] px-2 text-[0.75rem] font-medium text-[var(--backup-text)] hover:bg-[var(--backup-soft)]"
                        title="Auto-estimate read time from content"
                      >
                        Auto
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[0.78rem] text-[var(--backup-muted)]">URL (Optional)</Label>
                    <Input
                      type="url"
                      value={blogExternalUrl}
                      onChange={e => setBlogExternalUrl(e.target.value)}
                      placeholder="https://medium.com/..."
                      className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[0.78rem] text-[var(--backup-muted)]">Tags (Optional, comma-separated)</Label>
                  <Input
                    value={blogTags}
                    onChange={e => setBlogTags(e.target.value)}
                    placeholder="Kubernetes, DevOps, Cloud"
                    className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] text-[0.8125rem]"
                  />
                  {parsedTagPills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {parsedTagPills.map((tag, i) => (
                        <span
                          key={i}
                          className="rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-[0.72rem] font-medium text-[var(--backup-text)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Cover Image Card */}
              <section className="backup-panel p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">
                    Cover Image <span className="text-[0.75rem] font-normal text-[var(--backup-muted)]">(Optional)</span>
                  </h3>
                </div>

                <MediaUploadInput
                  value={blogCoverImage}
                  onChange={(url) => {
                    setBlogCoverImage(url);
                    setCoverPreviewError(false);
                  }}
                  folder="blog"
                  accept="image/*"
                  cropImage
                  circleCrop={false}
                  cropAspectRatio={16 / 9}
                  cropOutputSizes={[960, 1280, 1600]}
                  cropTitle="Crop & resize blog cover image"
                  cropDescription="Move the image to frame a 16:9 blog cover, adjust the zoom, and choose the output resolution."
                  placeholder="Upload or paste image URL..."
                />

                {blogCoverImage.trim() && (
                  <div className="overflow-hidden rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                    {coverPreviewError ? (
                      <div className="flex h-32 flex-col items-center justify-center gap-1.5 px-3 text-center text-[0.78rem] text-[var(--backup-muted)]">
                        <ImageIcon className="h-5 w-5" />
                        <span>Could not load preview. Check the URL or upload another image.</span>
                      </div>
                    ) : (
                      <img
                        src={blogCoverImage}
                        alt="Cover preview"
                        className="block h-auto w-full object-contain"
                        onError={() => setCoverPreviewError(true)}
                      />
                    )}
                  </div>
                )}
              </section>

              {/* Attached Documents Card */}
              <section className="backup-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-1.5 text-[0.95rem] font-bold text-[var(--backup-text)]">
                      <Paperclip className="h-3.5 w-3.5" />
                      <span>Attached Documents &amp; Files</span>
                    </h3>
                    <p className="mt-0.5 text-[0.75rem] text-[var(--backup-muted)]">
                      Optional · Images, PDF, Word, Excel, or PowerPoint (up to 20 MB each).
                    </p>
                  </div>
                  <div>
                    <input
                      ref={attachmentInputRef}
                      type="file"
                      multiple
                      accept={ATTACHMENT_ACCEPT}
                      className="hidden"
                      onChange={e => {
                        void handleUploadAttachments(e.target.files);
                        e.target.value = "";
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="backup-outline-btn h-8 shrink-0 px-2.5 text-[0.78rem]"
                      disabled={isUploadingAttachments}
                      onClick={() => attachmentInputRef.current?.click()}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{isUploadingAttachments ? "Uploading..." : "Attach Files"}</span>
                    </Button>
                  </div>
                </div>

                {blogAttachments.length > 0 && (
                  <div className="space-y-2">
                    {blogAttachments.map(att => {
                      const thumbSrc = !failedAttachmentThumbs[att.url] ? getAttachmentPreviewSrc(att) : null;
                      return (
                        <div
                          key={att.url}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-2"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {thumbSrc ? (
                              <img
                                src={thumbSrc}
                                alt={att.name}
                                className="h-9 w-9 shrink-0 rounded border border-[var(--backup-line)] bg-white object-cover"
                                onError={() => setFailedAttachmentThumbs(prev => ({ ...prev, [att.url]: true }))}
                              />
                            ) : (
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[var(--backup-line)] bg-[var(--backup-surface)] text-[10px] font-bold tracking-wider text-[var(--backup-text)]">
                                {attachmentBadgeLabel(att.kind)}
                              </span>
                            )}
                          <div className="min-w-0">
                            <p className="truncate text-[0.8125rem] font-medium text-[var(--backup-text)]" title={att.name}>
                              {att.name}
                            </p>
                            <p className="text-[0.72rem] text-[var(--backup-muted)]">{formatBytes(att.size)}</p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                            title="Open file"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleRemoveAttachment(att)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:text-destructive"
                            title="Remove attachment"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Bottom Form Action Bar */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="backup-outline-btn"
              disabled={upsertBlogPost.isPending}
              onClick={() => {
                resetForm();
                setView("list");
              }}
            >
              Cancel
            </Button>
            {blogStatus !== "Draft" && (
              <Button
                type="button"
                variant="outline"
                className="backup-outline-btn"
                disabled={upsertBlogPost.isPending}
                onClick={() => submitPost("Draft")}
              >
                Save Draft
              </Button>
            )}
            <Button
              type="submit"
              className="backup-primary-btn"
              disabled={upsertBlogPost.isPending}
            >
              {upsertBlogPost.isPending
                ? "Saving..."
                : blogId
                  ? "Update Post"
                  : blogStatus === "Published"
                    ? "Publish Post"
                    : blogStatus === "Archived"
                      ? "Save Archived"
                      : "Save Draft"}
            </Button>
          </div>
        </form>
      ) : (
        <>
          {/* HERO HEADER BANNER (Matches Mockup 1 in Monochrome) */}
          <div className="backup-hero-header">
            <div className="backup-hero-title">
              <span className="backup-hero-icon">
                <BookOpen />
              </span>
              <div className="min-w-0">
                <h2>Blog Posts</h2>
                <p>Manage and update your portfolio blog and reader comments.</p>
              </div>
            </div>
            <div className="blog-header-actions flex flex-wrap items-center gap-2">
              <div className="blog-header-tabs inline-flex items-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-0.5">
                <button
                  type="button"
                  onClick={() => setView("list")}
                  className={`blog-header-tab ${view === "list" ? "is-active" : ""}`}
                >
                  Posts ({stats.total})
                </button>
                <button
                  type="button"
                  onClick={() => setView("comments")}
                  className={`blog-header-tab ${view === "comments" ? "is-active" : ""}`}
                >
                  Comments ({stats.totalComments})
                </button>
              </div>
              <Button type="button" className="backup-primary-btn blog-header-add-btn" onClick={openCreateForm}>
                <Plus className="h-3.5 w-3.5" />
                <span>Add New Post</span>
              </Button>
            </div>
          </div>

          {/* 5 SEPARATE STAT CARDS (Draft & Archived divided into two boxes) */}
          <div className="blog-stats-grid">
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><FileText /></span>
              <div className="min-w-0">
                <strong>{stats.total}</strong>
                <span>Total Posts</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><Eye /></span>
              <div className="min-w-0">
                <strong>{stats.published}</strong>
                <span>Published</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><Pencil /></span>
              <div className="min-w-0">
                <strong>{stats.drafts}</strong>
                <span>Draft</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><Archive /></span>
              <div className="min-w-0">
                <strong>{stats.archived}</strong>
                <span>Archived</span>
              </div>
            </div>
            <div className="backup-stat-card">
              <span className="backup-stat-icon"><MessageSquare /></span>
              <div className="min-w-0">
                <strong>{stats.totalComments}</strong>
                <span>Comments · {stats.totalLikes} likes</span>
              </div>
            </div>
          </div>

          {/* POSTS LIST VIEW (2-Column Split: Posts List + Featured Post Preview) */}
          {view === "list" && (
            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
              {/* LEFT: Blog Posts List Panel */}
              <section className="backup-panel xl:col-span-7 2xl:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--backup-line)] px-4 py-3.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                      <Pencil className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Recent Blog Posts</h3>
                      <p className="text-[0.78rem] text-[var(--backup-muted)]">Click any post to edit, or use the quick actions.</p>
                    </div>
                  </div>
                  {(search || statusFilter !== "all" || categoryFilter !== "all") && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setStatusFilter("all");
                        setCategoryFilter("all");
                      }}
                      className="text-xs font-medium text-[var(--backup-muted)] hover:text-[var(--backup-text)] hover:underline"
                    >
                      Reset filters
                    </button>
                  )}
                </div>

                {/* Search & Filters */}
                <div className="flex flex-col gap-2 border-b border-[var(--backup-line)] bg-[var(--backup-soft)]/50 p-3 sm:flex-row sm:flex-wrap sm:items-center">
                  <div className="relative min-w-[180px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--backup-muted)]" />
                    <Input
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      placeholder="Search posts..."
                      className="h-8 border-[var(--backup-line)] bg-[var(--backup-surface)] pl-8 text-xs text-[var(--backup-text)]"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 sm:flex sm:items-center">
                    <Select value={statusFilter} onValueChange={(v: "all" | BlogStatus) => setStatusFilter(v)}>
                      <SelectTrigger className="h-8 w-full border-[var(--backup-line)] bg-[var(--backup-surface)] text-xs sm:w-[115px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="Published">Published</SelectItem>
                        <SelectItem value="Draft">Draft</SelectItem>
                        <SelectItem value="Archived">Archived</SelectItem>
                      </SelectContent>
                    </Select>

                    <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                      <SelectTrigger className="h-8 w-full border-[var(--backup-line)] bg-[var(--backup-surface)] text-xs sm:w-[155px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Categories</SelectItem>
                        {BLOG_CATEGORIES.map(cat => (
                          <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select value={sortBy} onValueChange={(v: "latest" | "likes" | "comments" | "title") => setSortBy(v)}>
                      <SelectTrigger className="h-8 w-full border-[var(--backup-line)] bg-[var(--backup-surface)] text-xs sm:w-[125px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="latest">Latest First</SelectItem>
                        <SelectItem value="likes">Most Liked</SelectItem>
                        <SelectItem value="comments">Most Discussed</SelectItem>
                        <SelectItem value="title">Title A-Z</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Posts Rows */}
                {filteredPosts.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[var(--backup-muted)]">
                    {blogPosts.length === 0
                      ? "No blog posts yet. Click \"Add New Post\" to publish your first article."
                      : "No blog posts match your current filters."}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--backup-line)]">
                    {filteredPosts.map(post => {
                      const status = resolveStatus(post);
                      const isPublished = status === "Published";
                      const showImg = Boolean(post.coverImage && !failedImages[post.id]);
                      const attachmentCount = Array.isArray(post.attachments) ? post.attachments.length : 0;

                      return (
                        <div
                          key={post.id}
                          onClick={() => openEditForm(post)}
                          className="flex flex-col gap-3 p-3.5 cursor-pointer transition-colors hover:bg-[var(--backup-soft)]/70 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3.5">
                            <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                              {showImg ? (
                                <img
                                  src={post.coverImage!}
                                  alt={post.title}
                                  className="h-full w-full object-cover"
                                  onError={() => setFailedImages(prev => ({ ...prev, [post.id]: true }))}
                                />
                              ) : (
                                <ImageIcon className="h-4 w-4 text-[var(--backup-muted)]" />
                              )}
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate text-[0.85rem] font-semibold text-[var(--backup-text)]">
                                  {post.title}
                                </p>
                                <span
                                  className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[0.72rem] font-semibold ${
                                    status === "Published"
                                      ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                                      : "border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-muted)]"
                                  }`}
                                >
                                  {status}
                                </span>
                                <span className="hidden sm:inline-flex shrink-0 items-center rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] px-1.5 py-0.5 text-[0.72rem] font-medium text-[var(--backup-muted)]">
                                  {normalizeBlogCategory(post.category)}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.75rem] text-[var(--backup-muted)]">
                                <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                                <span>·</span>
                                <span>{post.readTime}</span>
                                <span className="inline-flex items-center gap-1" title="Likes">
                                  <ThumbsUp className="h-3 w-3" /> {post.likes ?? 0}
                                </span>
                                <span className="inline-flex items-center gap-1" title="Dislikes">
                                  <ThumbsDown className="h-3 w-3" /> {post.dislikes ?? 0}
                                </span>
                                <span className="inline-flex items-center gap-1" title="Comments">
                                  <MessageSquare className="h-3 w-3" /> {post.commentCount ?? 0}
                                </span>
                                {attachmentCount > 0 && (
                                  <span className="inline-flex items-center gap-1" title="Attachments">
                                    <Paperclip className="h-3 w-3" /> {attachmentCount}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* 3 Icon Action Buttons (No 3-dot menu) */}
                          <div
                            className="flex shrink-0 items-center justify-end gap-1.5"
                            onClick={e => e.stopPropagation()}
                          >
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                              disabled={!isPublished}
                              title={isPublished ? "Open published article" : "Publish to open"}
                              onClick={() => window.open(`/?blog=${encodeURIComponent(post.slug)}#blog`, "_blank", "noopener,noreferrer")}
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-[var(--backup-text)]"
                              title="Moderate comments"
                              onClick={() => {
                                setCommentPostFilter(String(post.id));
                                setView("comments");
                              }}
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-8 w-8 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-muted)] hover:bg-[var(--backup-soft)] hover:text-destructive"
                              title="Delete article"
                              onClick={() => setDeleteTarget(post)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* RIGHT: Featured Post Preview Panel */}
              <section className="backup-panel flex flex-col xl:col-span-5 2xl:col-span-4">
                <div className="flex items-center gap-2.5 border-b border-[var(--backup-line)] px-4 py-3.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                    <ImageIcon className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Featured Post Preview</h3>
                    <p className="text-[0.78rem] text-[var(--backup-muted)]">Latest article card snapshot</p>
                  </div>
                </div>

                {featuredPost ? (
                  <div className="flex flex-1 flex-col p-4 space-y-3.5">
                    <div className="relative overflow-hidden rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                      {featuredPost.coverImage && !failedImages[featuredPost.id] ? (
                        <img
                          src={featuredPost.coverImage}
                          alt={featuredPost.title}
                          className="block h-auto w-full object-contain"
                          onError={() => setFailedImages(prev => ({ ...prev, [featuredPost.id]: true }))}
                        />
                      ) : (
                        <div className="flex aspect-[16/9] w-full items-center justify-center">
                          <FileText className="h-10 w-10 text-[var(--backup-muted)]/50" />
                        </div>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        className="backup-primary-btn absolute right-2.5 top-2.5 h-8 px-3 text-xs shadow-sm"
                        onClick={() => openEditForm(featuredPost)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </Button>
                      <span className="absolute left-2.5 top-2.5 rounded-md border border-[var(--backup-line)] bg-[var(--backup-surface)]/90 px-2 py-0.5 text-[11px] font-medium text-[var(--backup-text)] backdrop-blur-sm">
                        {normalizeBlogCategory(featuredPost.category)}
                      </span>
                    </div>

                    <div className="flex-1 space-y-2">
                      <h4 className="text-[0.95rem] font-bold leading-snug text-[var(--backup-text)] line-clamp-2">
                        {featuredPost.title}
                      </h4>
                      <p className="text-[0.8rem] leading-relaxed text-[var(--backup-muted)] line-clamp-3">
                        {featuredPost.summary}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-[var(--backup-line)] pt-3 text-[0.75rem] text-[var(--backup-muted)]">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {new Date(featuredPost.createdAt).toLocaleDateString()}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {featuredPost.readTime}
                        </span>
                      </div>

                      {resolveStatus(featuredPost) === "Published" ? (
                        <a
                          href={`/?blog=${encodeURIComponent(featuredPost.slug)}#blog`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[var(--backup-text)] hover:underline"
                        >
                          <span>Read More</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openEditForm(featuredPost)}
                          className="inline-flex items-center gap-1 font-semibold text-[var(--backup-text)] hover:underline"
                        >
                          <span>Edit Draft</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center p-10 text-center text-xs text-[var(--backup-muted)]">
                    <FileText className="mb-2 h-8 w-8 opacity-40" />
                    <p>Publish or save a post to see its preview here.</p>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* COMMENTS MODERATION VIEW */}
          {view === "comments" && (
            <section className="backup-panel">
              <div className="flex flex-col gap-3 border-b border-[var(--backup-line)] p-4 md:flex-row md:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--backup-muted)]" />
                  <Input
                    value={commentSearch}
                    onChange={e => setCommentSearch(e.target.value)}
                    placeholder="Search comments by reader name, text, or post..."
                    className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] pl-9 text-sm"
                  />
                </div>
                <Select value={commentPostFilter} onValueChange={setCommentPostFilter}>
                  <SelectTrigger className="h-9 w-full border-[var(--backup-line)] bg-[var(--backup-soft)] text-xs md:w-[260px]">
                    <SelectValue placeholder="Filter by article" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Articles</SelectItem>
                    {blogPosts.map(p => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.title} ({p.commentCount ?? 0})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {commentPostFilter !== "all" && (
                <form onSubmit={handleReplySubmit} className="border-b border-[var(--backup-line)] bg-[var(--backup-soft)] p-4">
                  <Label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--backup-muted)]">
                    Post an Author Reply
                  </Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Textarea
                      value={replyContent}
                      onChange={e => setReplyContent(e.target.value)}
                      placeholder="Write an official reply (displays with an Author badge)..."
                      rows={2}
                      maxLength={1000}
                      className="flex-1 resize-none bg-[var(--backup-surface)] text-sm"
                    />
                    <Button
                      type="submit"
                      className="backup-primary-btn self-end"
                      disabled={addAdminReply.isPending || !replyContent.trim()}
                    >
                      <Send className="h-4 w-4" />
                      <span>{addAdminReply.isPending ? "Posting..." : "Post Reply"}</span>
                    </Button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-[var(--backup-line)]">
                {commentsQuery.isLoading ? (
                  <AdminLoadingState variant="table" label="comments" rows={3} />
                ) : filteredComments.length === 0 ? (
                  <div className="p-10 text-center text-[0.8125rem] text-[var(--backup-muted)]">
                    No comments found{commentPostFilter !== "all" ? " for this article yet." : "."}
                  </div>
                ) : (
                  filteredComments.map(comment => (
                    <div key={comment.id} className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.76rem] leading-snug">
                          <span className="font-semibold text-[var(--backup-text)]">{comment.name}</span>
                          {comment.isAuthor && (
                            <span className="inline-flex items-center rounded bg-[var(--backup-primary-bg)] px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wider leading-none text-[var(--backup-primary-fg)]">
                              Author
                            </span>
                          )}
                          <span className="text-[var(--backup-muted)]">on</span>
                          <span className="truncate font-medium text-[var(--backup-text)]">{comment.postTitle}</span>
                          <span className="inline-flex items-center gap-1 text-[0.72rem] text-[var(--backup-muted)]">
                            <Clock className="h-3 w-3" />
                            {new Date(comment.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="whitespace-pre-wrap text-[0.8125rem] leading-relaxed text-[var(--backup-text)]/90">
                          {comment.content}
                        </div>
                        <div className="flex items-center gap-4 pt-0.5 text-[0.72rem] text-[var(--backup-muted)]">
                          <span className="inline-flex items-center gap-1">
                            <ThumbsUp className="h-3 w-3" /> {comment.likes}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ThumbsDown className="h-3 w-3" /> {comment.dislikes}
                          </span>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="backup-outline-btn h-7 shrink-0 self-start px-2.5 text-[0.74rem] hover:text-destructive"
                        disabled={deleteComment.isPending}
                        onClick={() => deleteComment.mutate({ id: comment.id })}
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Delete</span>
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}
        </>
      )}

      {/* DELETE CONFIRMATION DIALOG */}
      <Dialog open={deleteTarget !== null} onOpenChange={open => { if (!open) setDeleteTarget(null); }}>
        <DialogContent className="border-border bg-card text-card-foreground sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Blog Post</DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete <strong>{deleteTarget?.title}</strong>? All reader comments on this post will also be removed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteBlogPost.isPending}
              onClick={() => {
                if (deleteTarget) deleteBlogPost.mutate({ id: deleteTarget.id });
              }}
            >
              {deleteBlogPost.isPending ? "Deleting..." : "Delete Post"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
