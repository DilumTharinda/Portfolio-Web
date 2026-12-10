import { Moon, Sun } from "lucide-react";

export function ThemePillSwitch({
  theme,
  onToggle,
  className = "",
}: {
  theme: string;
  onToggle?: () => void;
  className?: string;
}) {
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      onClick={() => onToggle?.()}
      className={`admin-topbar-theme-pill relative inline-flex h-8 w-[54px] shrink-0 items-center rounded-full border border-border bg-card p-1 shadow-sm transition-colors hover:bg-accent ${className}`}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background shadow-xs transition-transform duration-200 ${
          isDark ? "translate-x-0" : "translate-x-[22px]"
        }`}
      />
      <span
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground transition-all ${
          isDark ? "right-2" : "left-2"
        }`}
      >
        {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
      </span>
    </button>
  );
}
