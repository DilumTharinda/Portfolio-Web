import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { BootProfileSnapshot } from "@/lib/bootProfileCache";

interface IoTFirmwareLoaderProps {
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

const FLASH_COMMAND = "esptool.py --chip esp32s3 --baud 115200 monitor --sync";
const TOTAL_BAR_BLOCKS = 24;

function toDeviceHost(name?: string | null): string {
  const first = (name ?? "")
    .trim()
    .split(/\s+/)[0]
    ?.toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  return first ? `${first}-edge-node` : "esp32-edge-node";
}

function resolveBrokerHost(): string {
  if (typeof window === "undefined") return "dilumtharinda.tech";
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") {
    return "dilumtharinda.tech";
  }
  return host;
}

export function IoTFirmwareLoader({
  profile,
  isDataReady,
  counts,
  onComplete,
}: IoTFirmwareLoaderProps) {
  const [prefersReducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
  const [typedChars, setTypedChars] = useState(() =>
    prefersReducedMotion ? FLASH_COMMAND.length : 0
  );
  const [visibleLineCount, setVisibleLineCount] = useState(() =>
    prefersReducedMotion ? 6 : 0
  );
  const [progress, setProgress] = useState(() => (prefersReducedMotion ? 100 : 0));
  const [sequenceFinished, setSequenceFinished] = useState(false);

  const ownerName = profile?.name?.trim() || "Portfolio Owner";
  const deviceHost = toDeviceHost(profile?.name);
  const shortRole = profile?.title?.split("|")[0]?.trim() || "Embedded & IoT Systems";
  const brokerHost = useMemo(() => resolveBrokerHost(), []);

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
      if (charIdx >= FLASH_COMMAND.length) {
        setTypedChars(FLASH_COMMAND.length);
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
  const typedCommand = FLASH_COMMAND.slice(0, typedChars);
  const isTypingCommand = typedChars < FLASH_COMMAND.length;

  const totalRecords =
    counts.projects + counts.insights + counts.certificates + counts.milestones;
  const recordsSummary =
    totalRecords > 0
      ? `(${counts.projects} projects, ${counts.insights} insights, ${counts.certificates} certs)`
      : "(syncing telemetry...)";

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label="Booting IoT hardware firmware console"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.015 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-[#060b0a] text-zinc-100 select-none"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(16,185,129,0.22) 0px, rgba(16,185,129,0.22) 1px, transparent 1px, transparent 3px)",
        }}
      />

      <div className="relative z-10 w-full max-w-4xl px-5 pt-6 font-mono text-[12px] leading-[1.7] sm:px-8 sm:pt-8 sm:text-[13.5px] md:text-[14.5px]">
        <p className="mb-3 text-zinc-500">
          ESP-ROM:esp32s3-20260327 · UART0 @ 115200 baud · {deviceHost}
        </p>

        <div className="flex flex-wrap items-center gap-x-1.5 break-all">
          <span className="font-semibold text-emerald-400">uart@{deviceHost}</span>
          <span className="text-zinc-500">:</span>
          <span className="font-semibold text-teal-400">/dev/ttyUSB0</span>
          <span className="text-zinc-400">$</span>
          <span className="text-zinc-100">{typedCommand}</span>
          {isTypingCommand && (
            <span
              aria-hidden="true"
              className="inline-block h-[15px] w-[8px] translate-y-[2px] bg-emerald-400 animate-pulse"
            />
          )}
        </div>

        <div className="mt-2.5 space-y-1">
          {visibleLineCount >= 1 && (
            <p className="text-zinc-300">
              rst:0x1 (<span className="text-emerald-400">POWERON_RESET</span>), boot:0x13 (SPI_FAST_FLASH_BOOT) ·{" "}
              <span className="text-zinc-100">{ownerName}</span> ({shortRole})
            </p>
          )}

          {visibleLineCount >= 2 && (
            <p className="text-zinc-400">
              <span className="text-teal-400">Chip:</span> ESP32-S3-WROOM · Dual-Core 240MHz · Flash: 16MB QIO
            </p>
          )}

          {visibleLineCount >= 3 && (
            <p className="text-zinc-400">
              <span className="text-emerald-400">MQTT:</span> tls://{brokerHost}:8883{" "}
              <span className="font-semibold text-emerald-400">[CONNECTED]</span>
            </p>
          )}

          {visibleLineCount >= 4 && (
            <p className="text-zinc-300">
              Mounting LittleFS &amp; verifying GPIO pinmap ........{" "}
              <span className="font-semibold text-emerald-400">[DONE]</span>
            </p>
          )}

          {visibleLineCount >= 5 && (
            <p className="text-zinc-300">
              Syncing live edge telemetry records ................{" "}
              <span className="font-semibold text-emerald-400">[OK]</span>{" "}
              <span className="text-zinc-400">{recordsSummary}</span>
            </p>
          )}

          {visibleLineCount >= 5 && (
            <p className="pt-1 text-zinc-200">
              Flash Verify:{" "}
              <span className="text-emerald-400">[{barString}]</span>{" "}
              <span className="font-semibold text-zinc-100">{progress}%</span>
            </p>
          )}

          {visibleLineCount >= 6 && (
            <p className="pt-1 font-semibold text-emerald-400">
              ✔ Firmware ready. Launching 3D Hardware Telemetry Dashboard...
            </p>
          )}
        </div>
      </div>

      <div className="relative z-10 flex w-full items-center justify-between px-5 pb-5 font-mono text-[11px] text-zinc-500 sm:px-8 sm:pb-6 sm:text-xs">
        <span>UART0 · 115200 8N1 · TLSv1.3</span>
        <button
          type="button"
          onClick={onComplete}
          className="rounded border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-zinc-300 transition-colors hover:border-emerald-500/60 hover:text-emerald-300"
        >
          [ESC] Skip
        </button>
      </div>
    </motion.div>
  );
}
