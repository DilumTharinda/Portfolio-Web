import { useState, useEffect } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { useTheme } from "@/contexts/ThemeContext";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Activity, ArrowLeft, Award, Code2, Database, Download, FileText, FolderGit2,
  Bell, History, LayoutDashboard, Mail, Menu, Moon, PanelLeftClose, PanelLeftOpen, Search,
  Shield, Sun, Trash2, Upload, UserRound, X,
} from "lucide-react";
import { Link } from "wouter";
import { AuditLogPanel } from "@/components/admin/AuditLogPanel";

type MediaFolder = "profile" | "cv" | "projects" | "certificates" | "blog";

const MediaUploadInput = ({
  value,
  onChange,
  folder,
  accept = "image/*",
  buttonLabel = "Upload File",
  placeholder,
  requirePdf = false,
}: {
  value: string;
  onChange: (url: string) => void;
  folder: MediaFolder;
  accept?: string;
  buttonLabel?: string;
  placeholder?: string;
  requirePdf?: boolean;
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const getSignature = trpc.portfolio.getMediaUploadSignature.useMutation();
  const deleteMedia = trpc.portfolio.deleteMediaByUrl.useMutation();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (requirePdf && file.type !== "application/pdf") {
      toast.error("Please upload a PDF file");
      e.target.value = "";
      return;
    }

    setIsUploading(true);
    try {
      const sig = await getSignature.mutateAsync({ folder });
      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", sig.apiKey);
      formData.append("timestamp", String(sig.timestamp));
      formData.append("signature", sig.signature);
      formData.append("folder", sig.folder);

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${sig.cloudName}/auto/upload`,
        {
          method: "POST",
          body: formData,
        }
      );

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || "Cloudinary upload failed");
      }

      const data = await res.json();
      const prefix = `${sig.folder}/`;
      const rawId = typeof data.public_id === "string" && data.public_id.startsWith(prefix)
        ? data.public_id.slice(prefix.length)
        : (data.public_id || "").split("/").pop();
      const filename = data.format && rawId && !rawId.endsWith(`.${data.format}`)
        ? `${rawId}.${data.format}`
        : rawId;
      const rtQuery = data.resource_type && data.resource_type !== "image"
        ? `?rt=${data.resource_type}`
        : "";
      const cleanUrl = filename ? `/media/${folder}/${filename}${rtQuery}` : data.secure_url;
      onChange(cleanUrl);
      toast.success("File uploaded to Cloudinary");
    } catch (error: any) {
      toast.error(`Error uploading file: ${error.message}`);
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleClear = async () => {
    if (!value) return;
    setIsDeleting(true);
    try {
      await deleteMedia.mutateAsync({ url: value });
      onChange("");
      toast.success("Media removed");
    } catch (error: any) {
      toast.error(`Error removing media: ${error.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
      <Input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1"
      />
      <div className="relative w-full sm:w-auto">
        <Button type="button" variant="outline" disabled={isUploading || isDeleting} className="w-full shrink-0 gap-2 sm:w-auto">
          <Upload className="w-4 h-4" />
          {isUploading ? "Uploading..." : buttonLabel}
        </Button>
        <input
          type="file"
          accept={accept}
          onChange={handleFileChange}
          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full disabled:cursor-not-allowed"
          disabled={isUploading || isDeleting}
          title={buttonLabel}
        />
      </div>
      {value && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={handleClear}
          disabled={isUploading || isDeleting}
          title="Delete media"
          className="shrink-0 self-start text-destructive hover:text-destructive sm:self-auto"
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      )}
    </div>
  );
};

type StatCardProps = {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
};

function StatCard({ label, value, icon: Icon, accent }: StatCardProps) {
  return (
    <Card className="border-border/80 bg-card/80 shadow-none">
      <CardContent className="flex items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{value.toLocaleString()}</p>
          <p className="mt-1 text-xs text-muted-foreground">Current portfolio total</p>
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${accent}`}>
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}

type ActivityRecord = {
  id: string | number;
  type: string;
  item: string;
  timestamp?: number;
};

function getRecordTimestamp(record: Record<string, any>) {
  const value = record.updatedAt ?? record.createdAt ?? record.issueDate;
  if (!value) return undefined;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? undefined : timestamp;
}

const navigationItems = [
  { value: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
  { value: "profile", label: "Profile & Theme", icon: UserRound },
  { value: "skills", label: "Skills", icon: Code2 },
  { value: "projects", label: "Projects", icon: FolderGit2 },
  { value: "certificates", label: "Certificates", icon: Award },
  { value: "blog", label: "Blog Posts", icon: FileText },
  { value: "messages", label: "Messages", icon: Mail },
  { value: "audit", label: "Audit Log", icon: History },
  { value: "database", label: "Database Backup", icon: Database },
];

function DashboardOverview({
  projects,
  blogPosts,
  certificates,
  messages,
  skills,
  onNavigate,
}: {
  projects: any[];
  blogPosts: any[];
  certificates: any[];
  messages: any[];
  skills: any[];
  onNavigate: (section: string) => void;
}) {
  const [trafficDays, setTrafficDays] = useState<7 | 30 | 90>(7);
  const trafficSources = trpc.portfolio.getTrafficSources.useQuery(
    { days: trafficDays },
    { staleTime: 60_000 },
  );
  const stats = [
    { label: "Total Projects", value: projects.length, icon: FolderGit2, accent: "bg-sky-500/10 text-sky-400" },
    { label: "Published Blogs", value: blogPosts.length, icon: FileText, accent: "bg-violet-500/10 text-violet-400" },
    { label: "Certificates", value: certificates.length, icon: Award, accent: "bg-amber-500/10 text-amber-400" },
    { label: "Inbox Messages", value: messages.length, icon: Mail, accent: "bg-emerald-500/10 text-emerald-400" },
  ];
  const records: ActivityRecord[] = [
    ...projects.map((record: any) => ({ id: `project-${record.id}`, type: "Project", item: record.title, timestamp: getRecordTimestamp(record) })),
    ...blogPosts.map((record: any) => ({ id: `blog-${record.id}`, type: "Blog post", item: record.title, timestamp: getRecordTimestamp(record) })),
    ...certificates.map((record: any) => ({ id: `certificate-${record.id}`, type: "Certificate", item: record.title, timestamp: getRecordTimestamp(record) })),
    ...messages.map((record: any) => ({ id: `message-${record.id}`, type: "Message", item: record.subject || `Message from ${record.name}`, timestamp: getRecordTimestamp(record) })),
    ...skills.map((record: any) => ({ id: `skill-${record.id}`, type: "Skill", item: record.name, timestamp: getRecordTimestamp(record) })),
  ];
  const datedRecords = records.filter(record => record.timestamp !== undefined);
  const chartData = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const start = date.getTime();
    const end = start + 24 * 60 * 60 * 1000;
    return {
      day: date.toLocaleDateString(undefined, { weekday: "short" }),
      updates: datedRecords.filter(record => record.timestamp! >= start && record.timestamp! < end).length,
    };
  });
  const latestActivity = [...datedRecords]
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
    .slice(0, 6);
  const trafficByDay = new Map((trafficSources.data?.daily ?? []).map(item => [item.day, item.visits]));
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const trafficChartData = Array.from({ length: trafficDays }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() - (trafficDays - index - 1));
    const dateKey = date.toISOString().slice(0, 10);
    return {
      day: trafficDays === 7
        ? date.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" })
        : date.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" }),
      visits: trafficByDay.get(dateKey) ?? 0,
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-sky-400">Your portfolio, at a glance</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Dashboard Overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your content and keep your portfolio up to date.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {stats.map(stat => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(280px,1fr)]">
        <Card className="border-border/80 bg-card/80 shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Portfolio Activity</CardTitle>
            <CardDescription>Content updates recorded over the last seven days</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="activityFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 16 }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 16 }} />
                  <Tooltip
                    contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)" }}
                    labelStyle={{ color: "var(--muted-foreground)" }}
                  />
                  <Area type="monotone" dataKey="updates" name="Content updates" stroke="#38bdf8" strokeWidth={2} fill="url(#activityFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {datedRecords.length === 0 && (
              <p className="mt-2 text-center text-xs text-muted-foreground">Activity appears here when your content includes a recorded date.</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card/80 shadow-none">
          <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
            <div>
              <CardTitle className="text-base font-semibold">Traffic Sources</CardTitle>
              <CardDescription>Visit and source totals only; data is retained for 90 days. No IP or user-agent is stored.</CardDescription>
            </div>
            <select
              aria-label="Traffic sources date range"
              value={trafficDays}
              onChange={event => {
                const nextDays = Number(event.target.value);
                if (nextDays === 7 || nextDays === 30 || nextDays === 90) setTrafficDays(nextDays);
              }}
              className="h-9 shrink-0 rounded-md border border-input bg-background px-2 text-sm"
            >
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
            </select>
          </CardHeader>
          <CardContent>
            {trafficSources.isError ? (
              <div className="flex h-[280px] flex-col items-center justify-center gap-3 text-center">
                <p className="text-sm text-destructive">Could not load traffic analytics.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => void trafficSources.refetch()}>
                  Try again
                </Button>
              </div>
            ) : !trafficSources.data ? (
              <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">
                Loading traffic analytics…
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm text-muted-foreground">Visits in the last {trafficDays} days</span>
                  <span className="text-2xl font-semibold tabular-nums">{trafficSources.data.total.toLocaleString()}</span>
                </div>
                {trafficSources.data.total === 0 ? (
                  <div className="flex h-[190px] flex-col items-center justify-center rounded-lg border border-dashed border-border/80 px-4 text-center">
                    <Activity className="h-8 w-8 text-muted-foreground/60" />
                    <p className="mt-2 text-sm font-medium">No visits recorded yet</p>
                    <p className="mt-1 text-xs text-muted-foreground">Traffic sources will appear here as visitors browse the portfolio.</p>
                  </div>
                ) : (
                  <>
                    <div className="h-[180px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={trafficChartData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                          <defs>
                            <linearGradient id="trafficFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.28} />
                              <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.01} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                          <XAxis
                            dataKey="day"
                            axisLine={false}
                            tickLine={false}
                            interval={trafficDays === 7 ? 0 : trafficDays === 30 ? 4 : 13}
                            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                          />
                          <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                          <Tooltip
                            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)" }}
                            labelStyle={{ color: "var(--muted-foreground)" }}
                          />
                          <Area type="monotone" dataKey="visits" name="Visits" stroke="#38bdf8" strokeWidth={2} fill="url(#trafficFill)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-2 border-t border-border/70 pt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Top sources</p>
                      {trafficSources.data.sources.length ? trafficSources.data.sources.slice(0, 5).map(source => (
                        <div key={`${source.category}-${source.source}`} className="flex items-center justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate">
                            {source.source}
                            <span className="ml-2 text-xs capitalize text-muted-foreground">{source.category}</span>
                          </span>
                          <span className="shrink-0 font-medium tabular-nums">{source.visits.toLocaleString()}</span>
                        </div>
                      )) : (
                        <p className="text-sm text-muted-foreground">No source attribution available yet.</p>
                      )}
                    </div>
                    {trafficSources.data.campaigns.length > 0 && (
                      <div className="space-y-2 border-t border-border/70 pt-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Top campaigns</p>
                        {trafficSources.data.campaigns.slice(0, 3).map((campaign, index) => (
                          <div key={`${campaign.campaign}-${campaign.source}-${index}`} className="flex items-center justify-between gap-3 text-sm">
                            <span className="min-w-0 truncate">{campaign.campaign}</span>
                            <span className="shrink-0 font-medium tabular-nums">{campaign.visits.toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/80 bg-card/80 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">Latest Activity</CardTitle>
          <CardDescription>Recent items currently stored in your portfolio</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {latestActivity.length === 0 ? (
            <div className="px-6 pb-6 text-sm text-muted-foreground">No dated portfolio activity to show yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-y border-border/70 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-6 py-3 font-medium">Type</th>
                    <th className="px-6 py-3 font-medium">Item</th>
                    <th className="px-6 py-3 font-medium">Updated</th>
                    <th className="px-6 py-3 text-right font-medium">Manage</th>
                  </tr>
                </thead>
                <tbody>
                  {latestActivity.map(item => (
                    <tr key={item.id} className="border-b border-border/50 last:border-0">
                      <td className="px-6 py-3 text-muted-foreground">{item.type}</td>
                      <td className="max-w-[360px] truncate px-6 py-3 font-medium">{item.item}</td>
                      <td className="whitespace-nowrap px-6 py-3 text-muted-foreground">
                        {item.timestamp !== undefined ? new Date(item.timestamp).toLocaleDateString() : "Date unavailable"}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => onNavigate(
                          item.type === "Project" ? "projects" :
                            item.type === "Blog post" ? "blog" :
                              item.type === "Certificate" ? "certificates" :
                                item.type === "Message" ? "messages" : "skills"
                        )}>
                          Open
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function Admin() {
  const { user, isAuthenticated, loading } = useAuth({
    redirectOnUnauthenticated: true,
    redirectPath: "/login"
  });
  const { theme, toggleTheme } = useTheme();
  const [activeSection, setActiveSection] = useState("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Queries
  const { data: profile, refetch: refetchProfile } = trpc.portfolio.getProfile.useQuery();
  const { data: projects = [], refetch: refetchProjects } = trpc.portfolio.getProjects.useQuery();
  const { data: certificates = [], refetch: refetchCertificates } = trpc.portfolio.getCertificates.useQuery();
  const { data: blogPosts = [], refetch: refetchBlog } = trpc.portfolio.getBlogPosts.useQuery();
  const { data: messages = [] } = trpc.portfolio.getContactMessages.useQuery();
  const { data: skills = [], refetch: refetchSkills } = trpc.portfolio.getSkills.useQuery();

  const searchTerm = searchQuery.trim().toLowerCase();
  const searchMatches = searchTerm
    ? [
        ...navigationItems
          .filter(item => item.label.toLowerCase().includes(searchTerm))
          .map(item => ({ id: `section-${item.value}`, label: item.label, detail: "Section", section: item.value })),
        ...[
          ...projects.map((item: any) => ({ id: `project-${item.id}`, label: item.title, detail: "Project", section: "projects" })),
          ...blogPosts.map((item: any) => ({ id: `blog-${item.id}`, label: item.title, detail: "Blog post", section: "blog" })),
          ...certificates.map((item: any) => ({ id: `certificate-${item.id}`, label: item.title, detail: "Certificate", section: "certificates" })),
          ...messages.map((item: any) => ({ id: `message-${item.id}`, label: item.subject || item.name, detail: "Message", section: "messages" })),
          ...skills.map((item: any) => ({ id: `skill-${item.id}`, label: item.name, detail: "Skill", section: "skills" })),
        ].filter(item => item.label?.toLowerCase().includes(searchTerm)),
      ].slice(0, 7)
    : [];
  const activeSectionLabel = navigationItems.find(item => item.value === activeSection)?.label ?? "Dashboard Overview";

  // Profile form state
  const [profileName, setProfileName] = useState("");
  const [profileTitle, setProfileTitle] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profileAvatarUrl, setProfileAvatarUrl] = useState("");
  const [profileCvUrl, setProfileCvUrl] = useState("");
  const [profileGithubUrl, setProfileGithubUrl] = useState("");
  const [profileLinkedinUrl, setProfileLinkedinUrl] = useState("");
  const [profileTwitterUrl, setProfileTwitterUrl] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [activeTheme, setActiveTheme] = useState<"devops" | "iot" | "fullstack">("devops");

  useEffect(() => {
    if (profile) {
      const p = profile as any;
      setProfileName(p.name ?? "");
      setProfileTitle(p.title ?? "");
      setProfileBio(p.bio ?? "");
      setProfileAvatarUrl(p.avatarUrl ?? "");
      setProfileCvUrl(p.cvUrl ?? "");
      setProfileGithubUrl(p.githubUrl ?? "");
      setProfileLinkedinUrl(p.linkedinUrl ?? "");
      setProfileTwitterUrl(p.twitterUrl ?? "");
      setProfileEmail(p.email ?? "");
      setActiveTheme((p.activeTheme as "devops" | "iot" | "fullstack") ?? "devops");
    }
  }, [profile]);

  const updateProfile = trpc.portfolio.updateProfile.useMutation({
    onSuccess: () => {
      toast.success("Profile and active theme updated successfully!");
      refetchProfile();
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
  });

  // Backup download mutation
  const downloadBackup = trpc.portfolio.downloadBackup.useMutation({
    onSuccess: (data: any) => {
      const backup = {
        exportedAt: data.exportedAt || new Date().toISOString(),
        version: data.version || "1.0.0",
        source: data.source || "supabase-postgresql",
        users: data.users || [],
        projects: data.projects || [],
        certificates: data.certificates || [],
        blogPosts: data.blogPosts || [],
        blogComments: data.blogComments || [],
        contactMessages: data.contactMessages || [],
        profileSettings: data.profileSettings || [],
        skills: data.skills || [],
      };

      const jsonString = JSON.stringify(backup, null, 2);
      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);

      const fileName = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;

      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      const totalRecords =
        backup.users.length +
        backup.projects.length +
        backup.certificates.length +
        backup.blogPosts.length +
        backup.blogComments.length +
        backup.contactMessages.length +
        backup.profileSettings.length +
        backup.skills.length;

      toast.success(`Backup downloaded: ${fileName} (${totalRecords} records)`);
    },
    onError: (err: any) => toast.error(`Backup failed: ${err.message}`),
  });

  // Project form state
  const [projectId, setProjectId] = useState<number | undefined>();
  const [projectTitle, setProjectTitle] = useState("");
  const [projectSlug, setProjectSlug] = useState("");
  const [projectSummary, setProjectSummary] = useState("");
  const [projectCategory, setProjectCategory] = useState<"DevOps" | "IoT" | "Full Stack">("DevOps");
  const [projectImageUrl, setProjectImageUrl] = useState("");
  const [projectTech, setProjectTech] = useState("");
  const [projectProblem, setProjectProblem] = useState("");
  const [projectArch, setProjectArch] = useState("");
  const [projectImpact, setProjectImpact] = useState("");

  const resetProjectForm = () => {
    setProjectId(undefined);
    setProjectTitle("");
    setProjectSlug("");
    setProjectSummary("");
    setProjectCategory("DevOps");
    setProjectImageUrl("");
    setProjectTech("");
    setProjectProblem("");
    setProjectArch("");
    setProjectImpact("");
  };

  const upsertProject = trpc.portfolio.upsertProject.useMutation({
    onSuccess: () => {
      toast.success("Project saved successfully");
      refetchProjects();
      resetProjectForm();
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
  });

  const deleteProject = trpc.portfolio.deleteProject.useMutation({
    onSuccess: () => {
      toast.success("Project deleted");
      refetchProjects();
    },
  });

  // Certificate form state
  const [certId, setCertId] = useState<number | undefined>();
  const [certTitle, setCertTitle] = useState("");
  const [certIssuer, setCertIssuer] = useState("");
  const [certIssueDate, setCertIssueDate] = useState("");
  const [certExpiryDate, setCertExpiryDate] = useState("");
  const [certCredentialId, setCertCredentialId] = useState("");
  const [certVerificationUrl, setCertVerificationUrl] = useState("");
  const [certBadgeUrl, setCertBadgeUrl] = useState("");
  const [certCategory, setCertCategory] = useState<"DevOps" | "IoT" | "Full Stack" | "General">("DevOps");

  const resetCertForm = () => {
    setCertId(undefined);
    setCertTitle("");
    setCertIssuer("");
    setCertIssueDate("");
    setCertExpiryDate("");
    setCertCredentialId("");
    setCertVerificationUrl("");
    setCertBadgeUrl("");
    setCertCategory("DevOps");
  };

  const upsertCertificate = trpc.portfolio.upsertCertificate.useMutation({
    onSuccess: () => {
      toast.success("Certificate saved successfully");
      refetchCertificates();
      resetCertForm();
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
  });

  const deleteCertificate = trpc.portfolio.deleteCertificate.useMutation({
    onSuccess: () => {
      toast.success("Certificate deleted");
      refetchCertificates();
    },
  });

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

  // Skills form state
  const [skillId, setSkillId] = useState<number | undefined>();
  const [skillName, setSkillName] = useState("");
  const [skillLevel, setSkillLevel] = useState("Expert");
  const [skillDescription, setSkillDescription] = useState("");
  const [skillCategory, setSkillCategory] = useState<"DevOps" | "IoT" | "Full Stack">("DevOps");

  const resetSkillForm = () => {
    setSkillId(undefined);
    setSkillName("");
    setSkillLevel("Expert");
    setSkillDescription("");
    setSkillCategory("DevOps");
  };

  const upsertSkill = trpc.portfolio.upsertSkill.useMutation({
    onSuccess: () => {
      toast.success("Skill saved successfully");
      refetchSkills();
      resetSkillForm();
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
  });

  const deleteSkill = trpc.portfolio.deleteSkill.useMutation({
    onSuccess: () => {
      toast.success("Skill deleted");
      refetchSkills();
    },
  });

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center font-mono text-sm text-muted-foreground">Verifying access...</div>;
  }

  if (!isAuthenticated || user?.role !== 'admin') {
    return null;
  }

  return (
    <div className="admin-panel min-h-screen overflow-x-hidden bg-background text-foreground">
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      <aside className={`admin-sidebar fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r border-border/80 bg-card transition-transform duration-200 lg:w-72 ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"} ${sidebarCollapsed ? "lg:-translate-x-full" : "lg:translate-x-0"}`}>
        <div className={`flex h-16 shrink-0 items-center border-b border-border/70 px-4 ${sidebarCollapsed ? "lg:justify-center lg:px-2" : "justify-between"}`}>
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400">
              <Shield className="h-5 w-5" />
            </div>
            <div className={sidebarCollapsed ? "lg:hidden" : ""}>
              <p className="whitespace-nowrap text-base font-semibold tracking-wide">PORTFOLIO</p>
              <p className="whitespace-nowrap text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">Admin dashboard</p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 lg:hidden"
            aria-label="Close navigation"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5" aria-label="Admin sections">
          {navigationItems.map(item => {
            const Icon = item.icon;
            const isActive = activeSection === item.value;
            return (
              <Button
                key={item.value}
                type="button"
                variant="ghost"
                title={sidebarCollapsed ? item.label : undefined}
                aria-current={isActive ? "page" : undefined}
                onClick={() => {
                  setActiveSection(item.value);
                  setMobileMenuOpen(false);
                }}
                className={`h-10 w-full justify-start gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${sidebarCollapsed ? "lg:justify-center lg:px-0" : ""} ${isActive ? "bg-sky-500/10 text-sky-400 hover:bg-sky-500/15 hover:text-sky-300" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className={sidebarCollapsed ? "lg:hidden" : ""}>{item.label}</span>
                {item.value === "messages" && messages.length > 0 && (
                  <span className={`ml-auto rounded-full bg-secondary px-2 py-0.5 text-[10px] tabular-nums text-secondary-foreground ${sidebarCollapsed ? "lg:hidden" : ""}`}>
                    {messages.length}
                  </span>
                )}
              </Button>
            );
          })}
        </nav>

        <div className="border-t border-border/70 p-3">
          <Button type="button" variant="ghost" asChild className={`w-full justify-start gap-3 text-muted-foreground ${sidebarCollapsed ? "lg:justify-center lg:px-0" : ""}`}>
            <Link href="/">
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className={sidebarCollapsed ? "lg:hidden" : ""}>Back to portfolio</span>
            </Link>
          </Button>
          <div className={`mt-3 flex items-center gap-3 rounded-lg bg-background/70 p-2 ${sidebarCollapsed ? "lg:justify-center lg:bg-transparent lg:p-0" : ""}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-semibold">
              {(profile as any)?.avatarUrl ? (
                <img src={(profile as any).avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                (profileName || user?.name || "O").charAt(0).toUpperCase()
              )}
            </div>
            <div className={`min-w-0 ${sidebarCollapsed ? "lg:hidden" : ""}`}>
              <p className="truncate text-xs font-medium">{profileName || user?.name || "Portfolio owner"}</p>
              <p className="truncate text-[11px] text-muted-foreground">Administrator</p>
            </div>
          </div>
        </div>
      </aside>

      <div className={`min-h-screen transition-[padding] duration-200 ${sidebarCollapsed ? "lg:pl-0" : "lg:pl-72"}`}>
        <header className={`admin-topbar fixed inset-x-0 top-0 z-30 border-b border-border/80 bg-background/95 shadow-sm backdrop-blur-xl transition-[left] duration-200 ${sidebarCollapsed ? "lg:left-0" : "lg:left-72"}`}>
          <div className="flex min-h-[76px] flex-wrap items-center gap-3 px-4 py-3 md:gap-4 md:px-7">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-12 w-12 shrink-0 rounded-xl border-border bg-card text-foreground shadow-sm transition-colors hover:border-sky-500/50 hover:bg-sky-500/10 focus-visible:ring-2 focus-visible:ring-sky-500/50"
              aria-label="Toggle navigation menu"
              aria-expanded={window.matchMedia("(min-width: 1024px)").matches ? !sidebarCollapsed : mobileMenuOpen}
              title="Toggle navigation menu"
              onClick={() => {
                if (window.matchMedia("(min-width: 1024px)").matches) {
                  setSidebarCollapsed(value => !value);
                } else {
                  setMobileMenuOpen(value => !value);
                }
              }}
            >
              {window.matchMedia("(min-width: 1024px)").matches
                ? sidebarCollapsed
                  ? <Menu className="h-6 w-6" />
                  : <PanelLeftClose className="h-6 w-6" />
                : mobileMenuOpen
                  ? <X className="h-6 w-6" />
                  : <Menu className="h-6 w-6" />}
            </Button>
            <div className="min-w-0 flex-1 pl-1">
              <p className="truncate text-sm font-semibold tracking-tight text-foreground">Admin panel</p>
              <p className="hidden text-xs text-muted-foreground sm:block">Manage your portfolio content</p>
            </div>
            <div className="relative order-last w-full pb-1 sm:order-none sm:w-56 sm:pb-0 lg:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="Search content..."
                aria-label="Search portfolio content"
                className="h-12 rounded-xl border-border bg-card pl-11 pr-4 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-sky-500/60 focus-visible:ring-2 focus-visible:ring-sky-500/20"
              />
              {searchTerm && (
                <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl">
                  {searchMatches.length ? searchMatches.map(match => (
                    <button
                      key={match.id}
                      type="button"
                      className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                      onClick={() => {
                        setActiveSection(match.section);
                        setSearchQuery("");
                      }}
                    >
                      <span className="min-w-0 truncate text-sm">{match.label}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{match.detail}</span>
                    </button>
                  )) : (
                    <p className="px-3 py-3 text-sm text-muted-foreground">No matching sections or content.</p>
                  )}
                </div>
              )}
            </div>
            <div className="hidden h-11 items-center gap-2 rounded-xl border border-emerald-600/20 bg-emerald-500/10 px-3.5 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300 sm:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              <span className="text-xs font-semibold">Owner mode</span>
            </div>
            <span
              role="img"
              aria-label="Notifications"
              title="Notifications"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground shadow-sm"
            >
              <Bell className="h-6 w-6" />
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => toggleTheme?.()}
              className="h-12 w-12 shrink-0 rounded-xl border-border bg-card text-foreground shadow-sm transition-colors hover:border-amber-500/40 hover:bg-amber-500/10 focus-visible:ring-2 focus-visible:ring-amber-500/40"
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <Sun className="h-6 w-6 text-amber-400" /> : <Moon className="h-6 w-6 text-slate-700 dark:text-slate-200" />}
            </Button>
            <div className="hidden h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-background bg-secondary text-sm font-semibold text-secondary-foreground shadow-sm ring-1 ring-border sm:flex">
              {(profile as any)?.avatarUrl ? (
                <img src={(profile as any).avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                (profileName || user?.name || "O").charAt(0).toUpperCase()
              )}
            </div>
          </div>
        </header>

        <main
          className={`mx-auto w-full px-4 pb-6 pt-36 text-lg md:px-7 md:pb-8 md:pt-28 [&_input]:text-lg [&_label]:text-base [&_select]:text-lg [&_td]:text-base [&_textarea]:text-lg [&_th]:text-base ${activeSection === "audit" || activeSection === "overview" ? "max-w-none" : "max-w-[1600px]"}`}
          onClick={() => {
            if (mobileMenuOpen) setMobileMenuOpen(false);
            if (activeSection === "audit" || !window.matchMedia("(min-width: 1024px)").matches) return;
            setSidebarCollapsed(true);
          }}
        >
          {activeSection !== "overview" && (
            <div className="mb-6">
              <h1 className="text-2xl font-semibold tracking-tight">{activeSectionLabel}</h1>
              <p className="mt-1 text-sm text-muted-foreground">Manage and update your portfolio {activeSection === "database" ? "data" : activeSection}.</p>
            </div>
          )}
          <Tabs value={activeSection} onValueChange={setActiveSection} className="w-full">
            <TabsContent value="overview" className="mt-0">
              <DashboardOverview
                projects={projects}
                blogPosts={blogPosts}
                certificates={certificates}
                messages={messages}
                skills={skills}
                onNavigate={setActiveSection}
              />
            </TabsContent>

          {/* --- SKILLS TAB --- */}
          <TabsContent value="skills" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-1 space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>{skillId ? "Edit Skill" : "Add New Skill"}</CardTitle>
                    <CardDescription>Add technical competencies to your Interactive Skill Matrix.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={(e) => {
                      e.preventDefault();
                      upsertSkill.mutate({
                        id: skillId,
                        name: skillName,
                        level: skillLevel,
                        description: skillDescription,
                        category: skillCategory as any,
                      });
                    }} className="space-y-4">
                      
                      <div className="space-y-2">
                        <Label>Skill Name</Label>
                        <Input value={skillName} onChange={e => setSkillName(e.target.value)} required placeholder="e.g. Kubernetes & EKS" />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Proficiency Level</Label>
                          <Input value={skillLevel} onChange={e => setSkillLevel(e.target.value)} required placeholder="e.g. Expert" />
                        </div>
                        <div className="space-y-2">
                          <Label>Category</Label>
                          <Select value={skillCategory} onValueChange={(val: any) => setSkillCategory(val)}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="DevOps">Cloud & DevOps</SelectItem>
                              <SelectItem value="IoT">IoT & Embedded</SelectItem>
                              <SelectItem value="Full Stack">Full Stack</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Short Description</Label>
                        <Textarea 
                          value={skillDescription} 
                          onChange={e => setSkillDescription(e.target.value)} 
                          required 
                          rows={2}
                          placeholder="e.g. Multi-cluster service mesh, custom controllers..."
                        />
                      </div>

                      <div className="flex gap-3 pt-4">
                        <Button type="submit" disabled={upsertSkill.isPending} className="flex-1">
                          {skillId ? "Update Skill" : "Create Skill"}
                        </Button>
                        {skillId && (
                          <Button type="button" variant="outline" onClick={resetSkillForm}>Cancel</Button>
                        )}
                      </div>
                    </form>
                  </CardContent>
                </Card>
              </div>

              <div className="lg:col-span-2 space-y-4">
                <h3 className="font-serif font-bold text-xl mb-4">Existing Skills</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {skills.map((s: any) => (
                    <div key={s.id} className="p-4 rounded-xl border border-border bg-card flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-mono px-2 py-1 bg-secondary rounded-full">{s.category}</span>
                          <span className="text-xs font-mono text-muted-foreground">{s.level}</span>
                        </div>
                        <h4 className="font-bold">{s.name}</h4>
                        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{s.description}</p>
                      </div>
                      <div className="flex gap-2 mt-4 pt-4 border-t border-border">
                        <Button variant="outline" size="sm" className="flex-1 text-xs h-8" onClick={() => {
                          setSkillId(s.id);
                          setSkillName(s.name);
                          setSkillLevel(s.level);
                          setSkillDescription(s.description);
                          setSkillCategory(s.category as any);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}>Edit</Button>
                        <Button variant="destructive" size="sm" className="h-8" onClick={() => {
                          if (confirm("Delete this skill?")) deleteSkill.mutate({ id: s.id });
                        }}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {skills.length === 0 && (
                    <div className="col-span-full py-12 text-center text-muted-foreground border border-dashed border-border rounded-xl">
                      No skills found. Add your first skill using the form.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </TabsContent>

          {/* --- PROFILE & THEME SETTINGS TAB --- */}
          <TabsContent value="profile" className="space-y-6">
            <Card className="max-w-3xl mx-auto">
              <CardHeader>
                <CardTitle>Personal Details, Social Links & Homepage Theme Style</CardTitle>
                <CardDescription>
                  Configure your professional profile, avatar image, social links, and select the default homepage theme style (DevOps Terminal, IoT Telemetry Dashboard, or Full Stack Architecture).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => {
                  e.preventDefault();
                  updateProfile.mutate({
                    name: profileName,
                    title: profileTitle,
                    bio: profileBio,
                    avatarUrl: profileAvatarUrl,
                    cvUrl: profileCvUrl,
                    githubUrl: profileGithubUrl,
                    linkedinUrl: profileLinkedinUrl,
                    twitterUrl: profileTwitterUrl,
                    email: profileEmail,
                    activeTheme,
                  });
                }} className="space-y-6">
                  
                  <div className="space-y-2">
                    <Label className="text-base font-bold">Default Homepage Theme Style</Label>
                    <Select value={activeTheme} onValueChange={(val: any) => setActiveTheme(val)}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select active theme style" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="devops">DevOps Terminal Style ($ whoami, kubectl, zsh)</SelectItem>
                        <SelectItem value="iot">IoT Telemetry Dashboard Style (MQTT stream, edge nodes)</SelectItem>
                        <SelectItem value="fullstack">Full Stack Architecture Style (Client, Server, DB stack)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Full Name</Label>
                      <Input value={profileName} onChange={e => setProfileName(e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>Professional Title</Label>
                      <Input value={profileTitle} onChange={e => setProfileTitle(e.target.value)} required />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Profile Picture URL (Top-Left Avatar)</Label>
                    <MediaUploadInput value={profileAvatarUrl} onChange={setProfileAvatarUrl} folder="profile" accept="image/*" placeholder="https://images.unsplash.com/..." />
                    <p className="text-xs text-muted-foreground">Provide an image URL for your profile picture. It will be displayed in the navbar and hero section.</p>
                  </div>
                  <div className="space-y-2">
                    <Label>Professional CV (PDF)</Label>
                    <MediaUploadInput value={profileCvUrl} onChange={setProfileCvUrl} folder="cv" accept=".pdf,application/pdf" buttonLabel="Upload CV" requirePdf placeholder="https://..." />
                    <p className="text-xs text-muted-foreground">Upload your professional CV in PDF format. It will be available for download on the homepage.</p>
                  </div>

                  <div className="space-y-2">
                    <Label>Professional Bio / Summary</Label>
                    <Textarea className="min-h-[100px]" value={profileBio} onChange={e => setProfileBio(e.target.value)} required />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>GitHub URL</Label>
                      <Input value={profileGithubUrl} onChange={e => setProfileGithubUrl(e.target.value)} placeholder="https://github.com/username" />
                    </div>
                    <div className="space-y-2">
                      <Label>LinkedIn URL</Label>
                      <Input value={profileLinkedinUrl} onChange={e => setProfileLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/username" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>YouTube URL</Label>
                      <Input value={profileTwitterUrl} onChange={e => setProfileTwitterUrl(e.target.value)} placeholder="https://youtube.com/..." />
                    </div>
                    <div className="space-y-2">
                      <Label>Contact Email</Label>
                      <Input type="email" value={profileEmail} onChange={e => setProfileEmail(e.target.value)} placeholder="name@domain.com" />
                    </div>
                  </div>

                  <Button type="submit" size="lg" className="w-full font-medium" disabled={updateProfile.isPending}>
                    {updateProfile.isPending ? "Saving Profile..." : "Save Profile & Apply Theme"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          {/* --- PROJECTS TAB --- */}
          <TabsContent value="projects" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>{projectId ? "Edit Project" : "Add New Project"}</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => {
                    e.preventDefault();
                    upsertProject.mutate({
                      id: projectId,
                      title: projectTitle,
                      slug: projectSlug || projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                      summary: projectSummary,
                      category: projectCategory,
                      imageUrl: projectImageUrl,
                      technologies: projectTech,
                      problem: projectProblem,
                      architecture: projectArch,
                      impact: projectImpact,
                    });
                  }} className="space-y-4">
                    <div className="space-y-2">
                      <Label>Title</Label>
                      <Input value={projectTitle} onChange={e => setProjectTitle(e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>Slug</Label>
                      <Input value={projectSlug} onChange={e => setProjectSlug(e.target.value)} placeholder="auto-generated-slug" />
                    </div>
                    <div className="space-y-2">
                      <Label>Category</Label>
                      <Select value={projectCategory} onValueChange={(val: any) => setProjectCategory(val)}>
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
                      <MediaUploadInput value={projectImageUrl} onChange={setProjectImageUrl} folder="projects" accept="image/*" />
                    </div>
                    <div className="space-y-2">
                      <Label>Technologies (Comma separated)</Label>
                      <Input value={projectTech} onChange={e => setProjectTech(e.target.value)} placeholder="Kubernetes, Terraform, AWS" />
                    </div>
                    <div className="space-y-2">
                      <Label>Summary</Label>
                      <Textarea value={projectSummary} onChange={e => setProjectSummary(e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>Problem (Case Study)</Label>
                      <Textarea value={projectProblem} onChange={e => setProjectProblem(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Architecture (Case Study)</Label>
                      <Textarea value={projectArch} onChange={e => setProjectArch(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Impact (Case Study)</Label>
                      <Textarea value={projectImpact} onChange={e => setProjectImpact(e.target.value)} />
                    </div>

                    <div className="flex gap-2 pt-2">
                      <Button type="submit" className="flex-1">{projectId ? "Update Project" : "Create Project"}</Button>
                      {projectId && <Button type="button" variant="outline" onClick={resetProjectForm}>Cancel</Button>}
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle>Existing Projects</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {projects.map((p: any) => (
                      <div key={p.id} className="flex items-center justify-between p-4 border border-border rounded-lg bg-card">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold">{p.title}</span>
                            <span className="text-xs px-2 py-0.5 rounded bg-secondary font-mono">{p.category}</span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{p.summary}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button size="sm" variant="outline" onClick={() => {
                            setProjectId(p.id);
                            setProjectTitle(p.title);
                            setProjectSlug(p.slug);
                            setProjectSummary(p.summary);
                            setProjectCategory(p.category);
                            setProjectImageUrl(p.imageUrl);
                            setProjectTech(p.technologies);
                            setProjectProblem(p.problem);
                            setProjectArch(p.architecture);
                            setProjectImpact(p.impact);
                          }}>Edit</Button>
                          <Button size="sm" variant="destructive" onClick={() => deleteProject.mutate({ id: p.id })}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* --- CERTIFICATES TAB --- */}
          <TabsContent value="certificates" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>{certId ? "Edit Certificate" : "Add Certificate"}</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => {
                    e.preventDefault();
                    upsertCertificate.mutate({
                      id: certId,
                      title: certTitle,
                      issuer: certIssuer,
                      issueDate: certIssueDate,
                      expiryDate: certExpiryDate || undefined,
                      credentialId: certCredentialId || undefined,
                      verificationUrl: certVerificationUrl || undefined,
                      badgeUrl: certBadgeUrl || undefined,
                      category: certCategory,
                    });
                  }} className="space-y-4">
                    <div className="space-y-2">
                      <Label>Certificate Title</Label>
                      <Input value={certTitle} onChange={e => setCertTitle(e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>Issuer</Label>
                      <Input value={certIssuer} onChange={e => setCertIssuer(e.target.value)} placeholder="AWS, Linux Foundation, etc." required />
                    </div>
                    <div className="space-y-2">
                      <Label>Category</Label>
                      <Select value={certCategory} onValueChange={(val: any) => setCertCategory(val)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="DevOps">DevOps</SelectItem>
                          <SelectItem value="IoT">IoT</SelectItem>
                          <SelectItem value="Full Stack">Full Stack</SelectItem>
                          <SelectItem value="General">General</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-2">
                        <Label>Issue Date</Label>
                        <Input value={certIssueDate} onChange={e => setCertIssueDate(e.target.value)} placeholder="Jan 2025" required />
                      </div>
                      <div className="space-y-2">
                        <Label>Expiry Date (Opt)</Label>
                        <Input value={certExpiryDate} onChange={e => setCertExpiryDate(e.target.value)} placeholder="No Expiry" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Credential ID</Label>
                      <Input value={certCredentialId} onChange={e => setCertCredentialId(e.target.value)} placeholder="AWS-123456" />
                    </div>
                    <div className="space-y-2">
                      <Label>Verification URL</Label>
                      <Input value={certVerificationUrl} onChange={e => setCertVerificationUrl(e.target.value)} placeholder="https://aws.amazon.com/verify..." />
                    </div>
                    <div className="space-y-2">
                      <Label>Certificate Image or PDF (Optional)</Label>
                      <MediaUploadInput value={certBadgeUrl} onChange={setCertBadgeUrl} folder="certificates" accept="image/*,application/pdf" placeholder="https://..." />
                    </div>

                    <div className="flex gap-2 pt-2">
                      <Button type="submit" className="flex-1">{certId ? "Update" : "Add"}</Button>
                      {certId && <Button type="button" variant="outline" onClick={resetCertForm}>Cancel</Button>}
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle>Existing Certificates</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {certificates.map((c: any) => (
                      <div key={c.id} className="flex items-center justify-between p-4 border border-border rounded-lg bg-card">
                        <div>
                          <span className="font-bold">{c.title}</span>
                          <p className="text-xs text-muted-foreground mt-0.5">{c.issuer} · Issued: {c.issueDate}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button size="sm" variant="outline" onClick={() => {
                            setCertId(c.id);
                            setCertTitle(c.title);
                            setCertIssuer(c.issuer);
                            setCertIssueDate(c.issueDate);
                            setCertExpiryDate(c.expiryDate || "");
                            setCertCredentialId(c.credentialId || "");
                            setCertVerificationUrl(c.verificationUrl || "");
                            setCertBadgeUrl(c.badgeUrl || "");
                            setCertCategory((c.category === "Cloud" ? "DevOps" : c.category) as any);
                          }}>Edit</Button>
                          <Button size="sm" variant="destructive" onClick={() => deleteCertificate.mutate({ id: c.id })}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* --- BLOG POSTS TAB --- */}
          <TabsContent value="blog" className="space-y-6">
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
          </TabsContent>

          {/* --- MESSAGES TAB --- */}
          <TabsContent value="messages" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Contact Form Messages</CardTitle>
                <CardDescription>Messages submitted by visitors through your contact form.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {messages.length === 0 ? (
                    <p className="text-muted-foreground text-sm">No messages received yet.</p>
                  ) : (
                    messages.map((m: any) => (
                      <div key={m.id} className="p-4 border border-border rounded-lg bg-card space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-base">{m.subject}</span>
                          <span className="text-xs font-mono text-muted-foreground">{new Date(m.createdAt).toLocaleString()}</span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          From: <strong className="text-foreground">{m.name}</strong> (&lt;{m.email}&gt;)
                        </div>
                        <p className="text-sm mt-2 pt-2 border-t border-border/50 whitespace-pre-wrap">{m.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="audit" className="space-y-6">
            <AuditLogPanel />
          </TabsContent>

          {/* --- DATABASE BACKUP TAB --- */}
          <TabsContent value="database" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Database Backup & Restore</CardTitle>
                <CardDescription>
                  Download a complete JSON backup of all portfolio data before migrating databases.
                  Includes users, projects, certificates, blog posts, comments, contact messages,
                  profile settings, and skills.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <Button
                      onClick={() => downloadBackup.mutate()}
                      disabled={downloadBackup.isPending}
                      className="w-full flex items-center justify-center gap-2"
                      variant="default"
                    >
                      <Download className="w-4 h-4" />
                      {downloadBackup.isPending ? "Preparing Backup..." : "Download Full Backup (JSON)"}
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      Exports all database tables to a single .json file. Use this before migrating
                      to Supabase or any other database provider.
                    </p>
                    <div className="mt-4 p-3 rounded bg-muted border border-border/50">
                      <div className="text-xs font-mono text-muted-foreground mb-1">Backup contents:</div>
                      <div className="text-xs text-muted-foreground space-y-1">
                        <div>• Users</div>
                        <div>• Projects</div>
                        <div>• Certificates</div>
                        <div>• Blog Posts</div>
                        <div>• Blog Comments</div>
                        <div>• Contact Messages</div>
                        <div>• Profile Settings</div>
                        <div>• Skills</div>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Restore from Backup File</Label>
                      <p className="text-xs text-muted-foreground">
                        Upload a previously exported backup JSON file to restore data. Useful when
                        restoring Supabase PostgreSQL data.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 p-3 rounded-lg border-2 border-dashed border-border rounded-xl">
                      <Upload className="w-5 h-5 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">No file selected</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Restore will overwrite existing data. Only use with backups created from this
                      admin panel.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          </Tabs>
        </main>
      </div>
    </div>
  );
}
