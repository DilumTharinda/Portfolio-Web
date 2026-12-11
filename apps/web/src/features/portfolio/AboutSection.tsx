import { Cloud, Code2, Cpu } from "lucide-react";
import { ScrollReveal, StaggerContainer, StaggerItem } from "@/components/motion/ScrollReveal";

const PILLARS = [
  {
    code: "01",
    title: "Cloud & DevOps",
    icon: Cloud,
    description:
      "Automating multi-cloud infrastructure with Terraform, Kubernetes (EKS/GKE), Istio service mesh, ArgoCD GitOps, and robust observability (Prometheus/Grafana).",
  },
  {
    code: "02",
    title: "IoT & Edge Systems",
    icon: Cpu,
    description:
      "Building resilient telemetry ingestion engines using MQTT, Apache Kafka, Edge TPUs, and TimescaleDB for real-time industrial anomaly detection.",
  },
  {
    code: "03",
    title: "Full Stack Architecture",
    icon: Code2,
    description:
      "Crafting modern web applications with React 19, TypeScript, tRPC, Node.js, and high-performance SQL databases designed for reliability and speed.",
  },
] as const;

export function AboutSection() {
  return (
    <section
      id="about"
      className="overflow-x-clip border-t border-border bg-card/40 py-10 md:py-12"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <ScrollReveal variant="drop-down" className="mx-auto mb-8 max-w-3xl space-y-2 text-center">
          <h2 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            Engineering at Scale
          </h2>
          <p className="text-sm text-muted-foreground sm:text-base">
            Core engineering pillars bridging cloud automation, embedded telemetry, and production web systems.
          </p>
        </ScrollReveal>

        <StaggerContainer stagger={0.1} className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {PILLARS.map(pillar => {
            const Icon = pillar.icon;
            return (
              <StaggerItem key={pillar.code} variant="slide-left" className="flex">
                <div className="group flex w-full flex-col space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-emerald-500/40 hover:shadow-lg">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground transition-colors group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 group-hover:text-emerald-500">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-bold tracking-tight text-foreground">
                    {pillar.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {pillar.description}
                  </p>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerContainer>
      </div>
    </section>
  );
}
