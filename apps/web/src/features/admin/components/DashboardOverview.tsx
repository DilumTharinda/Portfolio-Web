import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTheme } from "@/contexts/ThemeContext";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Activity,
  ArrowUpRight,
  Award,
  Clock3,
  FileText,
  FolderGit2,
  Home as HomeIcon,
  Layers,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Milestone,
  UserRound,
} from "lucide-react";
import { AdminLoadingState } from "./AdminLoadingState";
import { formatRelativeTime } from "../utils/formatters";
export { adminNavigationItems as navigationItems } from "../layout/adminRoutes";

type StatCardProps = {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  section: string;
  onClick: () => void;
};

function StatCard({ label, value, icon: Icon, section, onClick }: StatCardProps) {
  return (
    <Card className="dashboard-stat-card" data-section={section}>
      <CardContent className="flex min-w-0 items-center gap-3 p-3">
        <span className="dashboard-stat-icon">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="dashboard-stat-label">{label}</p>
          <p className="dashboard-stat-value">{value.toLocaleString()}</p>
          <p className="dashboard-stat-caption">Current portfolio total</p>
        </div>
        <button type="button" className="dashboard-stat-link ml-auto shrink-0" aria-label={`Manage ${label}`} onClick={onClick}>
          <ArrowUpRight />
        </button>
      </CardContent>
    </Card>
  );
}

type ActivityType =
  | "Project"
  | "Blog post"
  | "Blog comment"
  | "Certificate"
  | "Milestone"
  | "Message"
  | "Profile";

type ActivityRecord = {
  id: string;
  type: ActivityType;
  item: string;
  section: string;
  resourceId?: string | null;
  timestamp?: number;
};

function parseTimestamp(value: unknown): number | undefined {
  if (!value) return undefined;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? undefined : ms;
  }
  const raw = String(value).trim();
  if (!raw) return undefined;
  // Normalize PostgreSQL `timestamp without time zone` strings ("YYYY-MM-DD HH:mm:ss...") to UTC ISO
  const normalized =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)
      ? `${raw.replace(" ", "T")}Z`
      : raw;
  const ms = new Date(normalized).getTime();
  return Number.isNaN(ms) ? undefined : ms;
}

function getRecordTimestamp(record: Record<string, any>) {
  return parseTimestamp(record.updatedAt ?? record.createdAt ?? record.issueDate);
}

function getMessageLatestTimestamp(message: Record<string, any>): number | undefined {
  let latest = parseTimestamp(message.createdAt);
  const replies = Array.isArray(message.replies) ? message.replies : [];
  for (const reply of replies) {
    const sentMs = parseTimestamp(reply?.sentAt);
    if (sentMs !== undefined && (latest === undefined || sentMs > latest)) {
      latest = sentMs;
    }
  }
  return latest;
}

function getActivityIcon(type: ActivityType) {
  switch (type) {
    case "Certificate":
      return <Award />;
    case "Message":
      return <Mail />;
    case "Blog post":
      return <FileText />;
    case "Blog comment":
      return <MessageSquare />;
    case "Milestone":
      return <Milestone />;
    case "Profile":
      return <UserRound />;
    default:
      return <FolderGit2 />;
  }
}

