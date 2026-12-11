import { useState, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "@/contexts/ThemeContext";
import { trpc } from "@/lib/trpc";
import { getSafeHref } from "@/lib/safeUrl";
import { Menu, Moon, Sun, X } from "lucide-react";
import type { Profile } from "@/types/profile";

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
  const [activeSection, setActiveSection] = useState<string>("");
  const { theme, toggleTheme } = useTheme();
  const profileQuery = trpc.portfolio.getProfile.useQuery(undefined, {
    enabled: propProfile === undefined && propLoading === undefined,
  });

  const typedProfile = (propProfile ?? profileQuery.data) as Profile | undefined;
  const isLoading = propLoading ?? (propProfile === undefined && profileQuery.isLoading);

  const safeGithub = getSafeHref(typedProfile?.githubUrl);
  const safeLinkedin = getSafeHref(typedProfile?.linkedinUrl);
  const safeYoutube = getSafeHref(typedProfile?.twitterUrl);

  const shortSubtitle = typedProfile?.title
    ? typedProfile.title.split("|")[0]?.trim() || typedProfile.title
    : "DevOps & Full-Stack";

  const socialLinks = [
    safeGithub
      ? {
          key: "github",
          label: "GitHub",
          href: safeGithub,
          icon: <GitHubIcon className="h-[19px] w-[19px]" />,
          hoverClass: "hover:text-foreground",
        }
      : null,
    safeLinkedin
      ? {
          key: "linkedin",
          label: "LinkedIn",
          href: safeLinkedin,
          icon: <LinkedInIcon className="h-[18px] w-[18px]" />,
          hoverClass: "hover:text-[#0A66C2]",
        }
      : null,
    safeYoutube
      ? {
          key: "youtube",
          label: "YouTube",
          href: safeYoutube,
          icon: <YouTubeIcon className="h-[20px] w-[20px]" />,
          hoverClass: "hover:text-[#FF0000]",
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  useEffect(() => {
    const handleScroll = () => {
      const next = window.scrollY > 12;
      setScrolled(prev => (prev === next ? prev : next));
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const ids = NAV_LINKS.map(link => link.href.slice(1));
    const elements = ids
      .map(id => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(`#${entry.target.id}`);
          }
        }
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: 0 }
    );
    elements.forEach(el => observer.observe(el));
    return () => observer.disconnect();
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
      className={`fixed left-0 right-0 top-0 z-50 border-b transition-all duration-300 ${
        scrolled || mobileMenuOpen
          ? "border-border/80 bg-background/90 py-3 shadow-sm backdrop-blur-xl"
          : "border-border/40 bg-background/60 py-3.5 backdrop-blur-md"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
        {/* Left: Clean Brand Title + Status Dot + Subtitle */}
        <a href="/" className="group flex min-w-0 shrink-0 flex-col">
          <div className="flex items-center gap-2">
            <span
              className={`truncate text-base font-bold tracking-tight text-foreground sm:text-[17px] ${
                isLoading ? "opacity-0" : "opacity-100 transition-opacity"
              }`}
            >
              {typedProfile?.name || "Portfolio"}
            </span>
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 animate-pulse"
            />
          </div>
          <span
            className={`max-w-[155px] truncate font-mono text-xs text-muted-foreground sm:max-w-[200px] lg:max-w-[240px] ${
              isLoading ? "opacity-0" : "opacity-100 transition-opacity"
            }`}
          >
            {shortSubtitle}
          </span>
        </a>

        {/* Center: Clean Horizontal Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-4 text-[13px] font-medium text-muted-foreground md:flex lg:gap-6 lg:text-sm xl:gap-8 xl:text-[15px]"
        >
          {NAV_LINKS.map(link => {
            const isActive = activeSection === link.href;
            return (
              <a
                key={link.href}
                href={link.href}
                className={`transition-colors hover:text-foreground ${
                  isActive ? "font-semibold text-foreground" : ""
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        {/* Right: SYS_OK + Social Icons + Theme Toggle + Mobile Menu */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5 lg:gap-3">
          <span className="hidden font-mono text-xs tracking-wider text-muted-foreground/85 xl:inline-block">
            SYS_OK
          </span>

          {socialLinks.length > 0 && (
            <div className="hidden items-center gap-0.5 md:flex lg:gap-1.5">
              {socialLinks.map(social => (
                <a
                  key={social.key}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  title={social.label}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-all duration-200 hover:-translate-y-0.5 hover:bg-muted/70 ${social.hoverClass}`}
                >
                  {social.icon}
                </a>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => toggleTheme?.()}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-all duration-200 hover:-translate-y-0.5 hover:bg-muted/70 ${
              theme === "dark" ? "hover:text-amber-400" : "hover:text-foreground"
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              {theme === "dark" ? (
                <motion.span
                  key="sun"
                  initial={{ rotate: -70, scale: 0.55, opacity: 0 }}
                  animate={{ rotate: 0, scale: 1, opacity: 1 }}
                  exit={{ rotate: 70, scale: 0.55, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-flex items-center justify-center"
                >
                  <Sun className="h-[19px] w-[19px] fill-current" />
                </motion.span>
              ) : (
                <motion.span
                  key="moon"
                  initial={{ rotate: 70, scale: 0.55, opacity: 0 }}
                  animate={{ rotate: 0, scale: 1, opacity: 1 }}
                  exit={{ rotate: -70, scale: 0.55, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-flex items-center justify-center"
                >
                  <Moon className="h-[19px] w-[19px] fill-current" />
                </motion.span>
              )}
            </AnimatePresence>
          </button>

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border/80 bg-card/80 text-foreground transition-colors hover:bg-muted md:hidden"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(prev => !prev)}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Menu with Navigation & Social Links */}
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
              <div className="mb-2.5 flex items-center justify-between px-1">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Connect
                </p>
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-emerald-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  SYS_OK
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {socialLinks.map(social => (
                  <a
                    key={social.key}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`inline-flex min-w-[96px] flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-muted-foreground shadow-xs transition-colors hover:bg-muted ${social.hoverClass}`}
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
