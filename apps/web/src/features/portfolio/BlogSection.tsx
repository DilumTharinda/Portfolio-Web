import { lazy } from "react";
import { motion } from "framer-motion";
import { BlogPostItem } from "@/components/BlogPostModal";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, Calendar, Clock } from "lucide-react";
import type { RouterOutputs } from "@/lib/trpc";

export function BlogSection({
  blogPosts,
  onSelectPost,
}: {
  blogPosts: RouterOutputs["portfolio"]["getBlogPosts"];
  onSelectPost: (post: BlogPostItem) => void;
}) {
  const renderBlogPost = (b: any, uniqueKey: string) => (
    <div 
      key={uniqueKey}
      onClick={() => {
        onSelectPost(b);
      }}
      className="group rounded-xl border border-border bg-card overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col cursor-pointer"
    >
      {b.coverImage && (
        <div className="aspect-[16/9] relative overflow-hidden bg-muted">
          <img 
            src={b.coverImage} 
            alt={b.title} 
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          <div className="absolute top-3 left-3">
            <Badge className="bg-background/90 text-foreground backdrop-blur-md font-mono text-xs border border-border">
              {b.category}
            </Badge>
          </div>
        </div>
      )}

      <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <div className="flex items-center gap-3 text-xs text-muted-foreground font-mono">
            <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> {new Date(b.createdAt).toLocaleDateString()}</span>
            <span>·</span>
            <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {b.readTime}</span>
          </div>

          <h3 className="text-xl font-serif font-bold group-hover:text-primary transition-colors line-clamp-2">
            {b.title}
          </h3>
          <p className="text-muted-foreground text-sm line-clamp-3 leading-relaxed">
            {b.summary}
          </p>
        </div>

        <div className="pt-4 border-t border-border flex items-center justify-between text-xs font-bold text-primary">
          <span>Read Article</span>
          <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
        </div>
      </div>
    </div>
  );

  return (
    <motion.section 
      id="blog" 
      className="py-20 border-t border-border bg-card/30"
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.7 }}
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Technical Insights & Articles</span>
          <h2 className="text-3xl md:text-4xl font-serif font-bold">Engineering Insights</h2>
          <p className="text-muted-foreground">
            Deep dives into distributed systems, Kubernetes resilience, edge AI, and full stack performance.
          </p>
        </div>

        <div className="relative h-[650px] w-full overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_5%,black_95%,transparent)] rounded-xl px-2 -mx-2">
          <motion.div
            animate={{ y: ["0%", "-50%"] }}
            transition={{ ease: "linear", duration: 30, repeat: Infinity }}
            className="flex flex-col gap-8 w-full pb-8"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {blogPosts.map((b: any, i: number) => renderBlogPost(b, `orig-${b.id}-${i}`))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8" aria-hidden="true">
              {blogPosts.map((b: any, i: number) => renderBlogPost(b, `dup-${b.id}-${i}`))}
            </div>
          </motion.div>
        </div>
      </div>
    </motion.section>
  );
}
