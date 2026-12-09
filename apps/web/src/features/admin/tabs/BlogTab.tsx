import { useMemo, useRef, useState } from "react";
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
import { Streamdown } from "streamdown";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Upload,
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
}: {
  blogPosts: RouterOutputs["portfolio"]["getAdminBlogPosts"];
  refetchBlog: () => unknown;
}) {
  const [view, setView] = useState<"list" | "form" | "comments">("list");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | BlogStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"latest" | "likes" | "comments" | "title">("latest");
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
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
  const [blogReadTime, setBlogReadTime] = useState("");
  const [blogStatus, setBlogStatus] = useState<BlogStatus>("Published");
  const [editorMode, setEditorMode] = useState<"write" | "preview">("write");

  const getUploadSignature = trpc.portfolio.getMediaUploadSignature.useMutation();
  const deleteMediaByUrl = trpc.portfolio.deleteMediaByUrl.useMutation();

  // Comments moderation state
  const [commentPostFilter, setCommentPostFilter] = useState<string>("all");
  const [commentSearch, setCommentSearch] = useState("");
  const [replyContent, setReplyContent] = useState("");

  const commentsQuery = trpc.portfolio.getAdminBlogComments.useQuery(
    commentPostFilter === "all" ? undefined : { blogId: Number(commentPostFilter) },
    { enabled: view === "comments" }
  );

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
      toast.error(err instanceof Error ? err.message : "Could not upload attachment");
    } finally {
      setIsUploadingAttachments(false);
    }
  };

  const handleRemoveAttachment = async (target: BlogAttachment) => {
    setBlogAttachments(prev => prev.filter(item => item.url !== target.url));
    // If creating a new post, clean up from storage right away; for existing posts, cleanup runs on Save
    if (!blogId) {
      await deleteMediaByUrl.mutateAsync({ url: target.url }).catch(() => {});
    }
  };

  const upsertBlogPost = trpc.portfolio.upsertBlogPost.useMutation({
    onSuccess: () => {
      toast.success(blogId ? "Blog post updated" : "Blog post created");
      void refetchBlog();
      resetForm();
      setView("list");
    },
    onError: (err) => toast.error(err.message || "Could not save blog post"),
  });

  const deleteBlogPost = trpc.portfolio.deleteBlogPost.useMutation({
    onSuccess: () => {
      toast.success("Blog post deleted");
      setDeleteTarget(null);
      void refetchBlog();
      if (view === "comments") void commentsQuery.refetch();
    },
    onError: (err) => toast.error(err.message || "Could not delete blog post"),
  });

  const addAdminReply = trpc.portfolio.addAdminBlogComment.useMutation({
    onSuccess: () => {
      toast.success("Author reply posted");
      setReplyContent("");
      void commentsQuery.refetch();
      void refetchBlog();
    },
    onError: (err) => toast.error(err.message || "Could not post reply"),
  });

  const deleteComment = trpc.portfolio.deleteBlogComment.useMutation({
    onSuccess: () => {
      toast.success("Comment deleted");
      void commentsQuery.refetch();
      void refetchBlog();
    },
    onError: (err) => toast.error(err.message || "Could not delete comment"),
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

  const filteredComments = useMemo(() => {
    const list = commentsQuery.data ?? [];
    const q = commentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(c =>
      [c.name, c.content, c.postTitle].some(v => v?.toLowerCase().includes(q))
    );
  }, [commentsQuery.data, commentSearch]);

  const handleSavePost = (e: React.FormEvent) => {
    e.preventDefault();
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
      status: blogStatus,
      readTime: blogReadTime.trim() || estimateReadTime(blogContent),
    });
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
      {/* Header Banner */}
      <div className="backup-hero-header">
        <div className="backup-hero-title">
          <span className="backup-hero-icon">
            <FileText />
          </span>
          <div className="min-w-0">
            <h2>Blog Posts</h2>
            <p>Write, organize, and publish articles, and manage reader comments.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {view !== "form" && (
            <div className="inline-flex rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-0.5">
              <button
                type="button"
                onClick={() => setView("list")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  view === "list"
                    ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                    : "text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                }`}
              >
                Posts ({stats.total})
              </button>
              <button
                type="button"
                onClick={() => setView("comments")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  view === "comments"
                    ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                    : "text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                }`}
              >
                Comments ({stats.totalComments})
              </button>
            </div>
          )}
          {view === "form" ? (
            <Button
              type="button"
              variant="outline"
              className="backup-outline-btn"
              onClick={() => {
                resetForm();
                setView("list");
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Posts</span>
            </Button>
          ) : (
            <Button type="button" className="backup-primary-btn" onClick={openCreateForm}>
              <Plus className="h-4 w-4" />
              <span>New Blog Post</span>
            </Button>
          )}
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="backup-stats-grid">
        <div className="backup-stat-card">
          <span className="backup-stat-icon"><FileText /></span>
          <div className="min-w-0">
            <strong>{stats.total}</strong>
            <span>Total Articles</span>
          </div>
        </div>
        <div className="backup-stat-card">
          <span className="backup-stat-icon"><Check /></span>
          <div className="min-w-0">
            <strong>{stats.published}</strong>
            <span>Published</span>
          </div>
        </div>
        <div className="backup-stat-card">
          <span className="backup-stat-icon"><Pencil /></span>
          <div className="min-w-0">
            <strong>{stats.drafts} / {stats.archived}</strong>
            <span>Drafts / Archived</span>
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

      {/* POSTS LIST VIEW */}
      {view === "list" && (
        <section className="backup-panel">
          <div className="flex flex-col gap-3 border-b border-[var(--backup-line)] p-4 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--backup-muted)]" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search posts by title, tag, or summary..."
                className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)] pl-9 text-sm text-[var(--backup-text)]"
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 md:flex md:items-center">
              <Select value={statusFilter} onValueChange={(v: "all" | BlogStatus) => setStatusFilter(v)}>
                <SelectTrigger className="h-9 w-full border-[var(--backup-line)] bg-[var(--backup-soft)] text-xs md:w-[135px]">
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
                <SelectTrigger className="h-9 w-full border-[var(--backup-line)] bg-[var(--backup-soft)] text-xs md:w-[175px]">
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
                <SelectTrigger className="h-9 w-full border-[var(--backup-line)] bg-[var(--backup-soft)] text-xs md:w-[145px]">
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

          {filteredPosts.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--backup-muted)]">
              {blogPosts.length === 0
                ? "No blog posts yet. Click \"New Blog Post\" to publish your first article."
                : "No blog posts match your current filters."}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="backup-scroll hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--backup-line)] bg-[var(--backup-soft)] text-[11px] font-semibold uppercase tracking-wider text-[var(--backup-muted)]">
                      <th className="px-4 py-2.5">Article</th>
                      <th className="px-3 py-2.5">Category</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Engagement</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--backup-line)]">
                    {filteredPosts.map(post => {
                      const status = resolveStatus(post);
                      const isPublished = status === "Published";
                      const showImg = Boolean(post.coverImage && !failedImages[post.id]);
                      return (
                        <tr
                          key={post.id}
                          onClick={() => openEditForm(post)}
                          className="cursor-pointer transition-colors hover:bg-[var(--backup-soft)]/60"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className="flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)]">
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
                              <div className="min-w-0 max-w-md">
                                <p className="truncate font-semibold text-[var(--backup-text)]">{post.title}</p>
                                <p className="truncate text-xs text-[var(--backup-muted)]">{post.summary}</p>
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <span className="inline-flex rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 text-xs font-medium text-[var(--backup-text)]">
                              {normalizeBlogCategory(post.category)}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                status === "Published"
                                  ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                                  : "border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-muted)]"
                              }`}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-xs text-[var(--backup-muted)]">
                            <div className="flex items-center gap-3">
                              <span className="inline-flex items-center gap-1" title="Likes">
                                <ThumbsUp className="h-3.5 w-3.5" /> {post.likes ?? 0}
                              </span>
                              <span className="inline-flex items-center gap-1" title="Dislikes">
                                <ThumbsDown className="h-3.5 w-3.5" /> {post.dislikes ?? 0}
                              </span>
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 hover:text-[var(--backup-text)]"
                                title="View comments"
                                onClick={e => {
                                  e.stopPropagation();
                                  setCommentPostFilter(String(post.id));
                                  setView("comments");
                                }}
                              >
                                <MessageSquare className="h-3.5 w-3.5" /> {post.commentCount ?? 0}
                              </button>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-xs text-[var(--backup-muted)]">
                            {new Date(post.createdAt).toLocaleDateString()}
                          </td>
                          <td
                            className="whitespace-nowrap px-4 py-3 text-right"
                            onClick={e => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                                disabled={!isPublished}
                                title={isPublished ? "Open published article" : "Publish to open"}
                                onClick={() => window.open(`/?blog=${encodeURIComponent(post.slug)}#blog`, "_blank", "noopener,noreferrer")}
                              >
                                <ExternalLink className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                                title="Moderate comments"
                                onClick={() => {
                                  setCommentPostFilter(String(post.id));
                                  setView("comments");
                                }}
                              >
                                <MessageSquare className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                                title="Edit article"
                                onClick={() => openEditForm(post)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-[var(--backup-muted)] hover:text-destructive"
                                title="Delete article"
                                onClick={() => setDeleteTarget(post)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="divide-y divide-[var(--backup-line)] md:hidden">
                {filteredPosts.map(post => {
                  const status = resolveStatus(post);
                  const isPublished = status === "Published";
                  const showImg = Boolean(post.coverImage && !failedImages[post.id]);
                  return (
                    <div
                      key={post.id}
                      onClick={() => openEditForm(post)}
                      className="cursor-pointer space-y-3 p-4 transition-colors hover:bg-[var(--backup-soft)]/60"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)]">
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
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[var(--backup-text)] line-clamp-2">{post.title}</p>
                          <p className="mt-0.5 text-xs text-[var(--backup-muted)] line-clamp-2">{post.summary}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2 py-0.5 font-medium">
                            {normalizeBlogCategory(post.category)}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-medium ${
                              status === "Published"
                                ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                                : "border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-muted)]"
                            }`}
                          >
                            {status}
                          </span>
                        </div>
                        <span className="text-[var(--backup-muted)]">{new Date(post.createdAt).toLocaleDateString()}</span>
                      </div>

                      <div className="flex items-center gap-4 text-xs text-[var(--backup-muted)]">
                        <span className="inline-flex items-center gap-1"><ThumbsUp className="h-3.5 w-3.5" /> {post.likes ?? 0}</span>
                        <span className="inline-flex items-center gap-1"><ThumbsDown className="h-3.5 w-3.5" /> {post.dislikes ?? 0}</span>
                        <span className="inline-flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5" /> {post.commentCount ?? 0}</span>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 pt-1" onClick={e => e.stopPropagation()}>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="backup-outline-btn h-8 px-2 text-xs"
                          disabled={!isPublished}
                          onClick={() => window.open(`/?blog=${encodeURIComponent(post.slug)}#blog`, "_blank", "noopener,noreferrer")}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="backup-outline-btn h-8 px-2 text-xs"
                          onClick={() => {
                            setCommentPostFilter(String(post.id));
                            setView("comments");
                          }}
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Chat</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="backup-outline-btn h-8 px-2 text-xs"
                          onClick={() => openEditForm(post)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="backup-outline-btn h-8 px-2 text-xs hover:text-destructive"
                          onClick={() => setDeleteTarget(post)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Del</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* CREATE / EDIT FORM VIEW */}
      {view === "form" && (
        <section className="backup-panel">
          <div className="backup-panel-head border-b border-[var(--backup-line)]">
            <span className="backup-panel-icon"><Pencil /></span>
            <div className="min-w-0">
              <h3>{blogId ? "Edit Blog Post" : "Create Blog Post"}</h3>
              <p>Fill in article metadata, choose a category, and write Markdown content.</p>
            </div>
          </div>

          <form onSubmit={handleSavePost} className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Title <span className="text-destructive">*</span></Label>
                <Input
                  value={blogTitle}
                  onChange={e => setBlogTitle(e.target.value)}
                  placeholder="e.g. Zero-Downtime Kubernetes Deployments"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>URL <span className="text-xs font-normal text-[var(--backup-muted)]">(Optional)</span></Label>
                <Input
                  type="url"
                  value={blogExternalUrl}
                  onChange={e => setBlogExternalUrl(e.target.value)}
                  placeholder="https://medium.com/... or https://github.com/..."
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Category <span className="text-destructive">*</span></Label>
                <Select value={blogCategory} onValueChange={(val: BlogCategory) => setBlogCategory(val)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BLOG_CATEGORIES.map(cat => (
                      <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select
                  value={blogStatus}
                  onValueChange={(val: BlogStatus) => setBlogStatus(val)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Published">Published (Visible on site)</SelectItem>
                    <SelectItem value="Draft">Draft (Hidden)</SelectItem>
                    <SelectItem value="Archived">Archived (Hidden)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Read Time <span className="text-xs font-normal text-[var(--backup-muted)]">(Optional)</span></Label>
                  <button
                    type="button"
                    className="text-[11px] text-[var(--backup-muted)] hover:text-[var(--backup-text)] hover:underline"
                    onClick={() => setBlogReadTime(estimateReadTime(blogContent))}
                  >
                    Auto-estimate
                  </button>
                </div>
                <Input
                  value={blogReadTime}
                  onChange={e => setBlogReadTime(e.target.value)}
                  placeholder="Auto-calculated if left blank"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tags <span className="text-xs font-normal text-[var(--backup-muted)]">(Optional, comma-separated)</span></Label>
                <Input
                  value={blogTags}
                  onChange={e => setBlogTags(e.target.value)}
                  placeholder="Kubernetes, CI/CD, Docker, Cloud"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Cover Image <span className="text-xs font-normal text-[var(--backup-muted)]">(Optional · Crop &amp; Resize)</span></Label>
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
              </div>
            </div>

            {blogCoverImage.trim() && (
              <div className="space-y-1.5">
                <Label className="text-xs text-[var(--backup-muted)]">Cover Image Preview</Label>
                <div className="relative overflow-hidden rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                  {coverPreviewError ? (
                    <div className="flex h-40 flex-col items-center justify-center gap-1.5 text-xs text-[var(--backup-muted)]">
                      <ImageIcon className="h-6 w-6" />
                      <span>Could not load image preview. Check the URL or upload another image.</span>
                    </div>
                  ) : (
                    <img
                      src={blogCoverImage}
                      alt="Cover preview"
                      className="max-h-56 w-full object-cover"
                      onError={() => setCoverPreviewError(true)}
                    />
                  )}
                </div>
              </div>
            )}

            {/* Attached Documents (Optional) */}
            <div className="space-y-2 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Label className="flex items-center gap-1.5 text-sm">
                    <Paperclip className="h-3.5 w-3.5" />
                    Attached Documents &amp; Files{" "}
                    <span className="text-xs font-normal text-[var(--backup-muted)]">(Optional)</span>
                  </Label>
                  <p className="mt-0.5 text-[11px] text-[var(--backup-muted)]">
                    Attach images, PDF, Word (.docx), Excel (.xlsx), or PowerPoint (.pptx) files (up to 20 MB each).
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
                    className="backup-outline-btn h-8 text-xs"
                    disabled={isUploadingAttachments}
                    onClick={() => attachmentInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{isUploadingAttachments ? "Uploading..." : "Attach Files"}</span>
                  </Button>
                </div>
              </div>

              {blogAttachments.length > 0 && (
                <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                  {blogAttachments.map((att) => (
                    <div
                      key={att.url}
                      className="flex items-center justify-between gap-2.5 rounded-md border border-[var(--backup-line)] bg-[var(--backup-surface)] p-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {att.kind === "image" ? (
                          <img
                            src={att.url}
                            alt={att.name}
                            className="h-9 w-9 shrink-0 rounded border border-[var(--backup-line)] object-cover"
                          />
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[10px] font-bold tracking-wider text-[var(--backup-text)]">
                            {attachmentBadgeLabel(att.kind)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[var(--backup-text)]" title={att.name}>
                            {att.name}
                          </p>
                          <p className="text-[11px] text-[var(--backup-muted)]">{formatBytes(att.size)}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--backup-line)] text-[var(--backup-muted)] hover:text-[var(--backup-text)]"
                          title="Open file"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleRemoveAttachment(att)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--backup-line)] text-[var(--backup-muted)] hover:text-destructive"
                          title="Remove attachment"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Summary <span className="text-destructive">*</span></Label>
              <Textarea
                value={blogSummary}
                onChange={e => setBlogSummary(e.target.value)}
                placeholder="Short summary shown on the Home Page blog card..."
                rows={2}
                required
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Content <span className="text-destructive">*</span> <span className="text-xs font-normal text-[var(--backup-muted)]">(Markdown supported)</span></Label>
                <div className="inline-flex rounded-md border border-[var(--backup-line)] bg-[var(--backup-soft)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setEditorMode("write")}
                    className={`rounded px-2.5 py-1 font-medium ${
                      editorMode === "write"
                        ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                        : "text-[var(--backup-muted)]"
                    }`}
                  >
                    Write
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode("preview")}
                    className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium ${
                      editorMode === "preview"
                        ? "bg-[var(--backup-primary-bg)] text-[var(--backup-primary-fg)]"
                        : "text-[var(--backup-muted)]"
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview
                  </button>
                </div>
              </div>

              {editorMode === "write" ? (
                <Textarea
                  className="backup-scroll min-h-[260px] font-mono text-xs leading-relaxed"
                  value={blogContent}
                  onChange={e => setBlogContent(e.target.value)}
                  placeholder="## Introduction&#10;&#10;Write your article in Markdown..."
                  required
                />
              ) : (
                <div className="backup-scroll prose dark:prose-invert max-h-[380px] min-h-[260px] max-w-none overflow-y-auto rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-4">
                  {blogContent.trim() ? (
                    <Streamdown>{blogContent}</Streamdown>
                  ) : (
                    <p className="text-sm italic text-[var(--backup-muted)]">Nothing to preview yet.</p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--backup-line)] pt-4">
              <Button
                type="button"
                variant="outline"
                className="backup-outline-btn"
                onClick={() => {
                  resetForm();
                  setView("list");
                }}
              >
                Cancel
              </Button>
              <Button type="submit" className="backup-primary-btn" disabled={upsertBlogPost.isPending}>
                {upsertBlogPost.isPending
                  ? "Saving..."
                  : blogId
                    ? "Save Changes"
                    : blogStatus === "Published"
                      ? "Publish Article"
                      : blogStatus === "Archived"
                        ? "Save as Archived"
                        : "Save as Draft"}
              </Button>
            </div>
          </form>
        </section>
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
              <div className="space-y-3 p-4">
                {Array.from({ length: 3 }, (_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-lg bg-[var(--backup-soft)]" />
                ))}
              </div>
            ) : filteredComments.length === 0 ? (
              <div className="p-10 text-center text-sm text-[var(--backup-muted)]">
                No comments found{commentPostFilter !== "all" ? " for this article yet." : "."}
              </div>
            ) : (
              filteredComments.map(comment => (
                <div key={comment.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-[var(--backup-text)]">{comment.name}</span>
                      {comment.isAuthor && (
                        <span className="rounded bg-[var(--backup-primary-bg)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--backup-primary-fg)]">
                          Author
                        </span>
                      )}
                      <span className="text-[var(--backup-muted)]">on</span>
                      <span className="truncate font-medium text-[var(--backup-text)]">{comment.postTitle}</span>
                      <span className="inline-flex items-center gap-1 text-[var(--backup-muted)]">
                        <Clock className="h-3 w-3" />
                        {new Date(comment.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--backup-text)]/90">
                      {comment.content}
                    </p>
                    <div className="flex items-center gap-4 pt-1 text-xs text-[var(--backup-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="h-3.5 w-3.5" /> {comment.likes}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ThumbsDown className="h-3.5 w-3.5" /> {comment.dislikes}
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="backup-outline-btn shrink-0 self-start hover:text-destructive"
                    disabled={deleteComment.isPending}
                    onClick={() => deleteComment.mutate({ id: comment.id })}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </Button>
                </div>
              ))
            )}
          </div>
        </section>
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
