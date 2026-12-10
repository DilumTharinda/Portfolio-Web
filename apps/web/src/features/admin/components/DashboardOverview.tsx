import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTheme } from "@/contexts/ThemeContext";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, ArrowUpRight, Award, Bell, Clock3, Database, FileText, FolderGit2, History, Home as HomeIcon, LayoutDashboard, Layers, Mail, Milestone, UserRound } from "lucide-react";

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

export const navigationItems = [
  { value: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
  { value: "profile", label: "Profile & Theme", icon: UserRound },
  { value: "skills", label: "Milestones", icon: Milestone },
  { value: "projects", label: "Projects", icon: FolderGit2 },
  { value: "certificates", label: "Certificates", icon: Award },
  { value: "blog", label: "Blog Posts", icon: FileText },
  { value: "messages", label: "Messages", icon: Mail },
  { value: "audit", label: "Audit Log", icon: History },
  { value: "database", label: "Backup & Restore", icon: Database },
  { value: "notifications", label: "Notifications", icon: Bell },
];

export function DashboardOverview({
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
  const { theme } = useTheme();
  const stats = [
    { label: "Total Projects", value: projects.length, icon: FolderGit2, section: "projects" },
    { label: "Published Blogs", value: blogPosts.length, icon: FileText, section: "blog" },
    { label: "Certificates", value: certificates.length, icon: Award, section: "certificates" },
    { label: "Inbox Messages", value: messages.length, icon: Mail, section: "messages" },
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
  const topTrafficSources = trafficSources.data?.sources.slice(0, 3) ?? [];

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
              <CardDescription>Content updates recorded over the last seven days</CardDescription>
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
                  <Area type="monotone" dataKey="updates" name="Content updates" stroke="var(--dashboard-chart)" strokeWidth={2} fill="url(#activityFill)" />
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
              <div className="dashboard-traffic-placeholder flex items-center justify-center text-sm text-muted-foreground">
                Loading traffic analytics…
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
                      <p>Top Sources</p>
                      {topTrafficSources.length ? topTrafficSources.slice(0, 2).map(source => (
                        <div key={`${source.category}-${source.source}`} className="dashboard-source-row">
                          <span>{source.source}</span><strong>{source.visits.toLocaleString()}</strong>
                        </div>
                      )) : <span className="text-muted-foreground">No source attribution available yet.</span>}
                    </div>
                    {trafficSources.data.campaigns.length > 0 && (
                      <div className="dashboard-top-sources">
                        <p>Top campaigns</p>
                        {trafficSources.data.campaigns.slice(0, 3).map((campaign, index) => (
                          <div key={`${campaign.campaign}-${campaign.source}-${index}`} className="dashboard-source-row">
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

      <Card className="dashboard-panel dashboard-latest-panel">
        <CardHeader className="dashboard-panel-header">
          <span className="dashboard-panel-icon"><Clock3 /></span>
          <div>
            <CardTitle>Latest Activity</CardTitle>
            <CardDescription>Recent items currently stored in your portfolio</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="dashboard-latest-content p-0">
          {latestActivity.length === 0 ? (
            <div className="px-6 pb-6 text-sm text-muted-foreground">No dated portfolio activity to show yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="dashboard-activity-table w-full min-w-[520px]">
                <thead>
                  <tr>
                  <th>Type</th>
                  <th>Item</th>
                  <th>Updated</th>
                  <th className="text-right">Manage</th>
                  </tr>
                </thead>
                <tbody>
                  {latestActivity.map(item => (
                    <tr key={item.id} className="border-b border-border/50 last:border-0">
                      <td className="dashboard-activity-type"><span>{item.type === "Certificate" ? <Award /> : item.type === "Message" ? <Mail /> : item.type === "Blog post" ? <FileText /> : <FolderGit2 />}</span>{item.type}</td>
                      <td className="max-w-[360px] truncate font-medium">{item.item}</td>
                      <td className="whitespace-nowrap text-muted-foreground">
                        {item.timestamp !== undefined ? new Date(item.timestamp).toLocaleDateString() : "Date unavailable"}
                      </td>
                      <td className="text-right">
                        <Button variant="outline" size="sm" className="dashboard-open-button" onClick={() => onNavigate(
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
