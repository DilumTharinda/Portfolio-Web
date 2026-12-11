import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { getSafeHref } from "@/lib/safeUrl";
import type { Profile } from "@/types/profile";
import {
  ArrowRight,
  Download,
  Mail,
  Terminal,
  User,
} from "lucide-react";

interface DevOpsHeroProps {
  profile: Profile | undefined;
}

function getTerminalHandle(name?: string | null) {
  const first = (name ?? "").trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return first || "admin";
}

export function DevOpsHero({ profile }: DevOpsHeroProps) {
  const [commandIndex, setCommandIndex] = useState(0);
  const [displayedText, setDisplayedText] = useState("");
  const [renderedHistory, setRenderedHistory] = useState<React.ReactNode[]>([]);

  const safeCvUrl = getSafeHref(profile?.cvUrl);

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
    <section className="relative overflow-x-clip pb-10 pt-24 md:pb-12 md:pt-26 lg:pt-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-8 xl:gap-12">
          {/* LEFT COLUMN: Identity, Headline, Bio, CTAs (height-matched to full Terminal) */}
          <div className="flex lg:col-span-6">
            <div className="flex w-full flex-col justify-between gap-5 text-left sm:gap-6 lg:min-h-[520px]">
              {/* Square Profile Portrait (Left) + Executive Headline (Right, same row on mobile & desktop) */}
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
                      alt={profile.name || "Portfolio owner"}
                      fetchPriority="high"
                      decoding="async"
                      className="h-24 w-24 rounded-xl border-2 border-border bg-white object-cover shadow-xl sm:h-44 sm:w-44 sm:rounded-2xl lg:h-36 lg:w-36 xl:h-48 xl:w-48"
                    />
                  ) : (
                    <div
                      aria-label={profile?.name || "Profile placeholder"}
                      className="flex h-24 w-24 items-center justify-center rounded-xl border-2 border-border bg-muted/70 text-muted-foreground/70 shadow-xl sm:h-44 sm:w-44 sm:rounded-2xl lg:h-36 lg:w-36 xl:h-48 xl:w-48"
                    >
                      <User className="h-11 w-11 sm:h-20 sm:w-20 lg:h-16 lg:w-16 xl:h-20 xl:w-20" strokeWidth={1.5} />
                    </div>
                  )}
                </div>

                <h1 className="min-w-0 flex-1 text-[1.25rem] font-bold leading-[1.18] tracking-tight text-foreground sm:text-3xl sm:leading-[1.12] md:text-4xl lg:text-[1.85rem] xl:text-[2.45rem] 2xl:text-[2.75rem]">
                  {profile?.title || "DevOps Engineer & Full-Stack Developer"}
                </h1>
              </motion.div>

              {/* Bio */}
              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="text-[14px] leading-[1.65] text-muted-foreground sm:text-base sm:leading-[1.72] lg:text-[15px] lg:leading-[1.68] xl:text-[1.06rem] xl:leading-[1.72]"
              >
                {profile?.bio}
              </motion.p>

              {/* Primary & Secondary Action Buttons (bottom aligned with Terminal bottom edge) */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-wrap items-center justify-start gap-2.5 sm:gap-3"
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
          </div>

          {/* RIGHT COLUMN: Interactive Terminal */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="flex lg:col-span-6"
          >
            {/* 1. Interactive Terminal Card (Full Height — Matches Left Column, No Scroll) */}
            <div className="flex min-h-[480px] w-full flex-col overflow-hidden rounded-xl border border-border bg-card font-mono text-[11.5px] shadow-2xl sm:text-xs lg:min-h-[520px]">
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
          </motion.div>
        </div>
      </div>
    </section>
  );
}
