import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { getSafeHref } from "@/lib/safeUrl";
import type { Profile } from "@/types/profile";
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Database,
  Download,
  Globe,
  Mail,
  Play,
  User,
} from "lucide-react";

type IdeTab = "profile" | "api" | "schema";

interface FullStackHeroProps {
  profile: Profile | undefined;
  counts?: {
    projects: number;
    insights: number;
    certificates: number;
    milestones: number;
  };
}

export function FullStackHero({ profile, counts }: FullStackHeroProps) {
  const safeCvUrl = getSafeHref(profile?.cvUrl);
  const [activeTab, setActiveTab] = useState<IdeTab>("profile");
  const [queryRan, setQueryRan] = useState(false);
  const [queryLatency, setQueryLatency] = useState(14);

  const handleRunQuery = () => {
    setQueryLatency(Math.floor(9 + Math.random() * 11));
    setQueryRan(true);
  };

  const ownerName = profile?.name?.trim() || "Full-Stack Engineer";
  const ownerTitle = profile?.title?.trim() || "Full-Stack Software Engineer";

  const tabs: { id: IdeTab; label: string; icon: typeof Code2 }[] = [
    { id: "profile", label: "profile.ts", icon: Code2 },
    { id: "api", label: "api.ts", icon: Globe },
    { id: "schema", label: "schema.sql", icon: Database },
  ];

  return (
    <section className="relative overflow-x-clip pb-10 pt-24 md:pb-12 md:pt-26 lg:pt-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-8 xl:gap-12">
          {/* LEFT COLUMN: Square Portrait, Executive Headline, Bio, CTAs */}
          <div className="flex lg:col-span-6">
            <div className="flex w-full flex-col justify-between gap-5 text-left sm:gap-6 lg:min-h-[520px]">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-row items-center gap-3.5 sm:gap-5 lg:items-start xl:gap-6"
              >
                <div className="relative shrink-0">
                  {profile?.avatarUrl?.trim() ? (
                    <img
                      src={profile.avatarUrl}
                      alt={ownerName}
                      fetchPriority="high"
                      decoding="async"
                      className="h-24 w-24 rounded-xl border-2 border-indigo-500/40 bg-white object-cover shadow-xl sm:h-44 sm:w-44 sm:rounded-2xl lg:h-36 lg:w-36 xl:h-48 xl:w-48"
                    />
                  ) : (
                    <div
                      aria-label={ownerName}
                      className="flex h-24 w-24 items-center justify-center rounded-xl border-2 border-indigo-500/40 bg-muted/70 text-muted-foreground/70 shadow-xl sm:h-44 sm:w-44 sm:rounded-2xl lg:h-36 lg:w-36 xl:h-48 xl:w-48"
                    >
                      <User className="h-11 w-11 sm:h-20 sm:w-20 lg:h-16 lg:w-16 xl:h-20 xl:w-20" strokeWidth={1.5} />
                    </div>
                  )}
                </div>

                <h1 className="min-w-0 flex-1 text-[1.25rem] font-bold leading-[1.18] tracking-tight text-foreground sm:text-3xl sm:leading-[1.12] md:text-4xl lg:text-[1.85rem] xl:text-[2.45rem] 2xl:text-[2.75rem]">
                  {ownerTitle}
                </h1>
              </motion.div>

              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="text-[14px] leading-[1.65] text-muted-foreground sm:text-base sm:leading-[1.72] lg:text-[15px] lg:leading-[1.68] xl:text-[1.06rem] xl:leading-[1.72]"
              >
                {profile?.bio}
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-wrap items-center justify-start gap-2.5 sm:gap-3"
              >
                <Button
                  size="lg"
                  asChild
                  className="h-11 gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-indigo-500"
                >
                  <a href="#projects">
                    <span>Explore Projects</span>
                    <ArrowRight className="h-4 w-4" />
                  </a>
                </Button>

                {safeCvUrl ? (
                  <Button
                    size="lg"
                    variant="outline"
                    asChild
                    className="h-11 gap-2 rounded-lg border-indigo-500/35 bg-card/80 px-5 text-sm font-medium text-foreground transition-all hover:-translate-y-0.5 hover:border-indigo-500/60 hover:bg-indigo-500/10"
                  >
                    <a href={safeCvUrl} target="_blank" rel="noopener noreferrer">
                      <Download className="h-4 w-4" />
                      <span>Download CV</span>
                    </a>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    variant="outline"
                    asChild
                    className="h-11 gap-2 rounded-lg border-indigo-500/35 bg-card/80 px-5 text-sm font-medium text-foreground transition-all hover:-translate-y-0.5 hover:border-indigo-500/60 hover:bg-indigo-500/10"
                  >
                    <a href="#contact">
                      <Mail className="h-4 w-4" />
                      <span>Contact Me</span>
                    </a>
                  </Button>
                )}
              </motion.div>
            </div>
          </div>

          {/* RIGHT COLUMN: Interactive Multi-Tab VS Code IDE */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="flex lg:col-span-6"
          >
            <div className="flex min-h-[480px] w-full flex-col overflow-hidden rounded-xl border border-indigo-500/25 bg-card/95 font-mono text-[11.5px] shadow-2xl backdrop-blur-md sm:text-xs lg:min-h-[520px]">
              {/* IDE Tab Bar */}
              <div className="flex shrink-0 items-center justify-between border-b border-border bg-muted/80 px-3 pt-2.5">
                <div className="flex items-center gap-2 pb-2.5 pr-3">
                  <span className="h-3 w-3 rounded-full bg-red-500/80" />
                  <span className="h-3 w-3 rounded-full bg-amber-500/80" />
                  <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
                </div>

                <div className="flex flex-1 items-center gap-1 overflow-x-auto">
                  {tabs.map(tab => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex shrink-0 items-center gap-1.5 rounded-t-md border-t-2 px-3 py-2 text-[11px] font-medium transition-colors ${
                          isActive
                            ? "border-indigo-500 bg-card text-indigo-600 dark:text-indigo-400"
                            : "border-transparent text-muted-foreground hover:bg-background/50 hover:text-foreground"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* IDE Code Viewport */}
              <div className="flex min-h-0 flex-1 flex-col justify-between p-4 sm:p-5">
                <AnimatePresence mode="wait">
                  {activeTab === "profile" && (
                    <motion.div
                      key="profile"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22 }}
                      className="flex gap-4 overflow-x-auto leading-[1.72]"
                    >
                      <div className="select-none text-right text-muted-foreground/50">
                        {Array.from({ length: 14 }).map((_, i) => (
                          <div key={i}>{i + 1}</div>
                        ))}
                      </div>
                      <div className="min-w-0 flex-1 whitespace-pre">
                        <p>
                          <span className="text-violet-600 dark:text-violet-400">export const</span>{" "}
                          <span className="text-indigo-600 dark:text-indigo-300">engineer</span>{" "}
                          <span className="text-muted-foreground">= &#123;</span>
                        </p>
                        <p className="pl-4">
                          <span className="text-sky-600 dark:text-sky-300">name</span>:{" "}
                          <span className="text-emerald-600 dark:text-emerald-400">"{ownerName}"</span>,
                        </p>
                        <p className="pl-4">
                          <span className="text-sky-600 dark:text-sky-300">role</span>:{" "}
                          <span className="text-emerald-600 dark:text-emerald-400">"{ownerTitle}"</span>,
                        </p>
                        <p className="pl-4">
                          <span className="text-sky-600 dark:text-sky-300">stack</span>: [
                        </p>
                        <p className="pl-8 text-emerald-600 dark:text-emerald-400">
                          "React 19", "TypeScript", "TailwindCSS v4",
                        </p>
                        <p className="pl-8 text-emerald-600 dark:text-emerald-400">
                          "Node.js", "tRPC v11", "PostgreSQL", "Drizzle"
                        </p>
                        <p className="pl-4">],</p>
                        <p className="pl-4">
                          <span className="text-sky-600 dark:text-sky-300">records</span>: &#123;
                        </p>
                        <p className="pl-8">
                          <span className="text-sky-600 dark:text-sky-300">projects</span>:{" "}
                          <span className="text-amber-600 dark:text-amber-300">{counts?.projects ?? 0}</span>,
                        </p>
                        <p className="pl-8">
                          <span className="text-sky-600 dark:text-sky-300">insights</span>:{" "}
                          <span className="text-amber-600 dark:text-amber-300">{counts?.insights ?? 0}</span>,
                        </p>
                        <p className="pl-8">
                          <span className="text-sky-600 dark:text-sky-300">certificates</span>:{" "}
                          <span className="text-amber-600 dark:text-amber-300">{counts?.certificates ?? 0}</span>,
                        </p>
                        <p className="pl-4">&#125;,</p>
                        <p className="pl-4">
                          <span className="text-sky-600 dark:text-sky-300">status</span>:{" "}
                          <span className="text-emerald-600 dark:text-emerald-400">"READY_TO_BUILD"</span>,
                        </p>
                        <p className="text-muted-foreground">&#125; as const;</p>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === "api" && (
                    <motion.div
                      key="api"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22 }}
                      className="flex flex-1 flex-col justify-between gap-4"
                    >
                      <div className="flex gap-4 overflow-x-auto leading-[1.72]">
                        <div className="select-none text-right text-muted-foreground/50">
                          {Array.from({ length: 8 }).map((_, i) => (
                            <div key={i}>{i + 1}</div>
                          ))}
                        </div>
                        <div className="min-w-0 flex-1 whitespace-pre">
                          <p>
                            <span className="text-violet-600 dark:text-violet-400">export const</span>{" "}
                            <span className="text-indigo-600 dark:text-indigo-300">portfolioRouter</span> = router(&#123;
                          </p>
                          <p className="pl-4">
                            <span className="text-sky-600 dark:text-sky-300">getOverview</span>: publicProcedure.<span className="text-amber-600 dark:text-amber-300">query</span>(<span className="text-violet-600 dark:text-violet-400">async</span> () =&gt; &#123;
                          </p>
                          <p className="pl-8">
                            <span className="text-violet-600 dark:text-violet-400">return</span> &#123;
                          </p>
                          <p className="pl-12">status: <span className="text-emerald-600 dark:text-emerald-400">"healthy"</span>,</p>
                          <p className="pl-12">projects: <span className="text-amber-600 dark:text-amber-300">{counts?.projects ?? 0}</span>, insights: <span className="text-amber-600 dark:text-amber-300">{counts?.insights ?? 0}</span>,</p>
                          <p className="pl-12">certificates: <span className="text-amber-600 dark:text-amber-300">{counts?.certificates ?? 0}</span>, milestones: <span className="text-amber-600 dark:text-amber-300">{counts?.milestones ?? 0}</span>,</p>
                          <p className="pl-8">&#125;;</p>
                          <p className="pl-4">&#125;),</p>
                        </div>
                      </div>

                      {/* Interactive Query Runner */}
                      <div className="rounded-lg border border-indigo-500/25 bg-background/80 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-muted-foreground">
                            GET /api/trpc/portfolio.getOverview
                          </span>
                          <button
                            type="button"
                            onClick={handleRunQuery}
                            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-indigo-500"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            Run Query
                          </button>
                        </div>

                        {queryRan ? (
                          <div className="mt-2.5 rounded border border-emerald-500/30 bg-emerald-500/8 p-2.5 text-[11px]">
                            <div className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-500">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>200 OK · {queryLatency}ms · application/json</span>
                            </div>
                            <p className="text-foreground/90">
                              &#123; "ok": true, "projects": {counts?.projects ?? 0}, "insights": {counts?.insights ?? 0}, "certs": {counts?.certificates ?? 0} &#125;
                            </p>
                          </div>
                        ) : (
                          <p className="mt-2 text-[11px] text-muted-foreground">
                            Click <span className="font-semibold text-foreground">Run Query</span> to test the live endpoint preview.
                          </p>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {activeTab === "schema" && (
                    <motion.div
                      key="schema"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22 }}
                      className="flex gap-4 overflow-x-auto leading-[1.72]"
                    >
                      <div className="select-none text-right text-muted-foreground/50">
                        {Array.from({ length: 13 }).map((_, i) => (
                          <div key={i}>{i + 1}</div>
                        ))}
                      </div>
                      <div className="min-w-0 flex-1 whitespace-pre">
                        <p className="text-muted-foreground">-- PostgreSQL · Drizzle ORM Production Schema</p>
                        <p>
                          <span className="text-violet-600 dark:text-violet-400">CREATE TABLE</span>{" "}
                          <span className="text-indigo-600 dark:text-indigo-300">projects</span> (
                        </p>
                        <p className="pl-4">id <span className="text-amber-600 dark:text-amber-300">SERIAL PRIMARY KEY</span>,</p>
                        <p className="pl-4">slug <span className="text-amber-600 dark:text-amber-300">TEXT UNIQUE NOT NULL</span>,</p>
                        <p className="pl-4">category <span className="text-amber-600 dark:text-amber-300">VARCHAR(64)</span>,</p>
                        <p className="pl-4">published <span className="text-amber-600 dark:text-amber-300">BOOLEAN DEFAULT true</span></p>
                        <p>);</p>
                        <p className="mt-1">
                          <span className="text-violet-600 dark:text-violet-400">CREATE INDEX</span> idx_projects_cat{" "}
                          <span className="text-violet-600 dark:text-violet-400">ON</span> projects(category);
                        </p>
                        <p className="mt-1 text-muted-foreground">-- Active tables: projects, blog_posts,</p>
                        <p className="text-muted-foreground">-- certificates, experiences, contact_messages</p>
                        <p className="mt-1 text-emerald-600 dark:text-emerald-400">
                          -- Pool Status: CONNECTED · TLSv1.3
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* IDE Status Bar */}
                <div className="mt-4 flex shrink-0 items-center justify-between border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
                  <span>TypeScript 5.9 · UTF-8 · tRPC v11</span>
                  <span className="flex items-center gap-1.5 text-indigo-500 dark:text-indigo-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    API Connected
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
