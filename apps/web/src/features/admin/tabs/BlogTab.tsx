import { useState } from "react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { MediaUploadInput } from "@/features/admin/components/MediaUploadInput";

export function BlogTab({
  blogPosts,
  refetchBlog,
}: {
  blogPosts: RouterOutputs["portfolio"]["getAdminBlogPosts"];
  refetchBlog: () => unknown;
}) {
  // Blog form state
  const [blogId, setBlogId] = useState<number | undefined>();
  const [blogTitle, setBlogTitle] = useState("");
  const [blogSlug, setBlogSlug] = useState("");
  const [blogSummary, setBlogSummary] = useState("");
  const [blogContent, setBlogContent] = useState("");
  const [blogCategory, setBlogCategory] = useState<"DevOps" | "IoT" | "Full Stack">("DevOps");
  const [blogCoverImage, setBlogCoverImage] = useState("");
  const [blogReadTime, setBlogReadTime] = useState("5 min read");

  const resetBlogForm = () => {
    setBlogId(undefined);
    setBlogTitle("");
    setBlogSlug("");
    setBlogSummary("");
    setBlogContent("");
    setBlogCategory("DevOps");
    setBlogCoverImage("");
    setBlogReadTime("5 min read");
  };

  const upsertBlogPost = trpc.portfolio.upsertBlogPost.useMutation({
    onSuccess: () => {
      toast.success("Blog post saved successfully");
      refetchBlog();
      resetBlogForm();
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
  });

  const deleteBlogPost = trpc.portfolio.deleteBlogPost.useMutation({
    onSuccess: () => {
      toast.success("Blog post deleted");
      refetchBlog();
    },
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle>{blogId ? "Edit Blog Post" : "Create Blog Post"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => {
            e.preventDefault();
            upsertBlogPost.mutate({
              id: blogId,
              title: blogTitle,
              slug: blogSlug || blogTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
              summary: blogSummary,
              content: blogContent,
              category: blogCategory,
              tags: blogCategory,
              coverImage: blogCoverImage || undefined,
              readTime: blogReadTime,
            });
          }} className="space-y-4">
            <div className="space-y-2">
              <Label>Title</Label>
              <Input value={blogTitle} onChange={e => setBlogTitle(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Slug</Label>
              <Input value={blogSlug} onChange={e => setBlogSlug(e.target.value)} placeholder="auto-generated-slug" />
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={blogCategory} onValueChange={(val: any) => setBlogCategory(val)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="DevOps">DevOps</SelectItem>
                  <SelectItem value="IoT">IoT</SelectItem>
                  <SelectItem value="Full Stack">Full Stack</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Cover Image URL</Label>
              <MediaUploadInput value={blogCoverImage} onChange={setBlogCoverImage} folder="blog" accept="image/*" placeholder="https://images.unsplash.com/..." />
            </div>
            <div className="space-y-2">
              <Label>Read Time</Label>
              <Input value={blogReadTime} onChange={e => setBlogReadTime(e.target.value)} placeholder="5 min read" required />
            </div>
            <div className="space-y-2">
              <Label>Summary</Label>
              <Textarea value={blogSummary} onChange={e => setBlogSummary(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Content (Markdown supported)</Label>
              <Textarea className="min-h-[150px]" value={blogContent} onChange={e => setBlogContent(e.target.value)} required />
            </div>

            <div className="flex gap-2 pt-2">
              <Button type="submit" className="flex-1">{blogId ? "Update" : "Publish"}</Button>
              {blogId && <Button type="button" variant="outline" onClick={resetBlogForm}>Cancel</Button>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle>Existing Blog Posts</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {blogPosts.map((b: any) => (
              <div key={b.id} className="flex items-center justify-between p-4 border border-border rounded-lg bg-card">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{b.title}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-secondary font-mono">{b.category}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{b.summary}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => {
                    setBlogId(b.id);
                    setBlogTitle(b.title);
                    setBlogSlug(b.slug);
                    setBlogSummary(b.summary);
                    setBlogContent(b.content);
                    setBlogCategory(b.category);
                    setBlogCoverImage(b.coverImage || "");
                    setBlogReadTime(b.readTime);
                  }}>Edit</Button>
                  <Button size="sm" variant="destructive" onClick={() => deleteBlogPost.mutate({ id: b.id })}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
