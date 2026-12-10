import { motion } from "framer-motion";
import { ArrowRight, Cloud, Code2, Cpu, FileText, Layers, Radio, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSafeHref } from "@/lib/safeUrl";
import type { Profile } from "@/types/profile";

interface AboutSectionProps {
  profile: Profile | undefined;
  activeTheme: string;
}

export function AboutSection({ profile, activeTheme }: AboutSectionProps) {
  const safeCvUrl = getSafeHref(profile?.cvUrl);

  return (
    <motion.section
      id="about"
      className="relative overflow-hidden border-t border-border bg-card/40 py-20"
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.7 }}
    >
      {/* Domain Vector Watermarks */}
      <div className="pointer-events-none absolute right-[-5%] top-[10%] opacity-5" aria-hidden="true">
        {activeTheme === "devops" && <Terminal className="h-96 w-96" />}
        {activeTheme === "iot" && <Radio className="h-96 w-96" />}
        {activeTheme === "fullstack" && <Layers className="h-96 w-96" />}
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-6">
        <div className="mx-auto mb-16 max-w-3xl space-y-4 text-center">
          <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Professional Profile
          </span>
          <h2 className="font-serif text-3xl font-bold md:text-4xl">Engineering at Scale</h2>
          <p className="text-muted-foreground">
            {profile?.bio ||
              "Bridging low-level hardware telemetry with cloud-native reliability and polished user experiences."}
          </p>
          {safeCvUrl && (
            <div className="flex justify-center pt-8">
              <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
                <Button
                  variant="default"
                  className="group gap-2 rounded-full px-6 py-5 font-mono text-xs shadow-lg shadow-primary/20 transition-all duration-300 hover:shadow-primary/40"
                  asChild
                >
                  <a href={safeCvUrl} target="_blank" rel="noopener noreferrer">
                    <FileText className="h-4 w-4 transition-transform group-hover:-translate-y-0.5" />
                    Download Professional CV
                    <ArrowRight className="h-3 w-3 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                  </a>
                </Button>
              </motion.div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div className="space-y-3 rounded-xl border border-border bg-card p-6 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-blue-500/10 font-bold text-blue-600 dark:text-blue-400">
              <Cloud className="h-6 w-6" />
            </div>
            <h3 className="font-serif text-xl font-bold">Cloud &amp; DevOps</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Automating multi-cloud infrastructure with Terraform, Kubernetes (EKS/GKE), Istio service mesh, ArgoCD GitOps, and robust observability (Prometheus/Grafana).
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-card p-6 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-500/10 font-bold text-emerald-600 dark:text-emerald-400">
              <Cpu className="h-6 w-6" />
            </div>
            <h3 className="font-serif text-xl font-bold">IoT &amp; Edge Systems</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Building resilient telemetry ingestion engines using MQTT, Apache Kafka, Edge TPUs, and TimescaleDB for real-time industrial anomaly detection.
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-card p-6 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-indigo-500/10 font-bold text-indigo-600 dark:text-indigo-400">
              <Code2 className="h-6 w-6" />
            </div>
            <h3 className="font-serif text-xl font-bold">Full Stack Architecture</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Crafting world-class web applications with React 19, TypeScript, tRPC, Node.js, and high-performance SQL databases designed for sub-50ms p99 response times.
            </p>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
