import { motion, useScroll, useSpring, useTransform } from "framer-motion";
import { Code2, Database, Globe, Layers } from "lucide-react";

export function FullStackParallaxBackground() {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 26,
    restDelta: 0.001,
  });

  // Layer 1: Top-Right Frontend UI card -> drifts left and down
  const y1 = useTransform(smoothProgress, [0, 1], [-20, 260]);
  const x1 = useTransform(smoothProgress, [0, 0.5, 1], [0, -140, 40]);
  const rot1 = useTransform(smoothProgress, [0, 1], [-8, 12]);

  // Layer 2: Mid-Left tRPC API card -> drifts right and up
  const y2 = useTransform(smoothProgress, [0, 1], [160, -180]);
  const x2 = useTransform(smoothProgress, [0, 0.5, 1], [-20, 150, -30]);
  const rot2 = useTransform(smoothProgress, [0, 1], [10, -14]);

  // Layer 3: Lower-Right Database card -> drifts up and left
  const y3 = useTransform(smoothProgress, [0, 1], [240, -140]);
  const x3 = useTransform(smoothProgress, [0, 0.5, 1], [30, -110, 20]);
  const rot3 = useTransform(smoothProgress, [0, 1], [-6, 10]);

  // Layer 4: Subtle Edge CDN node -> gentle diagonal glide
  const y4 = useTransform(smoothProgress, [0, 1], [-60, 220]);
  const x4 = useTransform(smoothProgress, [0, 0.5, 1], [-40, 90, -20]);
  const rot4 = useTransform(smoothProgress, [0, 1], [6, -10]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      style={{ perspective: "1200px" }}
    >
      {/* Soft ambient indigo/violet depth glow */}
      <div className="absolute -right-24 top-20 h-96 w-96 rounded-full bg-indigo-500/8 blur-[120px] dark:bg-indigo-500/12" />
      <div className="absolute -left-24 bottom-24 h-96 w-96 rounded-full bg-violet-500/8 blur-[120px] dark:bg-violet-500/10" />

      {/* Floating Card 1: Frontend Layer */}
      <motion.div
        style={{ y: y1, x: x1, rotateZ: rot1 }}
        className="absolute right-[6%] top-[14%] hidden w-60 rounded-2xl border border-indigo-500/20 bg-card/35 p-4 font-mono text-[11px] text-muted-foreground/80 shadow-xl backdrop-blur-md md:block dark:bg-card/25"
      >
        <div className="flex items-center gap-2 text-indigo-500 dark:text-indigo-400">
          <Code2 className="h-4 w-4" />
          <span className="font-semibold">CLIENT // REACT 19</span>
        </div>
        <div className="mt-2.5 space-y-1 text-[10px] opacity-75">
          <p>&lt;Suspense fallback=&#123;...&#125;&gt;</p>
          <p className="pl-3">TailwindCSS v4 · Framer</p>
          <p>&lt;/Suspense&gt;</p>
        </div>
      </motion.div>

      {/* Floating Card 2: API Layer */}
      <motion.div
        style={{ y: y2, x: x2, rotateZ: rot2 }}
        className="absolute left-[4%] top-[42%] hidden w-64 rounded-2xl border border-violet-500/20 bg-card/35 p-4 font-mono text-[11px] text-muted-foreground/80 shadow-xl backdrop-blur-md lg:block dark:bg-card/25"
      >
        <div className="flex items-center gap-2 text-violet-500 dark:text-violet-400">
          <Layers className="h-4 w-4" />
          <span className="font-semibold">API // tRPC v11 + ZOD</span>
        </div>
        <div className="mt-2.5 space-y-1 text-[10px] opacity-75">
          <p>POST /trpc/portfolio.query</p>
          <p className="text-emerald-500">200 OK · End-to-End Typed</p>
        </div>
      </motion.div>

      {/* Floating Card 3: Database Layer */}
      <motion.div
        style={{ y: y3, x: x3, rotateZ: rot3 }}
        className="absolute bottom-[16%] right-[8%] hidden w-60 rounded-2xl border border-indigo-500/20 bg-card/35 p-4 font-mono text-[11px] text-muted-foreground/80 shadow-xl backdrop-blur-md md:block dark:bg-card/25"
      >
        <div className="flex items-center gap-2 text-indigo-500 dark:text-indigo-400">
          <Database className="h-4 w-4" />
          <span className="font-semibold">DATA // POSTGRESQL</span>
        </div>
        <div className="mt-2.5 space-y-1 text-[10px] opacity-75">
          <p>Drizzle ORM · Pooled TLS</p>
          <p>p95 latency: 11.4ms</p>
        </div>
      </motion.div>

      {/* Floating Card 4: Edge Network Layer */}
      <motion.div
        style={{ y: y4, x: x4, rotateZ: rot4 }}
        className="absolute left-[10%] top-[18%] hidden w-52 rounded-2xl border border-border/50 bg-card/30 p-3.5 font-mono text-[10px] text-muted-foreground/75 shadow-lg backdrop-blur-md xl:block dark:bg-card/20"
      >
        <div className="flex items-center gap-2 text-emerald-500">
          <Globe className="h-3.5 w-3.5" />
          <span className="font-semibold">EDGE // HTTPS</span>
        </div>
        <p className="mt-1.5 opacity-75">HTTP/3 · Zero-Cold-Start</p>
      </motion.div>
    </div>
  );
}
