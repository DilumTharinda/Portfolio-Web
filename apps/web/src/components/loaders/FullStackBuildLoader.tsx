import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { BootProfileSnapshot } from "@/lib/bootProfileCache";

interface FullStackBuildLoaderProps {
  profile: BootProfileSnapshot | undefined;
  isDataReady: boolean;
  counts: {
    projects: number;
    insights: number;
    certificates: number;
    milestones: number;
  };
  onComplete: () => void;
}

const BUILD_COMMAND = "pnpm run build && deploy --prod --verify";
const TOTAL_BAR_BLOCKS = 24;

function toWorkspaceHandle(name?: string | null): string {
  const first = (name ?? "")
    .trim()
    .split(/\s+/)[0]
    ?.toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  return first || "fullstack";
}

function resolveDeployOrigin(): string {
  if (typeof window === "undefined") return "https://dilumtharinda.tech";
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") {
    return "https://dilumtharinda.tech";
  }
  return window.location.origin;
}

export function FullStackBuildLoader({
  profile,
  isDataReady,
  counts,
  onComplete,
}: FullStackBuildLoaderProps) {
  const [prefersReducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
  const [typedChars, setTypedChars] = useState(() =>
    prefersReducedMotion ? BUILD_COMMAND.length : 0
  );
  const [visibleLineCount, setVisibleLineCount] = useState(() =>
    prefersReducedMotion ? 6 : 0
  );
  const [progress, setProgress] = useState(() => (prefersReducedMotion ? 100 : 0));
  const [sequenceFinished, setSequenceFinished] = useState(false);

  const ownerName = profile?.name?.trim() || "Portfolio Owner";
  const handle = toWorkspaceHandle(profile?.name);
  const shortRole = profile?.title?.split("|")[0]?.trim() || "Full-Stack Architecture";
  const deployOrigin = useMemo(() => resolveDeployOrigin(), []);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter") {
        event.preventDefault();
        onComplete();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onComplete]);

  useEffect(() => {
    if (prefersReducedMotion) {
      const doneTimer = window.setTimeout(() => setSequenceFinished(true), 250);
      return () => window.clearTimeout(doneTimer);
    }

    const timers: number[] = [];
    let progressInterval: number | undefined;
    let charIdx = 0;

    const typingInterval = window.setInterval(() => {
      charIdx += 2;
      if (charIdx >= BUILD_COMMAND.length) {
        setTypedChars(BUILD_COMMAND.length);
        window.clearInterval(typingInterval);

        const lineSchedule = [110, 260, 440, 640, 860];
        lineSchedule.forEach((delay, idx) => {
          timers.push(window.setTimeout(() => setVisibleLineCount(idx + 1), delay));
        });

        timers.push(
          window.setTimeout(() => {
            let pct = 0;
            progressInterval = window.setInterval(() => {
              pct = Math.min(100, pct + 8);
              setProgress(pct);
              if (pct >= 100 && progressInterval !== undefined) {
                window.clearInterval(progressInterval);
                timers.push(
                  window.setTimeout(() => {
                    setVisibleLineCount(6);
                    timers.push(window.setTimeout(() => setSequenceFinished(true), 360));
                  }, 120)
                );
              }
            }, 34);
          }, 960)
        );
      } else {
        setTypedChars(charIdx);
      }
    }, 18);

    return () => {
      window.clearInterval(typingInterval);
      if (progressInterval !== undefined) window.clearInterval(progressInterval);
      timers.forEach(id => window.clearTimeout(id));
    };
  }, [prefersReducedMotion]);

  useEffect(() => {
    if (!sequenceFinished) return;
    if (isDataReady) {
      const exitTimer = window.setTimeout(onComplete, 180);
      return () => window.clearTimeout(exitTimer);
    }
    const maxWaitTimer = window.setTimeout(onComplete, 1800);
    return () => window.clearTimeout(maxWaitTimer);
  }, [sequenceFinished, isDataReady, onComplete]);

  const filledBlocks = Math.round((progress / 100) * TOTAL_BAR_BLOCKS);
  const barString =
    "█".repeat(filledBlocks) + "░".repeat(Math.max(0, TOTAL_BAR_BLOCKS - filledBlocks));
  const typedCommand = BUILD_COMMAND.slice(0, typedChars);
  const isTypingCommand = typedChars < BUILD_COMMAND.length;

  const totalRecords =
    counts.projects + counts.insights + counts.certificates + counts.milestones;
  const recordsSummary =
    totalRecords > 0
      ? `(${counts.projects} projects, ${counts.insights} insights, ${counts.certificates} certs)`
      : "(hydrating API cache...)";

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label="Running Full-Stack build and deployment check"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.015 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-[#090910] text-zinc-100 select-none"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(129,140,248,0.22) 0px, rgba(129,140,248,0.22) 1px, transparent 1px, transparent 3px)",
        }}
      />

      <div className="relative z-10 w-full max-w-4xl px-5 pt-6 font-mono text-[12px] leading-[1.7] sm:px-8 sm:pt-8 sm:text-[13.5px] md:text-[14.5px]">
        <p className="mb-3 text-zinc-500">
          Full-Stack Workspace · Vite 7 + React 19 + tRPC v11 · {ownerName} ({shortRole})
        </p>

        <div className="flex flex-wrap items-center gap-x-1.5 break-all">
          <span className="font-semibold text-indigo-400">{handle}@workspace</span>
          <span className="text-zinc-500">:</span>
          <span className="font-semibold text-violet-400">~/portfolio</span>
          <span className="text-zinc-400">$</span>
          <span className="text-zinc-100">{typedCommand}</span>
          {isTypingCommand && (
            <span
              aria-hidden="true"
              className="inline-block h-[15px] w-[8px] translate-y-[2px] bg-indigo-400 animate-pulse"
            />
          )}
        </div>

        <div className="mt-2.5 space-y-1">
          {visibleLineCount >= 1 && (
            <p className="text-zinc-300">
              <span className="text-indigo-400">vite v7.3.8</span> building React 19 production bundle ...{" "}
              <span className="font-semibold text-emerald-400">[DONE]</span>
            </p>
          )}

          {visibleLineCount >= 2 && (
            <p className="text-zinc-400">
              <span className="text-violet-400">tsc --noEmit</span> strict typecheck verified ............{" "}
              <span className="font-semibold text-emerald-400">[0 ERRORS]</span>
            </p>
          )}

          {visibleLineCount >= 3 && (
            <p className="text-zinc-400">
              <span className="text-indigo-400">drizzle-orm</span> PostgreSQL connection pool ..............{" "}
              <span className="font-semibold text-emerald-400">[HEALTHY]</span>
            </p>
          )}

          {visibleLineCount >= 4 && (
            <p className="text-zinc-300">
              Hydrating tRPC API routes &amp; SSR state ...............{" "}
              <span className="font-semibold text-emerald-400">[OK]</span>{" "}
              <span className="text-zinc-400">{recordsSummary}</span>
            </p>
          )}

          {visibleLineCount >= 5 && (
            <p className="pt-1 text-zinc-200">
              Deploy Pipeline:{" "}
              <span className="text-indigo-400">[{barString}]</span>{" "}
              <span className="font-semibold text-zinc-100">{progress}%</span>
            </p>
          )}

          {visibleLineCount >= 6 && (
            <p className="pt-1 font-semibold text-emerald-400">
              ✔ Production build live at {deployOrigin}
            </p>
          )}
        </div>
      </div>

      <div className="relative z-10 flex w-full items-center justify-between px-5 pb-5 font-mono text-[11px] text-zinc-500 sm:px-8 sm:pb-6 sm:text-xs">
        <span>Node.js · TypeScript · tRPC · PostgreSQL</span>
        <button
          type="button"
          onClick={onComplete}
          className="rounded border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-zinc-300 transition-colors hover:border-indigo-500/60 hover:text-indigo-300"
        >
          [ESC] Skip
        </button>
      </div>
    </motion.div>
  );
}
