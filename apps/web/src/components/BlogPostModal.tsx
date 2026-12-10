import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Streamdown } from "streamdown";
import {
  Calendar,
  Clock,
  Download,
  ExternalLink,
  Link2,
  MessageSquare,
  Paperclip,
  Tag,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { useState, useMemo } from "react";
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

  const handleCopyLink = async () => {
    if (!post) return;
    const shareUrl = `${window.location.origin}/?blog=${encodeURIComponent(post.slug)}#blog`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Article link copied to clipboard");
    } catch {
      toast.error("Could not copy link");
    }
  };

  if (!post) return null;

  const tagList = (post.tags ?? "").split(",").map(t => t.trim()).filter(Boolean);
  const dateFormatted = new Date(post.createdAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="backup-scroll w-[95vw] max-w-[95vw] sm:max-w-[90vw] md:max-w-[80vw] lg:max-w-[70vw] xl:max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-3 mb-2">
            <Badge variant="outline" className="text-xs font-mono uppercase tracking-wider">
              {normalizeBlogCategory(post.category)}
            </Badge>
            <span className="flex items-center gap-1 text-xs text-muted-foreground font-mono">
              <Calendar className="w-3.5 h-3.5" /> {dateFormatted}
            </span>
            <span className="flex items-center gap-1 text-xs text-muted-foreground font-mono">
              <Clock className="w-3.5 h-3.5" /> {post.readTime}
            </span>
          </div>
          <DialogTitle className="text-2xl sm:text-3xl font-serif font-bold tracking-tight text-left">
            {post.title}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-sm sm:text-base pt-2 text-left">
            {post.summary}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-5 space-y-6">
          {post.coverImage && (
            <div className="rounded-lg overflow-hidden border border-border shadow-md aspect-[21/9] relative">
              <img
                src={post.coverImage}
                alt={post.title}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          {/* Article markdown content */}
          <div className="prose dark:prose-invert max-w-none pt-4 border-t border-border text-foreground">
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

          {/* Post Reaction & Share Bar */}
          <div className="pt-5 border-t border-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant={postReaction === "like" ? "default" : "outline"}
                size="sm"
                onClick={() => handlePostReact("like")}
                className="gap-1.5"
              >
                <ThumbsUp className={`w-4 h-4 ${postReaction === "like" ? "fill-current" : ""}`} />
                <span>{localLikes}</span>
                <span className="hidden sm:inline">{localLikes === 1 ? "Like" : "Likes"}</span>
              </Button>

              <Button
                type="button"
                variant={postReaction === "dislike" ? "default" : "outline"}
                size="sm"
                onClick={() => handlePostReact("dislike")}
                className="gap-1.5"
              >
                <ThumbsDown className={`w-4 h-4 ${postReaction === "dislike" ? "fill-current" : ""}`} />
                <span>{localDislikes}</span>
                <span className="hidden sm:inline">{localDislikes === 1 ? "Dislike" : "Dislikes"}</span>
              </Button>

              <div className="ml-2 text-sm text-muted-foreground flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4" />
                <span>{comments?.length ?? 0} {comments?.length === 1 ? "Comment" : "Comments"}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {getSafeHref(post.externalUrl) && (
                <Button type="button" variant="outline" size="sm" asChild className="gap-1.5">
                  <a href={getSafeHref(post.externalUrl)} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Link</span>
                  </a>
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" onClick={() => void handleCopyLink()} className="gap-1.5">
                <Link2 className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </Button>
            </div>
          </div>

          {/* Comments Section */}
          <div className="pt-6 border-t border-border">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <h3 className="text-xl font-serif font-semibold">
                Discussion ({comments?.length ?? 0})
              </h3>
              <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCommentSort("newest")}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    commentSort === "newest"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Newest
                </button>
                <button
                  type="button"
                  onClick={() => setCommentSort("top")}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    commentSort === "top"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Most Liked
                </button>
              </div>
            </div>

            <form
              onSubmit={handleCommentSubmit}
              className="space-y-3.5 mb-7 bg-muted/30 p-4 sm:p-5 rounded-xl border border-border"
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
              <div>
                <Input
                  placeholder="Your Name"
                  value={commentName}
                  onChange={(e) => setCommentName(e.target.value)}
                  maxLength={50}
                  required
                  className="max-w-xs bg-background"
                />
              </div>
              <div>
                <Textarea
                  placeholder="Share your thoughts or ask a question..."
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  maxLength={1000}
                  required
                  rows={3}
                  className="bg-background resize-none"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">
                  {commentBody.length} / 1000
                </span>
                <Button
                  type="submit"
                  size="sm"
                  disabled={commentMutation.isPending || !commentName.trim() || !commentBody.trim()}
                >
                  {commentMutation.isPending ? "Posting..." : "Post Comment"}
                </Button>
              </div>
            </form>

            <div className="space-y-4">
              {sortedComments.length > 0 ? (
                sortedComments.map((comment) => {
                  const reaction = getCommentReaction(comment.id);
                  const counts = commentCounts[comment.id] ?? {
                    likes: comment.likes ?? 0,
                    dislikes: comment.dislikes ?? 0,
                  };
                  return (
                    <div
                      key={comment.id}
                      className="rounded-xl border border-border/70 bg-card/60 p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-xs font-semibold text-foreground">
                            {getInitials(comment.name)}
                          </span>
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="font-semibold text-sm text-foreground truncate">
                              {comment.name}
                            </span>
                            {comment.isAuthor && (
                              <Badge variant="default" className="text-[10px] px-1.5 py-0 h-4 uppercase tracking-wider">
                                Author
                              </Badge>
                            )}
                          </div>
                        </div>
                        <span className="text-xs text-muted-foreground shrink-0">
                          {new Date(comment.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      <p className="text-muted-foreground text-sm whitespace-pre-wrap leading-relaxed pl-10">
                        {comment.content}
                      </p>

                      <div className="flex items-center gap-2 pl-10 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCommentReact(comment.id, "like")}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            reaction === "like"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          }`}
                          aria-label="Like comment"
                        >
                          <ThumbsUp className={`w-3.5 h-3.5 ${reaction === "like" ? "fill-current" : ""}`} />
                          <span>{counts.likes}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCommentReact(comment.id, "dislike")}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            reaction === "dislike"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          }`}
                          aria-label="Dislike comment"
                        >
                          <ThumbsDown className={`w-3.5 h-3.5 ${reaction === "dislike" ? "fill-current" : ""}`} />
                          <span>{counts.dislikes}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-muted-foreground text-sm italic text-center py-4">
                  No comments yet. Be the first to start the discussion!
                </p>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
