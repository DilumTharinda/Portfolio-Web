import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Streamdown } from "streamdown";
import { motion } from "framer-motion";
import {
  Calendar,
  Check,
  Clock,
  Download,
  ExternalLink,
  MessageSquare,
  Paperclip,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Tag,
  ThumbsDown,
  ThumbsUp,
  UserRound,
  X,
} from "lucide-react";
import { useState, useMemo, useRef } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { normalizeBlogCategory, type BlogAttachment, type BlogAttachmentKind, type BlogCategory } from "@shared/const";
import { toast } from "sonner";
import { getFriendlyErrorMessage } from "@/lib/friendlyError";
import { getSafeHref } from "@/lib/safeUrl";

function formatAttachmentBytes(bytes: number) {
  if (!bytes || bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / 1024 ** idx;
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

function getAttachmentBadge(kind: BlogAttachmentKind) {
  switch (kind) {
    case "pdf": return "PDF";
    case "word": return "DOCX";
    case "excel": return "XLSX";
    case "powerpoint": return "PPTX";
    case "image": return "IMG";
    default: return "FILE";
  }
}

function getAttachmentThumbSrc(att: BlogAttachment): string | null {
  if (att.kind === "image") return att.url;
  if (att.kind === "pdf" && att.url.startsWith("/media/") && !att.url.includes("rt=raw")) {
    return att.url.includes("?") ? `${att.url}&preview=1` : `${att.url}?preview=1`;
  }
  return null;
}

export type BlogPostItem = {
  id: number;
  title: string;
  slug: string;
  summary: string;
  content: string;
  category: BlogCategory | string;
  tags: string | null;
  coverImage?: string | null;
  externalUrl?: string | null;
  attachments?: BlogAttachment[] | null;
  readTime: string;
  likes: number;
  dislikes?: number;
  commentCount?: number;
  createdAt: Date | string;
};

type ReactionChoice = "like" | "dislike" | null;

function readStoredReaction(key: string): ReactionChoice {
  try {
    const val = window.localStorage.getItem(key);
    return val === "like" || val === "dislike" ? val : null;
  } catch {
    return null;
  }
}

function writeStoredReaction(key: string, val: ReactionChoice) {
  try {
    if (val) window.localStorage.setItem(key, val);
    else window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors in private browsing
  }
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface BlogPostModalProps {
  post: BlogPostItem | null;
  isOpen: boolean;
  onClose: () => void;
}

export function BlogPostModal({ post, isOpen, onClose }: BlogPostModalProps) {
  const [localLikes, setLocalLikes] = useState(post?.likes ?? 0);
  const [localDislikes, setLocalDislikes] = useState(post?.dislikes ?? 0);
  const [postReaction, setPostReaction] = useState<ReactionChoice>(() =>
    post ? readStoredReaction(`portfolio_blog_post_reaction_${post.id}`) : null
  );

  const [commentName, setCommentName] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [commentWebsite, setCommentWebsite] = useState("");
  const [commentSort, setCommentSort] = useState<"newest" | "top">("newest");
  const [commentReactions, setCommentReactions] = useState<Record<number, ReactionChoice>>({});
  const [commentCounts, setCommentCounts] = useState<Record<number, { likes: number; dislikes: number }>>({});
  const [failedAttachmentThumbs, setFailedAttachmentThumbs] = useState<Record<string, boolean>>({});
  const [sharedRecently, setSharedRecently] = useState(false);
  const [readProgress, setReadProgress] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const utils = trpc.useUtils();

  const { data: comments, refetch: refetchComments } = trpc.portfolio.getBlogComments.useQuery(
    { blogId: post?.id || 0 },
    { enabled: !!post?.id && isOpen }
  );

  const reactPostMutation = trpc.portfolio.reactToBlogPost.useMutation({
    onSuccess: (data) => {
      setLocalLikes(data.likes);
      setLocalDislikes(data.dislikes);
      void utils.portfolio.getBlogPosts.invalidate();
    },
    onError: (err) => {
      toast.error(getFriendlyErrorMessage(err, "Could not update reaction."));
    },
  });

  const reactCommentMutation = trpc.portfolio.reactToBlogComment.useMutation({
    onSuccess: (data, variables) => {
      setCommentCounts(prev => ({
        ...prev,
        [variables.commentId]: { likes: data.likes, dislikes: data.dislikes },
      }));
    },
    onError: (err) => {
      toast.error(getFriendlyErrorMessage(err, "Could not update comment reaction."));
    },
  });

  const commentMutation = trpc.portfolio.addBlogComment.useMutation({
    onSuccess: () => {
      toast.success("Comment posted!");
      setCommentName("");
      setCommentBody("");
      setCommentWebsite("");
      void refetchComments();
      void utils.portfolio.getBlogPosts.invalidate();
    },
    onError: (err) => {
      toast.error(getFriendlyErrorMessage(err, "Could not post comment. Please try again."));
    },
  });

  const getCommentReaction = (commentId: number): ReactionChoice =>
    commentId in commentReactions
      ? commentReactions[commentId]
      : readStoredReaction(`portfolio_blog_comment_reaction_${commentId}`);

  const sortedComments = useMemo(() => {
    if (!comments) return [];
    const list = [...comments];
    if (commentSort === "top") {
      list.sort((a, b) => {
        const aLikes = commentCounts[a.id]?.likes ?? a.likes ?? 0;
        const bLikes = commentCounts[b.id]?.likes ?? b.likes ?? 0;
        if (bLikes !== aLikes) return bLikes - aLikes;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }
    return list;
  }, [comments, commentSort, commentCounts]);

  const handlePostReact = (target: "like" | "dislike") => {
    if (!post || reactPostMutation.isPending) return;
    const previous = postReaction;
    const next: ReactionChoice = previous === target ? null : target;
    const likeDelta = (next === "like" ? 1 : 0) - (previous === "like" ? 1 : 0);
    const dislikeDelta = (next === "dislike" ? 1 : 0) - (previous === "dislike" ? 1 : 0);

    setPostReaction(next);
    setLocalLikes(prev => Math.max(0, prev + likeDelta));
    setLocalDislikes(prev => Math.max(0, prev + dislikeDelta));
    writeStoredReaction(`portfolio_blog_post_reaction_${post.id}`, next);

    reactPostMutation.mutate({
      id: post.id,
      action: next ?? "none",
      previous,
    });
  };

  const handleCommentReact = (commentId: number, target: "like" | "dislike") => {
    const previous = getCommentReaction(commentId);
    const next: ReactionChoice = previous === target ? null : target;
    const likeDelta = (next === "like" ? 1 : 0) - (previous === "like" ? 1 : 0);
    const dislikeDelta = (next === "dislike" ? 1 : 0) - (previous === "dislike" ? 1 : 0);
    const baseComment = comments?.find(c => c.id === commentId);

    setCommentReactions(prev => ({ ...prev, [commentId]: next }));
    setCommentCounts(prev => {
      const curr = prev[commentId] ?? {
        likes: baseComment?.likes ?? 0,
        dislikes: baseComment?.dislikes ?? 0,
      };
      return {
        ...prev,
        [commentId]: {
          likes: Math.max(0, curr.likes + likeDelta),
          dislikes: Math.max(0, curr.dislikes + dislikeDelta),
        },
      };
    });
    writeStoredReaction(`portfolio_blog_comment_reaction_${commentId}`, next);

    reactCommentMutation.mutate({
      commentId,
      action: next ?? "none",
      previous,
    });
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (post && commentName.trim() && commentBody.trim()) {
      commentMutation.mutate({
        blogId: post.id,
        name: commentName.trim(),
        content: commentBody.trim(),
        website: commentWebsite,
      });
    }
  };

  const handleShareArticle = async () => {
    if (!post) return;
    const shareUrl = `${window.location.origin}/?blog=${encodeURIComponent(post.slug)}#blog`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setSharedRecently(true);
      toast.success("Article link copied to clipboard");
      window.setTimeout(() => setSharedRecently(false), 1800);
    } catch {
      toast.error("Could not copy link");
    }
  };

  const handleScrollProgress = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const scrollable = el.scrollHeight - el.clientHeight;
    if (scrollable <= 0) {
      setReadProgress(0);
      return;
    }
    setReadProgress(Math.min(100, Math.max(0, Math.round((el.scrollTop / scrollable) * 100))));
  };

  if (!post) return null;

  const tagList = (post.tags ?? "").split(",").map(t => t.trim()).filter(Boolean);
  const dateFormatted = new Date(post.createdAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const safeExternalUrl = getSafeHref(post.externalUrl);

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-transparent p-0 text-foreground shadow-none sm:h-[92vh] sm:max-h-[92vh] sm:w-[95vw] sm:max-w-6xl sm:rounded-2xl"
      >
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.965 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="flex h-full w-full flex-col overflow-hidden bg-background sm:rounded-2xl sm:border sm:border-border sm:shadow-2xl"
        >
        {/* Sticky Top Bar + Live Reading Progress Indicator */}
        <DialogHeader className="relative flex shrink-0 flex-row items-center justify-between gap-2 border-b border-border bg-card/95 px-3.5 py-3 text-left backdrop-blur-md sm:gap-3 sm:px-6 sm:py-4">
          <motion.div
            aria-hidden="true"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-x-0 top-0 h-[2px] origin-left bg-gradient-to-r from-emerald-500/80 via-emerald-400 to-transparent"
          />
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-2.5">
            <Badge
              variant="outline"
              className="max-w-[140px] truncate border-border bg-muted/60 font-mono text-[10.5px] uppercase tracking-wider text-foreground sm:max-w-none sm:text-[11px]"
            >
              {normalizeBlogCategory(post.category)}
            </Badge>
            <span className="hidden items-center gap-1 font-mono text-xs text-muted-foreground md:inline-flex">
              <Calendar className="h-3.5 w-3.5" /> {dateFormatted}
            </span>
            <span className="hidden items-center gap-1 font-mono text-xs text-muted-foreground md:inline-flex">
              <Clock className="h-3.5 w-3.5" /> {post.readTime}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {safeExternalUrl && (
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}>
                <Button type="button" variant="outline" size="sm" asChild className="h-8 gap-1.5 px-2.5 text-xs sm:px-3">
                  <a href={safeExternalUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Read More</span>
                  </a>
                </Button>
              </motion.div>
            )}
            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleShareArticle()}
                className="h-8 gap-1.5 px-2.5 text-xs sm:px-3"
              >
                {sharedRecently ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share</span>
                  </>
                )}
              </Button>
            </motion.div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close article"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground transition-colors hover:bg-muted"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Live Emerald Reading Progress Rail */}
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] bg-transparent">
            <div
              className="h-full bg-emerald-500 transition-[width] duration-150 ease-out"
              style={{ width: `${readProgress}%` }}
            />
          </div>
        </DialogHeader>

        {/* Scrollable Article + Discussion Column */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScrollProgress}
          className="backup-scroll min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8"
        >
          <div className="mx-auto max-w-4xl space-y-6">
            {/* Title, Mobile Meta & Summary */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-3"
            >
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-muted-foreground md:hidden">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> {dateFormatted}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> {post.readTime}
                </span>
              </div>
              <DialogTitle className="text-left text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl lg:text-4xl">
                {post.title}
              </DialogTitle>
              <DialogDescription className="text-left text-sm leading-relaxed text-muted-foreground sm:text-base">
                {post.summary}
              </DialogDescription>
            </motion.div>

            {post.coverImage && (
              <motion.div
                initial={{ opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.4, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="relative aspect-[21/9] overflow-hidden rounded-xl border border-border shadow-md"
              >
                <img
                  src={post.coverImage}
                  alt={post.title}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </motion.div>
            )}

            {/* Article markdown content */}
            <div className="prose max-w-none border-t border-border pt-6 text-foreground dark:prose-invert">
              <Streamdown>{post.content}</Streamdown>
            </div>

          {/* Attached Documents & Files */}
          {Array.isArray(post.attachments) && post.attachments.length > 0 && (
            <div className="pt-5 border-t border-border space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Paperclip className="w-4 h-4 text-muted-foreground" />
                <span>Attached Files ({post.attachments.length})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {post.attachments.map((att) => {
                  const safeAttUrl = getSafeHref(att.url);
                  if (!safeAttUrl) return null;
                  const thumbSrc = !failedAttachmentThumbs[att.url] ? getAttachmentThumbSrc(att) : null;
                  return (
                    <a
                      key={att.url}
                      href={safeAttUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-3 transition-colors hover:border-primary/40 hover:bg-muted/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt={att.name}
                            loading="lazy"
                            className="h-11 w-11 shrink-0 rounded-lg border border-border bg-white object-cover"
                            onError={() => setFailedAttachmentThumbs(prev => ({ ...prev, [att.url]: true }))}
                          />
                        ) : (
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-[11px] font-bold tracking-wider text-foreground">
                            {getAttachmentBadge(att.kind)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground group-hover:text-primary transition-colors" title={att.name}>
                            {att.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {getAttachmentBadge(att.kind)}
                            {att.size > 0 ? ` · ${formatAttachmentBytes(att.size)}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground group-hover:text-foreground">
                        <Download className="w-4 h-4" />
                      </span>
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tags footer */}
          {tagList.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-5 border-t border-border">
              <span className="text-xs text-muted-foreground font-mono flex items-center gap-1 mr-1">
                <Tag className="w-3.5 h-3.5" /> Tags:
              </span>
              {tagList.map((tag, i) => (
                <Badge key={i} variant="secondary" className="font-mono text-xs">
                  #{tag}
                </Badge>
              ))}
            </div>
          )}

          {/* Engagement & Appreciation Card */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-6 flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card/80 p-4 shadow-xs sm:flex-row sm:items-center sm:p-5"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-500">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Found this article helpful?
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  React to this post or share your thoughts in the discussion below.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => handlePostReact("like")}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  postReaction === "like"
                    ? "border-emerald-500 bg-emerald-500 text-zinc-950 shadow-[0_0_18px_-4px_rgba(16,185,129,0.65)]"
                    : "border-border bg-background text-foreground hover:border-emerald-500/50 hover:bg-muted"
                }`}
                aria-label="Like article"
              >
                <motion.span
                  key={`post-like-icon-${postReaction === "like"}`}
                  initial={{ scale: 0.75, rotate: -16 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 520, damping: 20 }}
                  className="inline-flex"
                >
                  <ThumbsUp className={`h-4 w-4 ${postReaction === "like" ? "fill-current" : ""}`} />
                </motion.span>
                <motion.span
                  key={`post-like-count-${localLikes}`}
                  initial={{ y: -4, opacity: 0.5 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.18 }}
                  className="tabular-nums"
                >
                  {localLikes}
                </motion.span>
                <span>{localLikes === 1 ? "Like" : "Likes"}</span>
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => handlePostReact("dislike")}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  postReaction === "dislike"
                    ? "border-foreground bg-foreground text-background shadow-xs"
                    : "border-border bg-background text-foreground hover:border-foreground/40 hover:bg-muted"
                }`}
                aria-label="Dislike article"
              >
                <motion.span
                  key={`post-dislike-icon-${postReaction === "dislike"}`}
                  initial={{ scale: 0.75, rotate: 16 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 520, damping: 20 }}
                  className="inline-flex"
                >
                  <ThumbsDown className={`h-4 w-4 ${postReaction === "dislike" ? "fill-current" : ""}`} />
                </motion.span>
                <motion.span
                  key={`post-dislike-count-${localDislikes}`}
                  initial={{ y: 4, opacity: 0.5 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.18 }}
                  className="tabular-nums"
                >
                  {localDislikes}
                </motion.span>
                <span>{localDislikes === 1 ? "Dislike" : "Dislikes"}</span>
              </motion.button>
            </div>
          </motion.div>

          {/* Comments / Discussion Section */}
          <div className="pt-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h3 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
                  Discussion
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 font-mono text-xs font-semibold text-foreground">
                  <MessageSquare className="h-3 w-3 text-emerald-500" />
                  {comments?.length ?? 0}
                </span>
              </div>

              <div className="inline-flex rounded-xl border border-border bg-muted/40 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setCommentSort("newest")}
                  className={`rounded-lg px-3 py-1 font-medium transition-all ${
                    commentSort === "newest"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Newest
                </button>
                <button
                  type="button"
                  onClick={() => setCommentSort("top")}
                  className={`rounded-lg px-3 py-1 font-medium transition-all ${
                    commentSort === "top"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Most Liked
                </button>
              </div>
            </div>

            {/* Modern Unified Comment Composer */}
            <form
              onSubmit={handleCommentSubmit}
              className="mb-7 overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition-colors focus-within:border-emerald-500/50"
            >
              {/* Invisible honeypot field to block automated spam bots */}
              <div aria-hidden="true" className="hidden">
                <label htmlFor="comment-website">Website</label>
                <input
                  id="comment-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={commentWebsite}
                  onChange={e => setCommentWebsite(e.target.value)}
                />
              </div>

              {/* Composer Top Bar: Live Avatar Initials + Name Input */}
              <div className="flex items-center gap-3 border-b border-border/70 bg-muted/25 px-4 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-background font-mono text-xs font-bold text-foreground">
                  {commentName.trim() ? getInitials(commentName) : <UserRound className="h-4 w-4 text-muted-foreground" />}
                </span>
                <Input
                  placeholder="Your name..."
                  value={commentName}
                  onChange={e => setCommentName(e.target.value)}
                  maxLength={50}
                  required
                  className="h-8 max-w-xs border-0 bg-transparent px-1 text-sm font-medium shadow-none focus-visible:ring-0"
                />
              </div>

              {/* Composer Body */}
              <div className="p-3 sm:p-4">
                <Textarea
                  placeholder="Share your thoughts, feedback, or ask a technical question..."
                  value={commentBody}
                  onChange={e => setCommentBody(e.target.value)}
                  maxLength={1000}
                  required
                  rows={3}
                  className="resize-none border-0 bg-transparent px-1 py-0 text-sm leading-relaxed shadow-none focus-visible:ring-0"
                />
              </div>

              {/* Composer Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-muted/20 px-4 py-2.5">
                <span className="font-mono text-[11px] text-muted-foreground">
                  {commentBody.length} / 1000 chars
                </span>
                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.96 }}>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={commentMutation.isPending || !commentName.trim() || !commentBody.trim()}
                    className="h-8 gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{commentMutation.isPending ? "Posting..." : "Post Comment"}</span>
                  </Button>
                </motion.div>
              </div>
            </form>

            {/* Comments Feed */}
            <div className="space-y-3.5">
              {sortedComments.length > 0 ? (
                sortedComments.map(comment => {
                  const reaction = getCommentReaction(comment.id);
                  const counts = commentCounts[comment.id] ?? {
                    likes: comment.likes ?? 0,
                    dislikes: comment.dislikes ?? 0,
                  };
                  const commentDate = new Date(comment.createdAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  });

                  return (
                    <motion.div
                      key={comment.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      className={`rounded-2xl border bg-card/80 p-4 transition-colors hover:border-foreground/20 sm:p-5 ${
                        comment.isAuthor
                          ? "border-border border-l-2 border-l-emerald-500"
                          : "border-border/80"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-bold ${
                              comment.isAuthor
                                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "border-border bg-muted text-foreground"
                            }`}
                          >
                            {getInitials(comment.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-semibold text-foreground">
                                {comment.name}
                              </span>
                              {comment.isAuthor && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                  <ShieldCheck className="h-3 w-3" />
                                  Author
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {commentDate}
                            </span>
                          </div>
                        </div>
                      </div>

                      <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90 sm:pl-12">
                        {comment.content}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-2 sm:pl-12">
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.9 }}
                          onClick={() => handleCommentReact(comment.id, "like")}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                            reaction === "like"
                              ? "border-emerald-500 bg-emerald-500 text-zinc-950 shadow-xs"
                              : "border-border bg-background text-foreground hover:border-emerald-500/50 hover:bg-muted"
                          }`}
                          aria-label="Like comment"
                        >
                          <motion.span
                            key={`c-like-${comment.id}-${reaction === "like"}`}
                            initial={{ scale: 0.75, rotate: -14 }}
                            animate={{ scale: 1, rotate: 0 }}
                            transition={{ type: "spring", stiffness: 520, damping: 20 }}
                            className="inline-flex"
                          >
                            <ThumbsUp className={`h-3.5 w-3.5 ${reaction === "like" ? "fill-current" : ""}`} />
                          </motion.span>
                          <span className="tabular-nums">{counts.likes}</span>
                        </motion.button>

                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.9 }}
                          onClick={() => handleCommentReact(comment.id, "dislike")}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                            reaction === "dislike"
                              ? "border-foreground bg-foreground text-background shadow-xs"
                              : "border-border bg-background text-foreground hover:border-foreground/40 hover:bg-muted"
                          }`}
                          aria-label="Dislike comment"
                        >
                          <motion.span
                            key={`c-dislike-${comment.id}-${reaction === "dislike"}`}
                            initial={{ scale: 0.75, rotate: 14 }}
                            animate={{ scale: 1, rotate: 0 }}
                            transition={{ type: "spring", stiffness: 520, damping: 20 }}
                            className="inline-flex"
                          >
                            <ThumbsDown className={`h-3.5 w-3.5 ${reaction === "dislike" ? "fill-current" : ""}`} />
                          </motion.span>
                          <span className="tabular-nums">{counts.dislikes}</span>
                        </motion.button>
                      </div>
                    </motion.div>
                  );
                })
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 px-6 py-10 text-center">
                  <MessageSquare className="mb-2 h-7 w-7 text-muted-foreground/50" />
                  <p className="text-sm font-medium text-foreground">No comments yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Be the first to share your thoughts or ask a question!
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
        </div>
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}
