import { useState, useEffect } from "react";
import { useTheme } from "@/contexts/ThemeContext";
import { trpc } from "@/lib/trpc";
import { getSafeHref } from "@/lib/safeUrl";
import { Menu, X } from "lucide-react";
import { ThemePillSwitch } from "./ThemePillSwitch";
import type { Profile } from "@/types/profile";

function getInitials(name?: string | null) {
  if (!name?.trim()) return "PO";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function GitHubIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

function LinkedInIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

function YouTubeIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}

const NAV_LINKS = [
  { href: "#about", label: "About" },
  { href: "#experience", label: "Milestones" },
  { href: "#projects", label: "Projects" },
  { href: "#certificates", label: "Certificates" },
  { href: "#blog", label: "Insights" },
  { href: "#contact", label: "Contact" },
] as const;

interface NavbarProps {
  profile?: Profile;
  isLoading?: boolean;
}

export function Navbar({ profile: propProfile, isLoading: propLoading }: NavbarProps = {}) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const profileQuery = trpc.portfolio.getProfile.useQuery(undefined, {
    enabled: propProfile === undefined && propLoading === undefined,
  });

  const typedProfile = (propProfile ?? profileQuery.data) as Profile | undefined;
  const isLoading = propLoading ?? (propProfile === undefined && profileQuery.isLoading);

  const safeGithub = getSafeHref(typedProfile?.githubUrl);
  const safeLinkedin = getSafeHref(typedProfile?.linkedinUrl);
  const safeYoutube = getSafeHref(typedProfile?.twitterUrl);

  const socialLinks = [
    safeGithub
      ? {
          key: "github",
          label: "GitHub",
          href: safeGithub,
          icon: <GitHubIcon className="h-4 w-4" />,
          colorClass: "text-zinc-900 dark:text-zinc-100 hover:border-zinc-400 dark:hover:border-zinc-500",
        }
      : null,
    safeLinkedin
      ? {
          key: "linkedin",
          label: "LinkedIn",
          href: safeLinkedin,
          icon: <LinkedInIcon className="h-4 w-4" />,
          colorClass: "text-[#0A66C2] hover:border-[#0A66C2]/50",
        }
      : null,
    safeYoutube
      ? {
          key: "youtube",
          label: "YouTube",
          href: safeYoutube,
          icon: <YouTubeIcon className="h-4 w-4" />,
          colorClass: "text-[#FF0000] hover:border-[#FF0000]/50",
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  useEffect(() => {
    const handleScroll = () => {
      const next = window.scrollY > 20;
      setScrolled(prev => (prev === next ? prev : next));
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header
      className={`fixed left-0 right-0 top-0 z-50 transition-all duration-300 ${
        scrolled || mobileMenuOpen
          ? "border-b border-border/80 bg-background/90 py-2.5 shadow-sm backdrop-blur-xl"
          : "bg-transparent py-4"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand / Profile Avatar & Name */}
        <a href="/" className="group flex min-w-0 items-center gap-2.5 sm:gap-3">
          {!isLoading &&
            (typedProfile?.avatarUrl ? (
              <img
                src={typedProfile.avatarUrl}
                alt={typedProfile.name || "Portfolio owner"}
                width={38}
                height={38}
                decoding="async"
                className="h-9 w-9 shrink-0 rounded-full border border-border object-cover shadow-sm transition-transform group-hover:scale-105 sm:h-10 sm:w-10"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-xs font-bold text-primary-foreground shadow-sm transition-transform group-hover:scale-105 sm:h-10 sm:w-10 sm:text-sm">
                {getInitials(typedProfile?.name)}
              </div>
            ))}
          <div className="flex min-w-0 flex-col">
            <span
              className={`truncate font-serif text-base font-bold leading-tight tracking-tight sm:text-lg ${
                isLoading ? "opacity-0" : "opacity-100 transition-opacity"
              }`}
            >
              {typedProfile?.name || "Portfolio"}
            </span>
            <span
              className={`hidden max-w-[180px] truncate font-mono text-[11px] tracking-wider text-muted-foreground sm:block lg:max-w-[240px] ${
                isLoading ? "opacity-0" : "opacity-100 transition-opacity"
              }`}
            >
              {typedProfile?.title || "Software Engineer"}
            </span>
          </div>
        </a>

        {/* Desktop Centered Pill Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 rounded-full border border-border/70 bg-card/70 px-1.5 py-1 text-xs font-medium text-muted-foreground shadow-xs backdrop-blur-md md:flex lg:text-[13px]"
        >
          {NAV_LINKS.map(link => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-full px-3 py-1.5 transition-colors hover:bg-muted/80 hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Right Side Actions */}
        <div className="flex shrink-0 items-center gap-2">
          {/* Desktop Social Icon Buttons */}
          {socialLinks.length > 0 && (
            <div className="hidden items-center gap-1.5 lg:flex">
              {socialLinks.map(social => (
                <a
                  key={social.key}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  title={social.label}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/70 bg-card/80 transition-all duration-200 hover:-translate-y-0.5 hover:bg-muted ${social.colorClass}`}
                >
                  {social.icon}
                </a>
              ))}
              <span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />
            </div>
          )}

          {/* Theme Toggle */}
          <ThemePillSwitch theme={theme} onToggle={toggleTheme} />

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/80 bg-card/80 text-foreground transition-colors hover:bg-muted md:hidden"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(prev => !prev)}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="absolute left-0 right-0 top-full border-b border-border bg-background/95 px-4 pb-5 pt-3 shadow-xl backdrop-blur-xl animate-in fade-in slide-in-from-top-2 md:hidden"
        >
          <div className="grid grid-cols-2 gap-1.5">
            {NAV_LINKS.map(link => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg border border-transparent px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-border hover:bg-muted/70"
              >
                {link.label}
              </a>
            ))}
          </div>

          {socialLinks.length > 0 && (
            <div className="mt-4 border-t border-border/80 pt-3.5">
              <p className="mb-2.5 px-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                Connect
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {socialLinks.map(social => (
                  <a
                    key={social.key}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`inline-flex flex-1 min-w-[96px] items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium shadow-xs transition-colors hover:bg-muted ${social.colorClass}`}
                  >
                    {social.icon}
                    <span className="text-foreground">{social.label}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
