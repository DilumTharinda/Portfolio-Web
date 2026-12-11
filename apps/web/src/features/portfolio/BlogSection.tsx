import { useMemo, useState } from "react";
import { BlogPostItem } from "@/components/BlogPostModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BLOG_CATEGORIES, normalizeBlogCategory } from "@shared/const";
import { ArrowRight, Calendar, Clock, FileText, MessageSquare, Paperclip, ThumbsDown, ThumbsUp } from "lucide-react";
import { ScrollReveal, StaggerContainer, StaggerItem } from "@/components/motion/ScrollReveal";
import type { RouterOutputs } from "@/lib/trpc";

export function BlogSection({
  blogPosts,
  onSelectPost,
}: {
  blogPosts: RouterOutputs["portfolio"]["getBlogPosts"];
  onSelectPost: (post: BlogPostItem) => void;
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [showAll, setShowAll] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: blogPosts.length };
    for (const cat of BLOG_CATEGORIES) counts[cat] = 0;
    for (const post of blogPosts) {
      const cat = normalizeBlogCategory(post.category);
      counts[cat] = (counts[cat] ?? 0) + 1;
    }
    return counts;
  }, [blogPosts]);

  const filteredPosts = useMemo(() => {
    if (selectedCategory === "All") return blogPosts;
    return blogPosts.filter(p => normalizeBlogCategory(p.category) === selectedCategory);
  }, [blogPosts, selectedCategory]);

  const visiblePosts = showAll ? filteredPosts : filteredPosts.slice(0, 6);

  return (
    <section
      id="blog"
      className="overflow-x-clip border-t border-border bg-card/30 py-10 md:py-12"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <ScrollReveal variant="drop-down" className="mx-auto mb-7 max-w-3xl space-y-2 text-center">
          <h2 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            Engineering Insights
          </h2>
          <p className="text-sm text-muted-foreground sm:text-base">
            Deep dives into DevOps &amp; Cloud, IoT &amp; Embedded systems, Software Development, AI, and UI/UX.
          </p>
        </ScrollReveal>

        {/* Category Filter Pills */}
        <ScrollReveal variant="fade-up" delay={0.08} className="mb-7 flex flex-wrap items-center justify-center gap-2">
          {["All", ...BLOG_CATEGORIES].map(category => {
            const count = categoryCounts[category] ?? 0;
            const isActive = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => {
                  setSelectedCategory(category);
                  setShowAll(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                  isActive
                    ? "border-foreground bg-foreground text-background shadow-sm"
                    : "border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                }`}
              >
                <span>{category}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                    isActive ? "bg-background/20 text-background" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </ScrollReveal>

        {/* Blog Grid */}
        {visiblePosts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/50 p-12 text-center">
            <p className="text-sm text-muted-foreground">
              No articles published in <strong>{selectedCategory}</strong> yet.
            </p>
          </div>
        ) : (
          <StaggerContainer
            key={selectedCategory}
            stagger={0.07}
            className="portfolio-depth-grid grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3"
          >
            {visiblePosts.map(b => {
              const category = normalizeBlogCategory(b.category);
              const tags = String(b.tags ?? "")
                .split(",")
                .map((t: string) => t.trim())
                .filter(Boolean)
                .slice(0, 3);
              const showImg = Boolean(b.coverImage && !failedImages[b.id]);

              const openPost = () =>
                onSelectPost({
                  ...b,
                  category,
                  tags: b.tags ?? "",
                  likes: b.likes ?? 0,
                  dislikes: b.dislikes ?? 0,
                  commentCount: b.commentCount ?? 0,
                });

              return (
                <StaggerItem key={b.id} variant="fade-up" className="flex">
                <article
                  role="button"
                  tabIndex={0}
                  onClick={openPost}
                  onKeyDown={e => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openPost();
                    }
                  }}
                  className="portfolio-depth-card group flex w-full cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="aspect-[16/9] relative overflow-hidden bg-muted/60">
                    {showImg ? (
                      <img
                        src={b.coverImage!}
                        alt={b.title}
                        loading="lazy"
                        decoding="async"
                        onError={() => setFailedImages(prev => ({ ...prev, [b.id]: true }))}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-muted to-muted/40">
                        <FileText className="h-10 w-10 text-muted-foreground/50" />
                      </div>
                    )}
                    <div className="absolute top-3 left-3">
                      <Badge className="bg-background/90 text-foreground backdrop-blur-md font-mono text-xs border border-border">
                        {category}
                      </Badge>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2.5 text-xs text-muted-foreground font-mono">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {new Date(b.createdAt).toLocaleDateString()}
                        </span>
                        <span>·</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {b.readTime}
                        </span>
                      </div>

                      <h3 className="line-clamp-2 text-lg font-bold tracking-tight text-foreground transition-colors group-hover:text-emerald-500">
                        {b.title}
                      </h3>

                      <p className="text-muted-foreground text-sm line-clamp-3 leading-relaxed">
                        {b.summary}
                      </p>

                      {tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {tags.map((tag, idx) => (
                            <span
                              key={idx}
                              className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-3.5 border-t border-border flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-3 text-muted-foreground">
                        <span className="inline-flex items-center gap-1" title="Likes">
                          <ThumbsUp className="w-3.5 h-3.5" /> {b.likes ?? 0}
                        </span>
                        <span className="inline-flex items-center gap-1" title="Dislikes">
                          <ThumbsDown className="w-3.5 h-3.5" /> {b.dislikes ?? 0}
                        </span>
                        <span className="inline-flex items-center gap-1" title="Comments">
                          <MessageSquare className="w-3.5 h-3.5" /> {b.commentCount ?? 0}
                        </span>
                        {Array.isArray(b.attachments) && b.attachments.length > 0 && (
                          <span className="inline-flex items-center gap-1" title="Attachments">
                            <Paperclip className="w-3.5 h-3.5" /> {b.attachments.length}
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 font-bold text-primary">
                        Read
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                      </span>
                    </div>
                  </div>
                </article>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        )}

        {filteredPosts.length > 6 && (
          <div className="mt-10 flex justify-center">
            <Button variant="outline" onClick={() => setShowAll(prev => !prev)}>
              {showAll ? "Show Fewer Articles" : `View All ${filteredPosts.length} Articles`}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
