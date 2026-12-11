import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { getSafeHref } from "@/lib/safeUrl";
import type { Profile } from "@/types/profile";
import { ArrowRight, Download, Mail, User } from "lucide-react";

interface IoTHeroProps {
  profile: Profile | undefined;
  counts?: {
    projects: number;
    insights: number;
    certificates: number;
    milestones: number;
  };
}

export function IoTHero({ profile }: IoTHeroProps) {
  const safeCvUrl = getSafeHref(profile?.cvUrl);

  return (
    <section className="relative overflow-x-clip pb-10 pt-24 md:pb-12 md:pt-26 lg:pt-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10 xl:gap-12">
          {/* LEFT COLUMN: Square Portrait, Executive Headline, Bio, CTAs */}
          <div className="flex lg:col-span-6">
            <div className="flex w-full flex-col justify-center gap-5 text-left sm:gap-6 lg:min-h-[480px]">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-row items-center gap-3.5 sm:gap-5 lg:items-start xl:gap-6"
              >
                <div className="relative shrink-0">
                  {profile?.avatarUrl?.trim() ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.name || "Portfolio owner"}
                      fetchPriority="high"
                      decoding="async"
                      className="h-24 w-24 rounded-xl border-2 border-emerald-500/40 bg-white object-cover shadow-xl sm:h-44 sm:w-44 sm:rounded-2xl lg:h-36 lg:w-36 xl:h-48 xl:w-48"
                    />
                  ) : (
                    <div
                      aria-label={profile?.name || "Profile placeholder"}
                      className="flex h-24 w-24 items-center justify-center rounded-xl border-2 border-emerald-500/40 bg-muted/70 text-muted-foreground/70 shadow-xl sm:h-44 sm:w-44 sm:rounded-2xl lg:h-36 lg:w-36 xl:h-48 xl:w-48"
                    >
                      <User className="h-11 w-11 sm:h-20 sm:w-20 lg:h-16 lg:w-16 xl:h-20 xl:w-20" strokeWidth={1.5} />
                    </div>
                  )}
                </div>

                <h1 className="min-w-0 flex-1 text-[1.25rem] font-bold leading-[1.18] tracking-tight text-foreground sm:text-3xl sm:leading-[1.12] md:text-4xl lg:text-[1.85rem] xl:text-[2.45rem] 2xl:text-[2.75rem]">
                  {profile?.title || "Embedded Systems & IoT Architect"}
                </h1>
              </motion.div>

              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="text-[14px] leading-[1.65] text-muted-foreground sm:text-base sm:leading-[1.72] lg:text-[15px] lg:leading-[1.68] xl:text-[1.06rem] xl:leading-[1.72]"
              >
                {profile?.bio}
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-wrap items-center justify-start gap-2.5 sm:gap-3"
              >
                <Button
                  size="lg"
                  asChild
                  className="h-11 gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-emerald-500"
                >
                  <a href="#projects">
                    <span>Explore Projects</span>
                    <ArrowRight className="h-4 w-4" />
                  </a>
                </Button>

                {safeCvUrl ? (
                  <Button
                    size="lg"
                    variant="outline"
                    asChild
                    className="h-11 gap-2 rounded-lg border-emerald-500/35 bg-card/80 px-5 text-sm font-medium text-foreground transition-all hover:-translate-y-0.5 hover:border-emerald-500/60 hover:bg-emerald-500/10"
                  >
                    <a href={safeCvUrl} target="_blank" rel="noopener noreferrer">
                      <Download className="h-4 w-4" />
                      <span>Download CV</span>
                    </a>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    variant="outline"
                    asChild
                    className="h-11 gap-2 rounded-lg border-emerald-500/35 bg-card/80 px-5 text-sm font-medium text-foreground transition-all hover:-translate-y-0.5 hover:border-emerald-500/60 hover:bg-emerald-500/10"
                  >
                    <a href="#contact">
                      <Mail className="h-4 w-4" />
                      <span>Contact Me</span>
                    </a>
                  </Button>
                )}
              </motion.div>
            </div>
          </div>

          {/* RIGHT COLUMN: Open Showcase Stage for the Upright Front-Facing 3D ESP32-S3 Model (Desktop) */}
          <div
            data-iot-hero-stage="true"
            aria-hidden="true"
            className="pointer-events-none relative hidden items-center justify-center lg:col-span-6 lg:flex lg:min-h-[480px]"
          >
            {/* Subtle radial spotlight behind the 3D ESP32 board */}
            <div className="absolute inset-8 rounded-full bg-emerald-500/10 blur-[90px] dark:bg-emerald-500/15" />
          </div>
        </div>
      </div>
    </section>
  );
}
