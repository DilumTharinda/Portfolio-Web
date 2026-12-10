import { useState, useEffect } from "react";
import { useTheme } from "@/contexts/ThemeContext";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { getSafeHref } from "@/lib/safeUrl";
import { Menu, X, Github, Linkedin, Youtube } from "lucide-react";
import { ThemePillSwitch } from "./ThemePillSwitch";
import type { Profile } from "@/types/profile";

function getInitials(name?: string | null) {
  if (!name?.trim()) return "PO";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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

  useEffect(() => {
    const handleScroll = () => {
      const next = window.scrollY > 20;
      setScrolled(prev => (prev === next ? prev : next));
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      className={`fixed left-0 right-0 top-0 z-50 transition-all duration-300 ${
        scrolled
          ? "border-b border-border bg-background/85 py-3 shadow-sm backdrop-blur-md"
          : "bg-transparent py-5"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6">
        {/* Brand / Profile Avatar & Name */}
        <a href="/" className="group flex items-center gap-3">
          {!isLoading &&
            (typedProfile?.avatarUrl ? (
              <img
                src={typedProfile.avatarUrl}
                alt={typedProfile.name || "Portfolio owner"}
                width={40}
                height={40}
                decoding="async"
                className="h-10 w-10 rounded-full border-2 border-primary/50 object-cover shadow-sm transition-colors group-hover:border-primary"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary font-mono text-sm font-bold text-primary-foreground shadow-sm transition-transform group-hover:scale-105">
                {getInitials(typedProfile?.name)}
              </div>
            ))}
          <div className="flex flex-col">
            <span
              className={`block font-serif text-lg font-bold leading-none tracking-tight ${
                isLoading ? "opacity-0" : "opacity-100 transition-opacity"
              }`}
            >
              {typedProfile?.name || "Portfolio"}
            </span>
            <span
              className={`mt-0.5 block max-w-[200px] truncate font-mono text-xs tracking-wider text-muted-foreground sm:max-w-xs ${
                isLoading ? "opacity-0" : "opacity-100 transition-opacity"
              }`}
            >
              {typedProfile?.title || "Software Engineer"}
            </span>
          </div>
        </a>

        {/* Desktop Navigation Links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-8 text-sm font-medium text-muted-foreground md:flex">
          <a href="#about" className="transition-colors hover:text-foreground">About</a>
          <a href="#experience" className="transition-colors hover:text-foreground">Milestones</a>
          <a href="#projects" className="transition-colors hover:text-foreground">Projects</a>
          <a href="#certificates" className="transition-colors hover:text-foreground">Certificates</a>
          <a href="#blog" className="transition-colors hover:text-foreground">Insights</a>
          <a href="#contact" className="transition-colors hover:text-foreground">Contact</a>
        </nav>

        {/* Right side actions */}
        <div className="flex items-center gap-3">
          {safeGithub && (
            <a
              href={safeGithub}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub profile"
              className="hidden rounded-lg p-2 transition-colors hover:bg-muted lg:flex"
            >
              <Github className="h-5 w-5 text-[#181717] dark:text-white" />
            </a>
          )}
          {safeLinkedin && (
            <a
              href={safeLinkedin}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn profile"
              className="hidden rounded-lg p-2 transition-colors hover:bg-muted lg:flex"
            >
              <Linkedin className="h-5 w-5 text-[#0A66C2]" />
            </a>
          )}
          {safeYoutube && (
            <a
              href={safeYoutube}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="YouTube channel"
              className="hidden rounded-lg p-2 transition-colors hover:bg-muted lg:flex"
            >
              <Youtube className="h-5 w-5 text-[#FF0000]" />
            </a>
          )}

          {/* Theme Toggle */}
          <ThemePillSwitch theme={theme} onToggle={toggleTheme} />

          {/* Mobile menu trigger */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(prev => !prev)}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="absolute left-0 right-0 top-full flex flex-col gap-4 border-b border-border bg-background/95 px-6 py-6 shadow-lg backdrop-blur-xl animate-in fade-in slide-in-from-top-2 md:hidden"
        >
          <a href="#about" onClick={() => setMobileMenuOpen(false)} className="border-b border-border/50 py-2 font-medium text-foreground">About</a>
          <a href="#experience" onClick={() => setMobileMenuOpen(false)} className="border-b border-border/50 py-2 font-medium text-foreground">Milestones</a>
          <a href="#projects" onClick={() => setMobileMenuOpen(false)} className="border-b border-border/50 py-2 font-medium text-foreground">Projects</a>
          <a href="#certificates" onClick={() => setMobileMenuOpen(false)} className="border-b border-border/50 py-2 font-medium text-foreground">Certificates</a>
          <a href="#blog" onClick={() => setMobileMenuOpen(false)} className="border-b border-border/50 py-2 font-medium text-foreground">Insights</a>
          <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="border-b border-border/50 py-2 font-medium text-foreground">Contact</a>
        </nav>
      )}
    </header>
  );
}