export function DashboardOverview({
  profile,
  projects,
  blogPosts,
  blogComments = [],
  certificates,
  messages,
  experiences = [],
  onNavigate,
}: {
  profile?: Record<string, any> | null;
  projects: any[];
  blogPosts: any[];
  blogComments?: any[];
  certificates: any[];
  messages: any[];
  experiences?: any[];
  onNavigate: (section: string, resourceId?: string | null) => void;
}) {
  const [trafficDays, setTrafficDays] = useState<7 | 30 | 90>(7);
  const trafficSources = trpc.portfolio.getTrafficSources.useQuery(
    { days: trafficDays },
    { staleTime: 15_000, refetchInterval: 30_000 },
  );
  const { theme } = useTheme();

  const publishedBlogsCount = blogPosts.filter(
    post => String(post.status ?? "").toLowerCase() === "published" || (!post.status && post.published),
  ).length;

  const stats = [
    { label: "Total Projects", value: projects.length, icon: FolderGit2, section: "projects" },
    { label: "Published Blogs", value: publishedBlogsCount, icon: FileText, section: "blog" },
    { label: "Certificates", value: certificates.length, icon: Award, section: "certificates" },
    { label: "Inbox Messages", value: messages.length, icon: Mail, section: "messages" },
  ];

  const blogTitleById = new Map<number, string>(
    blogPosts.map(post => [Number(post.id), String(post.title ?? "Blog post")]),
  );

  const records: ActivityRecord[] = [
    ...projects.map((record: any) => ({
      id: `project-${record.id}`,
      type: "Project" as const,
      item: record.title,
      section: "projects",
      timestamp: getRecordTimestamp(record),
    })),
    ...blogPosts.map((record: any) => ({
      id: `blog-${record.id}`,
      type: "Blog post" as const,
      item: record.title,
      section: "blog",
      timestamp: getRecordTimestamp(record),
    })),
    ...blogComments.map((comment: any) => {
      const postTitle = blogTitleById.get(Number(comment.blogId));
      return {
        id: `comment-${comment.id}`,
        type: "Blog comment" as const,
        item: postTitle ? `${comment.name} on ${postTitle}` : `Comment by ${comment.name}`,
        section: "blog",
        resourceId: comment.blogId ? String(comment.blogId) : null,
        timestamp: parseTimestamp(comment.createdAt),
      };
    }),
    ...certificates.map((record: any) => ({
      id: `certificate-${record.id}`,
      type: "Certificate" as const,
      item: record.title,
      section: "certificates",
      timestamp: getRecordTimestamp(record),
    })),
    ...experiences.map((record: any) => ({
      id: `milestone-${record.id}`,
      type: "Milestone" as const,
      item: record.organization ? `${record.role} · ${record.organization}` : record.role,
      section: "skills",
      timestamp: getRecordTimestamp(record),
    })),
    ...messages.map((record: any) => ({
      id: `message-${record.id}`,
      type: "Message" as const,
      item: record.subject || `Message from ${record.name}`,
      section: "messages",
      resourceId: record.id ? String(record.id) : null,
      timestamp: getMessageLatestTimestamp(record),
    })),
    ...(profile?.updatedAt
      ? [
          {
            id: "profile-settings",
            type: "Profile" as const,
            item: "Portfolio profile & theme settings",
            section: "profile",
            timestamp: parseTimestamp(profile.updatedAt),
          },
        ]
      : []),
  ];

  // Collect all event timestamps (including individual email replies) for the 7-day activity chart
  const activityEventTimestamps: number[] = [];
  for (const record of records) {
    if (record.timestamp !== undefined) {
      activityEventTimestamps.push(record.timestamp);
    }
  }
  for (const msg of messages) {
    const replies = Array.isArray(msg.replies) ? msg.replies : [];
    // Message's latest reply is already included via getMessageLatestTimestamp; include earlier replies too
    for (let i = 0; i < replies.length - 1; i++) {
      const sentMs = parseTimestamp(replies[i]?.sentAt);
      if (sentMs !== undefined) activityEventTimestamps.push(sentMs);
    }
  }

  const datedRecords = records.filter(record => record.timestamp !== undefined);
  const chartData = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const start = date.getTime();
    const end = start + 24 * 60 * 60 * 1000;
    return {
      day: date.toLocaleDateString(undefined, { weekday: "short" }),
      updates: activityEventTimestamps.filter(ts => ts >= start && ts < end).length,
    };
  });

  const latestActivity = [...datedRecords]
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
    .slice(0, 7);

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
  const topTrafficSources = trafficSources.data?.sources ?? [];

  return (
    <div className={`admin-dashboard ${theme === "dark" ? "is-dark" : "is-light"}`}>
      <div className="dashboard-page-heading">
        <div className="dashboard-breadcrumb"><HomeIcon /><span>/</span><span>Dashboard</span></div>
        <div className="dashboard-heading-content">
          <span className="dashboard-heading-icon"><LayoutDashboard /></span>
          <div>
            <h1>Dashboard Overview</h1>
            <p>Manage your portfolio content and track your overall activity.</p>
          </div>
        </div>
      </div>

      <div className="dashboard-stats-grid">
        {stats.map(stat => (
          <StatCard
            key={stat.label}
            {...stat}
            onClick={() => onNavigate(stat.section)}
          />
        ))}
      </div>

      <div className="dashboard-analytics-grid">
        <Card className="dashboard-panel dashboard-activity-panel">
          <CardHeader className="dashboard-panel-header">
            <span className="dashboard-panel-icon"><Activity /></span>
            <div>
              <CardTitle>Portfolio Activity</CardTitle>
              <CardDescription>Content, comments, milestones, and message updates over the last seven days</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="dashboard-activity-content">
            <div className="dashboard-activity-chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="activityFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--dashboard-chart)" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="var(--dashboard-chart)" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)" }}
                    labelStyle={{ color: "var(--muted-foreground)" }}
                  />
                  <Area type="monotone" dataKey="updates" name="Activity updates" stroke="var(--dashboard-chart)" strokeWidth={2} fill="url(#activityFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {datedRecords.length === 0 && (
              <p className="mt-2 text-center text-xs text-muted-foreground">Activity appears here when your content includes a recorded date.</p>
            )}
          </CardContent>
        </Card>

        <Card className="dashboard-panel dashboard-traffic-panel">
          <CardHeader className="dashboard-panel-header dashboard-traffic-header">
            <span className="dashboard-panel-icon"><Layers /></span>
            <div className="min-w-0">
              <CardTitle>Traffic Sources</CardTitle>
              <CardDescription>Visit and source totals only. Data is retained for 90 days.</CardDescription>
            </div>
            <select
              aria-label="Traffic sources date range"
              value={trafficDays}
              onChange={event => {
                const nextDays = Number(event.target.value);
                if (nextDays === 7 || nextDays === 30 || nextDays === 90) setTrafficDays(nextDays);
              }}
              className="dashboard-range-select"
            >
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
            </select>
          </CardHeader>
          <CardContent className="dashboard-traffic-content">
            {trafficSources.isError ? (
              <div className="dashboard-traffic-placeholder flex flex-col items-center justify-center gap-3 text-center">
                <p className="text-sm text-destructive">Could not load traffic analytics.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => void trafficSources.refetch()}>
                  Try again
                </Button>
              </div>
            ) : !trafficSources.data ? (
              <div className="dashboard-traffic-placeholder">
                <AdminLoadingState variant="chart" label="Loading traffic analytics" />
              </div>
            ) : (
              <div className="dashboard-traffic-data">
                {trafficSources.data.total === 0 ? (
                  <div className="dashboard-traffic-empty">
                    <Activity className="h-8 w-8 text-muted-foreground/60" />
                    <p className="mt-2 text-sm font-medium">No visits recorded yet</p>
                    <p className="mt-1 text-xs text-muted-foreground">Traffic sources will appear here as visitors browse the portfolio.</p>
                  </div>
                ) : (
                  <>
                    <div className="dashboard-traffic-summary">
                      <span>Visits in the last {trafficDays} days</span>
                      <strong>{trafficSources.data.total.toLocaleString()}</strong>
                    </div>
                    <div className="dashboard-traffic-chart">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={trafficChartData} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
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
                          <Bar dataKey="visits" name="Visits" fill="var(--dashboard-chart)" maxBarSize={44} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="dashboard-top-sources dashboard-top-sources-list">
                      <p>Top Sources ({topTrafficSources.length})</p>
                      {topTrafficSources.length ? (
                        <div className="dashboard-sources-scroll backup-scroll">
                          {topTrafficSources.map(source => (
                            <div key={`${source.category}-${source.source}`} className="dashboard-source-row">
                              <span>{source.source}</span>
                              <strong className="tabular-nums">{source.visits.toLocaleString()}</strong>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">No source attribution available yet.</span>
                      )}
                    </div>
                    {trafficSources.data.campaigns.length > 0 && (
                      <div className="dashboard-top-sources">
                        <p>Top campaigns</p>
                        <div className="dashboard-sources-scroll backup-scroll">
                          {trafficSources.data.campaigns.map((campaign, index) => (
                            <div key={`${campaign.campaign}-${campaign.source}-${index}`} className="dashboard-source-row">
                              <span className="min-w-0 truncate">{campaign.campaign}</span>
                              <span className="shrink-0 font-medium tabular-nums">{campaign.visits.toLocaleString()}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="dashboard-panel dashboard-latest-panel">
        <CardHeader className="dashboard-panel-header">
          <span className="dashboard-panel-icon"><Clock3 /></span>
          <div>
            <CardTitle>Latest Activity</CardTitle>
            <CardDescription>Recent items and conversations updated across your portfolio</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="dashboard-latest-content p-0">
          {latestActivity.length === 0 ? (
            <div className="px-6 pb-6 text-sm text-muted-foreground">No dated portfolio activity to show yet.</div>
          ) : (
            <>
              {/* Desktop / Tablet: aligned monochrome table */}
              <div className="backup-scroll hidden overflow-x-auto sm:block">
                <table className="dashboard-activity-table w-full">
                  <thead>
                    <tr>
                      <th className="w-[155px]">Type</th>
                      <th>Item</th>
                      <th className="w-[125px]">Updated</th>
                      <th className="w-[96px] text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {latestActivity.map(item => (
                      <tr key={item.id} className="border-b border-border/50 last:border-0">
                        <td className="dashboard-activity-type">
                          <div className="inline-flex items-center gap-2 [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground">
                            {getActivityIcon(item.type)}
                            <span>{item.type}</span>
                          </div>
                        </td>
                        <td className="max-w-[360px] truncate font-medium">{item.item}</td>
                        <td
                          className="whitespace-nowrap text-muted-foreground"
                          title={item.timestamp !== undefined ? new Date(item.timestamp).toLocaleString() : undefined}
                        >
                          {item.timestamp !== undefined ? formatRelativeTime(new Date(item.timestamp).toISOString()) : "Date unavailable"}
                        </td>
                        <td className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            className="dashboard-open-button"
                            onClick={() => onNavigate(item.section, item.resourceId)}
                          >
                            Open
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile: stacked monochrome activity cards (no horizontal cut-off) */}
              <div className="divide-y divide-border/60 sm:hidden">
                {latestActivity.map(item => (
                  <div key={item.id} className="flex flex-col gap-2 py-3 first:pt-2 last:pb-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-muted/50 px-2 py-0.5 text-[0.7rem] font-medium text-foreground [&>svg]:h-3.5 [&>svg]:w-3.5">
                        {getActivityIcon(item.type)}
                        <span>{item.type}</span>
                      </span>
                      <span className="shrink-0 text-[0.7rem] text-muted-foreground">
                        {item.timestamp !== undefined ? formatRelativeTime(new Date(item.timestamp).toISOString()) : "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <p className="min-w-0 flex-1 line-clamp-2 text-[0.78rem] font-medium leading-snug text-foreground">
                        {item.item}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="dashboard-open-button shrink-0"
                        onClick={() => onNavigate(item.section, item.resourceId)}
                      >
                        Open
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
