import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { BootProfileSnapshot } from "@/lib/bootProfileCache";

interface DevOpsTerminalLoaderProps {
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

const COMMAND_TEXT = "sudo apt update && portfolio-cli sync --latest";
const TOTAL_BAR_BLOCKS = 24;

function toTerminalHandle(name?: string | null): string {
  const first = (name ?? "")
    .trim()
    .split(/\s+/)[0]
    ?.toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  return first || "devops";
}

function extractGithubHandle(githubUrl?: string | null): string | null {
  if (!githubUrl) return null;
  const cleaned = githubUrl.trim().replace(/\/+$/, "");
  const last = cleaned.split("/").pop();
  return last && /^[A-Za-z0-9_.-]+$/.test(last) ? last : null;
}

function resolveRepoOrigin(): string {
  if (typeof window === "undefined") return "https://dilumtharinda.tech";
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") {
    return "https://dilumtharinda.tech";
  }
  return window.location.origin;
}

export function DevOpsTerminalLoader({
  profile,
  isDataReady,
  counts,
  onComplete,
}: DevOpsTerminalLoaderProps) {
  const [prefersReducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
  const [typedChars, setTypedChars] = useState(() =>
    prefersReducedMotion ? COMMAND_TEXT.length : 0
  );
  const [visibleLineCount, setVisibleLineCount] = useState(() =>
    prefersReducedMotion ? 6 : 0
  );
  const [progress, setProgress] = useState(() => (prefersReducedMotion ? 100 : 0));
  const [sequenceFinished, setSequenceFinished] = useState(false);

  const ownerName = profile?.name?.trim() || "Portfolio Owner";
  const handle = toTerminalHandle(profile?.name);
  const shortRole = profile?.title?.split("|")[0]?.trim() || "DevOps & Cloud";
  const githubHandle = extractGithubHandle(profile?.githubUrl);
  const repoOrigin = useMemo(() => resolveRepoOrigin(), []);
  const versionTag = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}`;
  }, []);

  const identityDetail = profile?.email?.trim() || shortRole;
  const runtimePackage = githubHandle
    ? `${githubHandle.toLowerCase()}/devops-runtime`
    : "cloud-native/devops-runtime";

  // Lock page scroll while full-screen terminal boot is visible
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Allow instant skip via Escape or Enter key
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

  // Step 1: Fast automated command typing + staggered boot sequence
  useEffect(() => {
    if (prefersReducedMotion) {
      const quickTimer = setTimeout(() => setSequenceFinished(true), 350);
      return () => clearTimeout(quickTimer);
    }

    let charIdx = 0;
    const timers: Array<ReturnType<typeof setTimeout>> = [];

    const typingInterval = setInterval(() => {
      charIdx += 2;
      if (charIdx >= COMMAND_TEXT.length) {
        setTypedChars(COMMAND_TEXT.length);
        clearInterval(typingInterval);

        // Stagger Linux apt + portfolio sync lines after command executes
        const lineSchedule = [
          { delay: 110, line: 1, pct: 16 },
          { delay: 290, line: 2, pct: 36 },
          { delay: 480, line: 3, pct: 58 },
          { delay: 720, line: 4, pct: 78 },
          { delay: 980, line: 5, pct: 94 },
          { delay: 1250, line: 6, pct: 100 },
        ];

        for (const step of lineSchedule) {
          timers.push(
            setTimeout(() => {
              setVisibleLineCount(step.line);
              setProgress(step.pct);
            }, step.delay)
          );
        }

        timers.push(
          setTimeout(() => {
            setSequenceFinished(true);
          }, 1620)
        );
      } else {
        setTypedChars(charIdx);
      }
    }, 20);

    return () => {
      clearInterval(typingInterval);
      timers.forEach(clearTimeout);
    };
  }, [prefersReducedMotion]);

  // Safety max timeout (3.8s) so slow networks never trap the visitor
  useEffect(() => {
    const safetyTimer = setTimeout(() => {
      onComplete();
    }, 3800);
    return () => clearTimeout(safetyTimer);
  }, [onComplete]);

  // Dismiss cleanly once both typing sequence AND live profile data are ready
  useEffect(() => {
    if (!sequenceFinished || !isDataReady) return;
    const doneTimer = setTimeout(() => {
      onComplete();
    }, 260);
    return () => clearTimeout(doneTimer);
  }, [sequenceFinished, isDataReady, onComplete]);

  const filledBlocks = Math.round((progress / 100) * TOTAL_BAR_BLOCKS);
  const asciiBar =
    "█".repeat(filledBlocks) + "░".repeat(Math.max(0, TOTAL_BAR_BLOCKS - filledBlocks));

  const recordSummary = useMemo(() => {
    const parts = [
      `${counts.projects} ${counts.projects === 1 ? "project" : "projects"}`,
      `${counts.insights} ${counts.insights === 1 ? "insight" : "insights"}`,
      `${counts.certificates} ${counts.certificates === 1 ? "cert" : "certs"}`,
    ];
    if (counts.milestones > 0) {
      parts.push(`${counts.milestones} ${counts.milestones === 1 ? "milestone" : "milestones"}`);
    }
    return parts.join(", ");
  }, [counts]);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label="Initializing DevOps portfolio terminal"
      initial={{ opacity: 1 }}
      exit={{
        opacity: 0,
        scale: 1.015,
        filter: "blur(4px)",
        transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
      }}
      className="fixed inset-0 z-[100] flex flex-col justify-between bg-[#07090d] font-mono text-zinc-200 selection:bg-emerald-500 selection:text-zinc-950"
    >
      {/* Subtle Linux TTY scanline backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.035]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(255,255,255,0.5) 0px, rgba(255,255,255,0.5) 1px, transparent 1px, transparent 3px)",
        }}
      />

      {/* Top Linux TTY Console Bar */}
      <div className="relative z-10 flex items-center justify-between border-b border-zinc-800/90 bg-[#0c0f16] px-4 py-2.5 text-[11px] text-zinc-400 sm:px-7 sm:text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 animate-pulse" />
          <span className="truncate text-zinc-200">
            tty1 — bash — {handle}@portfolio-node
          </span>
        </div>
        <span className="hidden shrink-0 text-zinc-500 sm:inline">
          linux 6.8.0-cloud-amd64 · UTF-8
        </span>
      </div>

      {/* Main Full-Screen Terminal Output (Top-Left Anchored like a Real Linux TTY) */}
      <div className="relative z-10 flex w-full flex-1 flex-col items-start justify-start px-4 py-4 text-[11.5px] leading-relaxed sm:px-6 sm:py-5 sm:text-[13.5px] md:text-sm">
        <div className="w-full space-y-2">
          <p className="text-zinc-500">
            Ubuntu 24.04.1 LTS portfolio-node tty1 · Kernel 6.8.0-devops-x86_64
          </p>

          {/* Auto-typed prompt line */}
          <p className="break-all pt-1">
            <span className="font-semibold text-emerald-400">
              {handle}@portfolio-node
            </span>
            <span className="text-zinc-400">:</span>
            <span className="font-semibold text-sky-400">~</span>
            <span className="text-zinc-300">$ </span>
            <span className="font-semibold text-white">
              {COMMAND_TEXT.slice(0, typedChars)}
            </span>
            {typedChars < COMMAND_TEXT.length && (
              <span className="ml-0.5 inline-block h-4 w-2 align-middle bg-emerald-400 animate-pulse" />
            )}
          </p>

          {/* Staggered output lines synced with live Profile & Portfolio DB data */}
          {visibleLineCount >= 1 && (
            <p className="text-zinc-300">
              [sudo] workplace token verified (
              <span className="font-semibold text-white">{ownerName}</span>
              {identityDetail ? <span className="text-zinc-400"> · {identityDetail}</span> : null}
              ) <span className="text-emerald-400">✔</span>
            </p>
          )}

          {visibleLineCount >= 2 && (
            <p className="break-all text-zinc-400">
              <span className="text-zinc-300">Hit:1</span>{" "}
              <span className="text-sky-400">{repoOrigin}/packages</span> stable InRelease
            </p>
          )}

          {visibleLineCount >= 3 && (
            <p className="break-all text-zinc-400">
              <span className="text-zinc-300">Get:2</span>{" "}
              <span className="text-sky-400">{runtimePackage}</span> v{versionTag}{" "}
              <span className="text-zinc-500">[{shortRole} · 148 kB]</span>
            </p>
          )}

          {visibleLineCount >= 4 && (
            <p className="text-zinc-300">
              Installing latest system updates{" "}
              <span className="hidden text-zinc-600 sm:inline">............</span>{" "}
              <span className="font-semibold text-emerald-400">[DONE]</span>
            </p>
          )}

          {visibleLineCount >= 5 && (
            <p className="text-zinc-300">
              Fetching live portfolio records{" "}
              <span className="hidden text-zinc-600 sm:inline">.............</span>{" "}
              {isDataReady ? (
                <>
                  <span className="font-semibold text-emerald-400">[OK]</span>{" "}
                  <span className="text-zinc-400">({recordSummary})</span>
                </>
              ) : (
                <span className="text-amber-400 animate-pulse">[SYNCING...]</span>
              )}
            </p>
          )}

          {visibleLineCount >= 2 && (
            <p className="pt-1.5 text-zinc-300">
              <span>Progress: </span>
              <span className="text-emerald-400">[{asciiBar}]</span>{" "}
              <span className="font-semibold text-white">{progress}%</span>
            </p>
          )}

          {visibleLineCount >= 6 && (
            <p className="pt-1 font-medium text-emerald-400">
              ✔ Environment ready for {ownerName}. Starting graphical target (portfolio.service)...
              <span className="ml-1.5 inline-block h-4 w-2 align-middle bg-emerald-400 animate-pulse" />
            </p>
          )}
        </div>
      </div>

      {/* Bottom Status & Skip Bar */}
      <div className="relative z-10 flex items-center justify-between border-t border-zinc-800/90 bg-[#0c0f16] px-4 py-2.5 text-[11px] text-zinc-400 sm:px-7 sm:text-xs">
        <div className="flex items-center gap-2">
          <span className="text-emerald-400">●</span>
          <span>
            {progress < 100 || !isDataReady
              ? `SYNCING PACKAGES (${progress}%)`
              : "SYSTEM READY"}
          </span>
        </div>

        <button
          type="button"
          onClick={onComplete}
          className="rounded border border-zinc-700/80 bg-zinc-900/90 px-2.5 py-1 text-[11px] text-zinc-300 transition-colors hover:border-zinc-500 hover:bg-zinc-800 hover:text-white"
        >
          [ESC] Skip
        </button>
      </div>
    </motion.div>
  );
}
