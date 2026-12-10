interface AdminLoadingStateProps {
  variant?: "section" | "table" | "list" | "grid" | "chart";
  label?: string;
  rows?: number;
  className?: string;
}

function AnimatedDots() {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      <span className="admin-loading-dot" style={{ animationDelay: "0ms" }} />
      <span className="admin-loading-dot" style={{ animationDelay: "180ms" }} />
      <span className="admin-loading-dot" style={{ animationDelay: "360ms" }} />
    </span>
  );
}

export function AdminLoadingState({
  variant = "table",
  label,
  rows,
  className = "",
}: AdminLoadingStateProps) {
  if (variant === "section") {
    const rowCount = rows ?? 5;
    return (
      <div
        className={`backup-page space-y-5 ${className}`}
        role="status"
        aria-live="polite"
        aria-label={label ? `Loading ${label}` : "Loading section"}
      >
        {/* Top banner skeleton with sliding monochrome progress rail */}
        <div className="backup-panel overflow-hidden">
          <div className="admin-loading-rail" />
          <div className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3.5">
              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--backup-line)] bg-[var(--backup-soft)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--backup-text)] opacity-80 animate-ping" />
                <span className="absolute h-2 w-2 rounded-full bg-[var(--backup-text)]" />
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[0.76rem] font-medium text-[var(--backup-muted)]">
                  <span>{label ? `Loading ${label}` : "Loading workspace"}</span>
                  <AnimatedDots />
                </div>
                <div className="admin-shimmer h-3.5 w-48 max-w-[55vw] rounded-md" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="admin-shimmer h-8 w-24 rounded-lg" />
              <div className="admin-shimmer hidden h-8 w-28 rounded-lg sm:block" />
            </div>
          </div>
        </div>

        {/* Stat cards shimmer */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="backup-panel space-y-2.5 p-4">
              <div className="flex items-center justify-between">
                <div className="admin-shimmer h-3 w-20 rounded" />
                <div className="admin-shimmer h-7 w-7 rounded-lg" />
              </div>
              <div className="admin-shimmer h-6 w-14 rounded-md" />
              <div className="admin-shimmer h-2.5 w-24 rounded" />
            </div>
          ))}
        </div>

        {/* Main table/content shimmer */}
        <div className="backup-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--backup-line)] px-4 py-3">
            <div className="admin-shimmer h-8 w-56 max-w-full rounded-lg" />
            <div className="flex items-center gap-2">
              <div className="admin-shimmer h-8 w-24 rounded-lg" />
              <div className="admin-shimmer h-8 w-20 rounded-lg" />
            </div>
          </div>
          <div className="divide-y divide-[var(--backup-line)]">
            {Array.from({ length: rowCount }, (_, i) => (
              <div key={i} className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="admin-shimmer h-9 w-9 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div
                      className="admin-shimmer h-3.5 rounded"
                      style={{ width: `${55 + ((i * 17) % 30)}%` }}
                    />
                    <div
                      className="admin-shimmer h-2.5 rounded"
                      style={{ width: `${32 + ((i * 13) % 28)}%` }}
                    />
                  </div>
                </div>
                <div className="hidden items-center gap-2 sm:flex">
                  <div className="admin-shimmer h-6 w-16 rounded-full" />
                  <div className="admin-shimmer h-7 w-7 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (variant === "list") {
    const rowCount = rows ?? 4;
    return (
      <div
        className={`space-y-2 py-1 ${className}`}
        role="status"
        aria-live="polite"
        aria-label={label ? `Loading ${label}` : "Loading items"}
      >
        <div className="admin-loading-rail mb-2 rounded-full" />
        {Array.from({ length: rowCount }, (_, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-3 rounded-lg border border-[var(--backup-line,var(--border))] bg-[var(--backup-soft,var(--muted))]/40 px-3 py-2"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="admin-shimmer h-4 w-4 shrink-0 rounded" />
              <div
                className="admin-shimmer h-3 rounded"
                style={{ width: `${42 + ((i * 19) % 38)}%` }}
              />
            </div>
            <div className="admin-shimmer h-6 w-14 shrink-0 rounded-md" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "grid") {
    const itemCount = rows ?? 6;
    return (
      <div
        className={`space-y-3 py-1 ${className}`}
        role="status"
        aria-live="polite"
        aria-label={label ? `Loading ${label}` : "Loading details"}
      >
        <div className="admin-loading-rail rounded-full" />
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: itemCount }, (_, i) => (
            <div
              key={i}
              className="space-y-2 rounded-xl border border-[var(--backup-line,var(--border))] bg-[var(--backup-soft,var(--muted))]/40 p-3.5"
            >
              <div className="admin-shimmer h-2.5 w-24 rounded" />
              <div
                className="admin-shimmer h-3.5 rounded"
                style={{ width: `${58 + ((i * 15) % 32)}%` }}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === "chart") {
    const barHeights = [36, 62, 48, 84, 54, 72, 44, 66, 52];
    return (
      <div
        className={`flex h-full min-h-[210px] w-full flex-col justify-between rounded-xl border border-border/60 bg-muted/20 p-4 ${className}`}
        role="status"
        aria-live="polite"
        aria-label={label || "Loading analytics"}
      >
        <div className="space-y-2.5">
          <div className="admin-loading-rail rounded-full" />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{label || "Loading analytics"}</span>
              <AnimatedDots />
            </div>
            <div className="admin-shimmer h-4 w-12 rounded" />
          </div>
        </div>
        <div className="flex h-32 items-end justify-between gap-2 pt-4">
          {barHeights.map((height, idx) => (
            <div
              key={idx}
              className="admin-loading-bar-col admin-shimmer flex-1 rounded-t-md"
              style={{
                height: `${height}%`,
                animationDelay: `${idx * 110}ms`,
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  // Default: "table"
  const rowCount = rows ?? 5;
  return (
    <div
      className={`overflow-hidden ${className}`}
      role="status"
      aria-live="polite"
      aria-label={label ? `Loading ${label}` : "Loading data"}
    >
      <div className="admin-loading-rail" />
      <div className="flex items-center justify-between border-b border-[var(--backup-line,var(--border))] px-4 py-2.5">
        <div className="flex items-center gap-2 text-[0.75rem] font-medium text-[var(--backup-muted,var(--muted-foreground))]">
          <span>{label ? `Loading ${label}` : "Loading records"}</span>
          <AnimatedDots />
        </div>
        <div className="admin-shimmer h-3 w-16 rounded" />
      </div>
      <div className="divide-y divide-[var(--backup-line,var(--border))]">
        {Array.from({ length: rowCount }, (_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="admin-shimmer h-8 w-8 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <div
                  className="admin-shimmer h-3.5 rounded"
                  style={{ width: `${50 + ((i * 19) % 35)}%` }}
                />
                <div
                  className="admin-shimmer h-2.5 rounded"
                  style={{ width: `${30 + ((i * 13) % 30)}%` }}
                />
              </div>
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <div className="admin-shimmer h-5 w-16 rounded-full" />
              <div className="admin-shimmer h-7 w-14 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
