import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Briefcase, ChevronLeft, ChevronRight, GraduationCap } from "lucide-react";
import { MODERN_EASE, ScrollReveal } from "@/components/motion/ScrollReveal";
import type { RouterOutputs } from "@/lib/trpc";

function extractYear(value?: string | null): number | null {
  if (!value) return null;
  const match = String(value).match(/\d{4}/);
  if (match) return Number(match[0]);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getFullYear();
}

function formatYearSpan(startDate?: string | null, endDate?: string | null, isCurrent?: boolean) {
  const start = extractYear(startDate);
  const end = isCurrent ? "Present" : extractYear(endDate);
  if (start && end) return `${start} – ${end}`;
  if (start) return String(start);
  return isCurrent ? "Present" : "";
}

export function ExperienceSection({
  experiences,
}: {
  experiences: RouterOutputs["portfolio"]["getExperiences"];
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  // Sort chronologically (oldest -> newest) for a natural left-to-right roadmap
  const sorted = useMemo(() => {
    return [...experiences].sort((a, b) => {
      const aTime = new Date(a.startDate || 0).getTime() || 0;
      const bTime = new Date(b.startDate || 0).getTime() || 0;
      if (aTime !== bTime) return aTime - bTime;
      return (a.orderIndex ?? 0) - (b.orderIndex ?? 0);
    });
  }, [experiences]);

  const safeActiveIndex =
    sorted.length > 0
      ? activeIndex === null
        ? sorted.length - 1
        : Math.min(activeIndex, sorted.length - 1)
      : 0;

  // Gentle live auto-spotlight cycling through milestones (pauses on hover/click)
  useEffect(() => {
    if (isPaused || sorted.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex(prev => ((prev === null ? sorted.length - 1 : prev) + 1) % sorted.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isPaused, sorted.length]);

  const yearRange = useMemo(() => {
    const years: number[] = [];
    for (const item of sorted) {
      const s = extractYear(item.startDate);
      const e = item.isCurrent ? new Date().getFullYear() : extractYear(item.endDate);
      if (s) years.push(s);
      if (e) years.push(e);
    }
    if (years.length === 0) return "";
    const min = Math.min(...years);
    const max = Math.max(...years);
    return min === max ? `Showing ${min}` : `Showing ${min} – ${max}`;
  }, [sorted]);

  const handleStep = (delta: number) => {
    if (sorted.length === 0) return;
    setIsPaused(true);
    setActiveIndex(prev => ((prev === null ? sorted.length - 1 : prev) + delta + sorted.length) % sorted.length);
  };

  if (experiences.length === 0) return null;

  return (
    <section
      id="experience"
      className="overflow-x-clip border-t border-border py-10 md:py-12"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Header Row */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <ScrollReveal variant="slide-left" className="space-y-1.5">
            <h2 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
              Milestones
            </h2>
            <p className="max-w-xl text-sm text-muted-foreground sm:text-base">
              A chronological interactive roadmap of professional experience and education.
            </p>
          </ScrollReveal>

          <ScrollReveal variant="drop-down" delay={0.1} className="flex flex-row items-center justify-between gap-4 sm:flex-col sm:items-end">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleStep(-1)}
                aria-label="Previous milestone"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleStep(1)}
                aria-label="Next milestone"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            {yearRange && (
              <span className="font-mono text-xs text-muted-foreground">{yearRange}</span>
            )}
          </ScrollReveal>
        </div>

        {/* DESKTOP HORIZONTAL ROADMAP (md+) */}
        <div className="backup-scroll hidden overflow-x-auto pb-4 md:block">
          <div
            className="relative px-3"
            style={{
              minWidth: `${Math.max(sorted.length * 290, 760)}px`,
            }}
          >
            {/* Central Glowing Horizontal Axis (Draws Left -> Right on Scroll) */}
            <motion.div
              initial={{ scaleX: 0, opacity: 0 }}
              whileInView={{ scaleX: 1, opacity: 1 }}
              viewport={{ once: false, amount: 0.15, margin: "-40px 0px -40px 0px" }}
              transition={{ duration: 1.15, ease: MODERN_EASE }}
              className="pointer-events-none absolute left-4 right-4 top-1/2 origin-left -translate-y-1/2"
            >
              <div className="relative h-[2px] w-full overflow-hidden rounded-full bg-border">
                <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/20 via-emerald-500/75 to-emerald-500/20" />
                <motion.div
                  className="absolute top-0 h-full w-40 bg-gradient-to-r from-transparent via-emerald-400 to-transparent"
                  animate={{ x: ["-20%", "750%"] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: "linear" }}
                />
              </div>
              <div className="absolute -right-1 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-r-2 border-t-2 border-emerald-500/80" />
            </motion.div>

            {/* Columns */}
            <div
              className="grid items-center gap-6"
              style={{
                gridTemplateColumns: `repeat(${Math.max(sorted.length, 1)}, minmax(260px, 1fr))`,
              }}
            >
              {sorted.map((item, idx) => {
                const isEdu = item.type === "education";
                const placeTop = !isEdu;
                const isActive = idx === safeActiveIndex;
                const nodeYear = extractYear(item.startDate) ?? new Date().getFullYear();
                const techList = String(item.technologies ?? "")
                  .split(",")
                  .map((t: string) => t.trim())
                  .filter(Boolean)
                  .slice(0, 3);

                const card = (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, y: placeTop ? -44 : 44 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: false, amount: 0.15, margin: "-40px 0px -40px 0px" }}
                    transition={{ duration: 0.85, delay: idx * 0.14, ease: MODERN_EASE }}
                    onClick={() => {
                      setIsPaused(true);
                      setActiveIndex(idx);
                    }}
                    className={`group relative w-full min-w-0 overflow-hidden rounded-xl border p-4 text-left transition-all duration-300 ${
                      isActive
                        ? "border-emerald-500/60 bg-card shadow-[0_0_24px_-6px_rgba(16,185,129,0.4)]"
                        : "border-border/80 bg-card/80 hover:border-foreground/30 hover:bg-card"
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                          isActive
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                            : "border-border bg-muted/60 text-muted-foreground group-hover:text-foreground"
                        }`}
                      >
                        {isEdu ? <GraduationCap className="h-4 w-4" /> : <Briefcase className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-semibold text-foreground" title={item.role}>
                          {item.role}
                        </h3>
                        <p
                          className="mt-0.5 truncate text-xs text-muted-foreground"
                          title={`${item.organization} · ${formatYearSpan(item.startDate, item.endDate, item.isCurrent)}`}
                        >
                          {item.organization} · {formatYearSpan(item.startDate, item.endDate, item.isCurrent)}
                        </p>
                      </div>
                    </div>

                    {techList.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {techList.map(tech => (
                          <span
                            key={tech}
                            className="max-w-full truncate rounded-md border border-border/70 bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                          >
                            {tech}
                          </span>
                        ))}
                      </div>
                    )}
                  </motion.button>
                );

                return (
                  <div key={item.id} className="grid min-w-0 grid-rows-[168px_56px_168px] items-center">
                    {/* TOP SLOT */}
                    <div className="flex h-full w-full min-w-0 flex-col items-center justify-end pb-1">
                      {placeTop && (
                        <>
                          {card}
                          <div
                            className={`mt-1 h-7 w-px border-l border-dashed transition-colors ${
                              isActive ? "border-emerald-500" : "border-border"
                            }`}
                          />
                        </>
                      )}
                    </div>

                    {/* AXIS NODE + YEAR */}
                    <div className="relative flex flex-col items-center justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          setIsPaused(true);
                          setActiveIndex(idx);
                        }}
                        aria-label={`Select ${item.role}`}
                        className="relative flex h-6 w-6 items-center justify-center"
                      >
                        {isActive && (
                          <motion.span
                            className="absolute inset-0 rounded-full border border-emerald-500/80"
                            animate={{ scale: [1, 1.85], opacity: [0.85, 0] }}
                            transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
                          />
                        )}
                        <span
                          className={`relative z-10 rounded-full transition-all ${
                            isActive
                              ? "h-3.5 w-3.5 border-2 border-emerald-500 bg-background shadow-[0_0_12px_rgba(16,185,129,0.85)]"
                              : "h-2.5 w-2.5 bg-emerald-500/65 hover:scale-125"
                          }`}
                        />
                      </button>
                      <span
                        className={`mt-1.5 font-mono text-xs font-semibold transition-colors ${
                          isActive ? "text-emerald-500" : "text-muted-foreground"
                        }`}
                      >
                        {nodeYear}
                      </span>
                    </div>

                    {/* BOTTOM SLOT */}
                    <div className="flex h-full w-full min-w-0 flex-col items-center justify-start pt-1">
                      {!placeTop && (
                        <>
                          <div
                            className={`mb-1 h-7 w-px border-l border-dashed transition-colors ${
                              isActive ? "border-emerald-500" : "border-border"
                            }`}
                          />
                          {card}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* MOBILE COMPACT VERTICAL ROADMAP (< md) */}
        <div className="relative space-y-4 pl-8 before:absolute before:bottom-3 before:left-3 before:top-3 before:w-0.5 before:bg-gradient-to-b before:from-emerald-500/25 before:via-emerald-500/75 before:to-emerald-500/25 md:hidden">
          {sorted.map((item, idx) => {
            const isEdu = item.type === "education";
            const isActive = idx === safeActiveIndex;
            const nodeYear = extractYear(item.startDate) ?? new Date().getFullYear();
            const techList = String(item.technologies ?? "")
              .split(",")
              .map((t: string) => t.trim())
              .filter(Boolean)
              .slice(0, 3);

            return (
              <motion.button
                key={item.id}
                type="button"
                initial={{ opacity: 0, x: -56 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: false, amount: 0.15, margin: "-40px 0px -40px 0px" }}
                transition={{ duration: 0.85, delay: idx * 0.14, ease: MODERN_EASE }}
                onClick={() => {
                  setIsPaused(true);
                  setActiveIndex(idx);
                }}
                className={`relative block w-full overflow-hidden rounded-xl border p-4 text-left transition-all ${
                  isActive
                    ? "border-emerald-500/60 bg-card shadow-[0_0_22px_-6px_rgba(16,185,129,0.4)]"
                    : "border-border bg-card/80"
                }`}
              >
                <span className="absolute -left-[26px] top-5 flex h-4 w-4 items-center justify-center">
                  {isActive && (
                    <motion.span
                      className="absolute inset-0 rounded-full border border-emerald-500"
                      animate={{ scale: [1, 1.9], opacity: [0.8, 0] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
                    />
                  )}
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      isActive ? "bg-emerald-500" : "bg-emerald-500/55"
                    }`}
                  />
                </span>

                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground">
                    {isEdu ? <GraduationCap className="h-4 w-4" /> : <Briefcase className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-sm font-semibold text-foreground">{item.role}</h3>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-emerald-500">
                        {nodeYear}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {item.organization} · {formatYearSpan(item.startDate, item.endDate, item.isCurrent)}
                    </p>
                  </div>
                </div>

                {techList.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 pl-11">
                    {techList.map(tech => (
                      <span
                        key={tech}
                        className="rounded-md border border-border/70 bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
