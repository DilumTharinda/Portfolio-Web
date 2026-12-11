import { Moon, Sun } from "lucide-react";

export function ThemePillSwitch({
  theme,
  onToggle,
  size = "default",
  className = "",
}: {
  theme: string;
  onToggle?: () => void;
  size?: "default" | "compact";
  className?: string;
}) {
  const isDark = theme === "dark";
  const isCompact = size === "compact";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      onClick={() => onToggle?.()}
      className={`admin-topbar-theme-pill relative inline-flex shrink-0 items-center rounded-full border border-border bg-card shadow-sm transition-colors hover:bg-accent ${
        isCompact ? "h-7 w-[46px] p-[3px]" : "h-8 w-[54px] p-1"
      } ${className}`}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <span
        className={`flex items-center justify-center rounded-full bg-foreground text-background shadow-xs transition-transform duration-200 ${
          isCompact
            ? `h-5 w-5 ${isDark ? "translate-x-0" : "translate-x-[18px]"}`
            : `h-6 w-6 ${isDark ? "translate-x-0" : "translate-x-[22px]"}`
        }`}
      />
      <span
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground transition-all ${
          isCompact
            ? isDark
              ? "right-1.5"
              : "left-1.5"
            : isDark
              ? "right-2"
              : "left-2"
        }`}
      >
        {isDark ? (
          <Sun className={isCompact ? "h-3 w-3" : "h-3.5 w-3.5"} />
        ) : (
          <Moon className={isCompact ? "h-3 w-3" : "h-3.5 w-3.5"} />
        )}
      </span>
    </button>
  );
}
