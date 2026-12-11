import { motion } from "framer-motion";
import { MODERN_EASE } from "@/components/motion/ScrollReveal";
import type { Profile } from "@/types/profile";

export function PortfolioFooter({ profile }: { profile: Profile | undefined }) {
  const ownerName = profile?.name?.trim() || "Portfolio Owner";

  return (
    <footer className="overflow-x-clip border-t border-border bg-card/50 py-8">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: false, amount: 0.05 }}
        transition={{ duration: 0.65, ease: MODERN_EASE }}
        className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-6 font-mono text-xs text-muted-foreground md:flex-row"
      >
        <div>
          &copy; {new Date().getFullYear()} {ownerName}. All rights reserved.
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center justify-center gap-6">
          <a href="#about" className="transition-colors hover:text-foreground">About</a>
          <a href="#experience" className="transition-colors hover:text-foreground">Milestones</a>
          <a href="#projects" className="transition-colors hover:text-foreground">Projects</a>
          <a href="#certificates" className="transition-colors hover:text-foreground">Certificates</a>
          <a href="#blog" className="transition-colors hover:text-foreground">Insights</a>
          <a href="#contact" className="transition-colors hover:text-foreground">Contact</a>
        </nav>
      </motion.div>
    </footer>
  );
}
