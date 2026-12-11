import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { getSafeHref } from "@/lib/safeUrl";
import type { Profile } from "@/types/profile";
import {
  ArrowRight,
  Box,
  Check,
  Container,
  Download,
  GitCommitHorizontal,
  Hammer,
  Mail,
  Rocket,
  Terminal,
} from "lucide-react";

interface DevOpsHeroProps {
  profile: Profile | undefined;
}

const TECH_TAGS = ["AWS", "Docker", "Kubernetes", "Linux", "TypeScript", "CI/CD"] as const;

const PIPELINE_STAGES = [
  { id: "commit", label: "Commit", icon: GitCommitHorizontal },
  { id: "build", label: "Build", icon: Hammer },
  { id: "docker", label: "Docker", icon: Container },
  { id: "deploy", label: "Deploy", icon: Rocket },
] as const;

function getTerminalHandle(name?: string | null) {
  const first = (name ?? "").trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return first || "admin";
}

export function DevOpsHero({ profile }: DevOpsHeroProps) {
  const [commandIndex, setCommandIndex] = useState(0);
  const [displayedText, setDisplayedText] = useState("");
  const [renderedHistory, setRenderedHistory] = useState<React.ReactNode[]>([]);
  const [activeStage, setActiveStage] = useState(0);

  const safeCvUrl = getSafeHref(profile?.cvUrl);

  // Gentle live CI/CD pipeline stage pulse
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveStage(prev => (prev + 1) % PIPELINE_STAGES.length);
    }, 2200);
    return () => clearInterval(interval);
  }, []);

  // Interactive terminal typing animation with 5 commands + 3s pause + live `clear` typing loop
  useEffect(() => {
    const safeGithub = getSafeHref(profile?.githubUrl);
    const safeLinkedin = getSafeHref(profile?.linkedinUrl);
    const commands = [
      {
        cmd: "whoami",
        output: () => (
          <p className="pl-4 text-foreground font-semibold">
            {profile?.name || "System Administrator"}
          </p>
        ),
      },
      {
        cmd: "echo $ROLE",
        output: () => (
          <p className="pl-4 text-muted-foreground">
            {profile?.title || "Principal Engineer"}
          </p>
        ),
      },
      {
        cmd: "cat ~/.profile",
        output: () => (
          <div className="pl-4 text-muted-foreground space-y-0.5">
            <p><span className="text-foreground">NAME:</span> {profile?.name}</p>
            {profile?.email && <p><span className="text-foreground">EMAIL:</span> {profile.email}</p>}
            {safeGithub && (
              <p>
                <span className="text-foreground">GITHUB:</span>{" "}
                <a href={safeGithub} target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">
                  [{safeGithub.replace(/\/$/, "").split("/").pop()}]
                </a>
              </p>
            )}
            {safeLinkedin && (
              <p>
                <span className="text-foreground">LINKEDIN:</span>{" "}
                <a href={safeLinkedin} target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">
                  [{safeLinkedin.replace(/\/$/, "").split("/").pop()}]
                </a>
              </p>
            )}
          </div>
        ),
      },
      {
        cmd: "systemctl status portfolio",
        output: () => (
          <p className="pl-4 text-muted-foreground">
            ● active (running) since Mon 2026-01-01 00:00:00 UTC<br />
            &nbsp;&nbsp;Memory: 42.8 MB / 512 MB · CPU: 0.12% (16 vCPUs)<br />
            &nbsp;&nbsp;Uptime: 99.999% SLA verified.
          </p>
        ),
      },
      {
        cmd: "kubectl get nodes",
        output: () => (
          <div className="pl-4 text-muted-foreground">
            <p className="text-foreground/75">NAME &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; STATUS &nbsp; ROLES &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; VERSION</p>
            <p>prod-node-1 &nbsp; <span className="text-emerald-500">Ready</span> &nbsp;&nbsp; control-plane &nbsp; v1.31.2</p>
          </div>
        ),
      },
      {
        cmd: "clear",
        output: () => null,
      },
    ];

    if (commandIndex >= commands.length) {
      const timeout = setTimeout(() => {
        setRenderedHistory([]);
        setCommandIndex(0);
        setDisplayedText("");
      }, 600);
      return () => clearTimeout(timeout);
    }

    const currentCommand = commands[commandIndex];
    const isClear = currentCommand.cmd === "clear";
    const startDelay = isClear ? 3000 : 0; // Hold full terminal output for 3 seconds before typing `clear`

    let typingInterval: ReturnType<typeof setInterval> | undefined;
    let execTimeout: ReturnType<typeof setTimeout> | undefined;

    const startTimeout = setTimeout(() => {
      let charIndex = 0;
      const typingSpeed = 75;

      typingInterval = setInterval(() => {
        if (charIndex <= currentCommand.cmd.length) {
          setDisplayedText(currentCommand.cmd.slice(0, charIndex));
          charIndex++;
        } else {
          if (typingInterval !== undefined) clearInterval(typingInterval);
          execTimeout = setTimeout(() => {
            if (isClear) {
              setRenderedHistory([]);
              setDisplayedText("");
              setCommandIndex(0);
              return;
            }
            setRenderedHistory(prev => [
              ...prev,
              <div key={`${commandIndex}-${Date.now()}`} className="mb-2 space-y-0.5 animate-in fade-in duration-300">
                <p className="flex items-center gap-2">
                  <span className="text-emerald-500">➜</span> <span className="text-primary font-bold">{currentCommand.cmd}</span>
                </p>
                {currentCommand.output()}
              </div>,
            ]);
            setDisplayedText("");
            setCommandIndex(prev => prev + 1);
          }, isClear ? 450 : 420);
        }
      }, typingSpeed);
    }, startDelay);

    return () => {
      clearTimeout(startTimeout);
      if (typingInterval !== undefined) clearInterval(typingInterval);
      if (execTimeout !== undefined) clearTimeout(execTimeout);
    };
  }, [commandIndex, profile]);

  return (
    <section className="relative overflow-hidden pb-20 pt-28 md:pb-28 md:pt-36">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* LEFT COLUMN: Identity, Headline, Bio, CTAs (height-matched to full Terminal) + Tech Stack */}
          <div className="lg:col-span-6">
            <div className="flex flex-col justify-between gap-6 text-center sm:text-left lg:h-[520px]">
              {/* Square Profile Portrait (Centered on mobile, Left on desktop) + Executive Headline */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col items-center gap-5 sm:flex-row sm:items-start sm:gap-6"
              >
                {profile?.avatarUrl && (
                  <div className="relative shrink-0">
                    <img
                      src={profile.avatarUrl}
                      alt={profile.name || "Portfolio owner"}
                      fetchPriority="high"
                      decoding="async"
                      className="h-44 w-44 rounded-2xl border-2 border-border bg-white object-cover shadow-xl sm:h-48 sm:w-48 lg:h-52 lg:w-52"
                    />
                  </div>
                )}

                <h1 className="min-w-0 flex-1 text-3xl font-bold leading-[1.1] tracking-tight text-foreground sm:text-4xl xl:text-[2.85rem]">
                  {profile?.title || "DevOps Engineer & Full-Stack Developer"}
                </h1>
              </motion.div>

              {/* Bio */}
              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="mx-auto max-w-xl text-[15px] leading-relaxed text-muted-foreground sm:mx-0 sm:text-[1.1rem] sm:leading-[1.75]"
              >
                {profile?.bio}
              </motion.p>

              {/* Primary & Secondary Action Buttons (bottom aligned with Terminal bottom edge) */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-wrap items-center justify-center gap-3 sm:justify-start"
              >
                <Button
                  size="lg"
                  asChild
                  className="h-11 gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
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
                    className="h-11 gap-2 rounded-lg border-zinc-300 bg-card/80 px-5 text-sm font-medium text-foreground transition-all hover:-translate-y-0.5 hover:bg-muted dark:border-zinc-800 dark:bg-zinc-900/70"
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
                    className="h-11 gap-2 rounded-lg border-zinc-300 bg-card/80 px-5 text-sm font-medium text-foreground transition-all hover:-translate-y-0.5 hover:bg-muted dark:border-zinc-800 dark:bg-zinc-900/70"
                  >
                    <a href="#contact">
                      <Mail className="h-4 w-4" />
                      <span>Contact Me</span>
                    </a>
                  </Button>
                )}
              </motion.div>
            </div>

            {/* Compact Tech Chips */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, delay: 0.32 }}
              className="mt-5 flex flex-wrap items-center justify-center gap-2 sm:justify-start"
            >
              {TECH_TAGS.map((tag, idx) => (
                <motion.span
                  key={tag}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.34 + idx * 0.04 }}
                  className="rounded-md border border-zinc-200 bg-zinc-100/80 px-2.5 py-1 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-400"
                >
                  {tag}
                </motion.span>
              ))}
            </motion.div>
          </div>

          {/* RIGHT COLUMN: Animated DevOps Bento Dashboard */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-3.5 lg:col-span-6"
          >
            {/* 1. Interactive Terminal Card (Full Fixed Height — No Scroll, Never Jumps) */}
            <div className="flex min-h-[500px] flex-col overflow-hidden rounded-xl border border-border bg-card font-mono text-[11.5px] shadow-2xl sm:text-xs lg:h-[520px]">
              {/* Terminal Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-border bg-muted/80 px-4 py-3">
                <div className="flex w-16 items-center gap-2 sm:w-20">
                  <div className="h-3 w-3 rounded-full bg-red-500/80 transition-colors hover:bg-red-500" />
                  <div className="h-3 w-3 rounded-full bg-amber-500/80 transition-colors hover:bg-amber-500" />
                  <div className="h-3 w-3 rounded-full bg-emerald-500/80 transition-colors hover:bg-emerald-500" />
                </div>
                <span className="flex-1 truncate text-center font-medium text-muted-foreground">
                  {getTerminalHandle(profile?.name)}@devops-cluster ~ zsh
                </span>
                <div className="w-16 sm:w-20" />
              </div>

              {/* Terminal Body */}
              <div className="flex min-h-0 flex-1 flex-col justify-between p-4 text-foreground/90 sm:p-5">
                <div className="min-h-0 flex-1 overflow-hidden leading-[1.42]">
                  <p className="mb-2.5 text-muted-foreground"># Terminal session initialized. Executing identity sequence...</p>

                  {renderedHistory}

                  {commandIndex < 6 && (
                    <p className="flex items-center gap-2">
                      <span className="text-emerald-500">➜</span>
                      <span className="font-bold text-primary">
                        {displayedText}
                        <span className="ml-1 inline-block h-4 w-2 align-middle bg-primary animate-pulse" />
                      </span>
                    </p>
                  )}
                </div>

                <div className="mt-3 flex shrink-0 items-center justify-between border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5 text-emerald-500" /> Zsh Terminal Mode
                  </span>
                  <span className="flex items-center gap-1 font-mono text-emerald-500">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> LIVE
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Live Telemetry Mini-Cards (Matched to Terminal UI) */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {/* Containers & Clusters */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.22 }}
                className="overflow-hidden rounded-xl border border-border bg-card shadow-lg font-mono text-xs"
              >
                <div className="flex items-center justify-between border-b border-border bg-muted/80 px-3.5 py-2 text-[10.5px] text-muted-foreground">
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="text-emerald-500">➜</span>
                    <span className="font-semibold text-foreground/90">kubectl get pods</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-500">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    READY
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 p-3.5">
                  <div className="min-w-0">
                    <p className="text-[10.5px] text-muted-foreground">
                      Containers &amp; Clusters
                    </p>
                    <p className="mt-1 flex items-center gap-2 text-[13px] font-bold text-foreground">
                      <span>4/4 Pods Running</span>
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex items-center gap-1" aria-hidden="true">
                        {[0, 1, 2, 3].map(podIdx => (
                          <motion.span
                            key={podIdx}
                            className="h-2 w-2 rounded-[2px] bg-emerald-500"
                            animate={{ opacity: [0.35, 1, 0.35], scale: [0.9, 1.08, 0.9] }}
                            transition={{
                              duration: 1.8,
                              delay: podIdx * 0.28,
                              repeat: Infinity,
                              ease: "easeInOut",
                            }}
                          />
                        ))}
                      </div>
                      <span className="text-[10px] text-muted-foreground">ReplicaSets: Healthy</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
                    <Container className="h-4 w-4 text-primary/80" />
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
                    >
                      <Box className="h-4 w-4 text-emerald-500/80" />
                    </motion.div>
                  </div>
                </div>
              </motion.div>

              {/* Infrastructure Uptime */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.3 }}
                className="overflow-hidden rounded-xl border border-border bg-card shadow-lg font-mono text-xs"
              >
                <div className="flex items-center justify-between border-b border-border bg-muted/80 px-3.5 py-2 text-[10.5px] text-muted-foreground">
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="text-emerald-500">➜</span>
                    <span className="font-semibold text-foreground/90">uptime --sla</span>
                  </span>
                  <span className="text-[10px] text-muted-foreground">ap-south-1</span>
                </div>

                <div className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <p className="text-[10.5px] text-muted-foreground">
                      Infrastructure Uptime
                    </p>
                    <p className="mt-1 text-[13px] font-bold text-foreground">
                      99.98% SLA
                    </p>
                    <p className="mt-1.5 text-[10px] text-muted-foreground">
                      Region: AWS ap-south-1
                    </p>
                  </div>
                  <svg
                    viewBox="0 0 84 32"
                    className="h-9 w-20 shrink-0 overflow-visible"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="uptimeSparkFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="rgb(16 185 129)" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="rgb(16 185 129)" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <motion.path
                      d="M 2 24 C 12 22, 16 13, 26 15 C 36 17, 42 9, 52 16 C 62 23, 68 7, 82 7 L 82 30 L 2 30 Z"
                      fill="url(#uptimeSparkFill)"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: [0.55, 0.9, 0.55] }}
                      transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                    />
                    <motion.path
                      d="M 2 24 C 12 22, 16 13, 26 15 C 36 17, 42 9, 52 16 C 62 23, 68 7, 82 7"
                      fill="none"
                      stroke="rgb(16 185 129)"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0.4 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 1.5, ease: "easeInOut" }}
                    />
                    <motion.circle
                      cx="82"
                      cy="7"
                      r="5"
                      className="fill-emerald-500/25"
                      animate={{ scale: [0.8, 1.5, 0.8], opacity: [0.7, 0.1, 0.7] }}
                      transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                    />
                    <circle cx="82" cy="7" r="2.5" className="fill-emerald-500" />
                  </svg>
                </div>
              </motion.div>
            </div>

            {/* 3. Animated CI/CD Pipeline Strip (Matched to Terminal UI) */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.36 }}
              className="overflow-hidden rounded-xl border border-border bg-card shadow-lg font-mono text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/80 px-3.5 py-2 text-[10.5px]">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="text-emerald-500">➜</span>
                  <span className="font-semibold text-foreground/90">pipeline status --live</span>
                </span>
                <div className="flex items-center gap-2">
                  <span className="rounded border border-border bg-background/80 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    v1.4.2
                  </span>
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Passed 100%
                  </span>
                </div>
              </div>

              <div className="p-3.5">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-between">
                  {PIPELINE_STAGES.map((stage, idx) => {
                    const Icon = stage.icon;
                    const isHighlighted = activeStage === idx;
                    const isPassed = idx <= activeStage;
                    return (
                      <div key={stage.id} className="flex min-w-0 flex-1 items-center">
                        <motion.div
                          animate={
                            isHighlighted
                              ? { scale: 1.03 }
                              : { scale: 1 }
                          }
                          transition={{ duration: 0.28 }}
                          className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-all duration-300 ${
                            isHighlighted
                              ? "border-emerald-500/60 bg-emerald-500/10 text-foreground shadow-[0_0_16px_-4px_rgba(16,185,129,0.45)]"
                              : "border-border bg-muted/40 text-muted-foreground"
                          }`}
                        >
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                              isHighlighted ? "text-emerald-500" : "text-muted-foreground"
                            }`}
                          />
                          <span className="truncate">{stage.label}</span>
                          <Check
                            className={`h-3 w-3 shrink-0 transition-opacity ${
                              isPassed ? "text-emerald-500 opacity-100" : "text-emerald-500/40 opacity-70"
                            }`}
                          />
                        </motion.div>

                        {idx < PIPELINE_STAGES.length - 1 && (
                          <div className="relative mx-1.5 hidden h-[2px] w-5 shrink-0 overflow-hidden rounded-full bg-border sm:block">
                            {isHighlighted && (
                              <motion.span
                                className="absolute inset-y-0 left-0 w-3 rounded-full bg-emerald-500"
                                initial={{ x: "-100%" }}
                                animate={{ x: "220%" }}
                                transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
