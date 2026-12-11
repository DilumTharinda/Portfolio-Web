import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { getSafeHref } from "@/lib/safeUrl";
import { useTheme } from "@/contexts/ThemeContext";
import type { Profile } from "@/types/profile";
import {
  Activity,
  ArrowRight,
  Cpu,
  Download,
  Mail,
  Radio,
  Thermometer,
  Zap,
} from "lucide-react";

type SignalMode = "PWM" | "I2C" | "MQTT";

interface IoTHeroProps {
  profile: Profile | undefined;
  counts?: {
    projects: number;
    insights: number;
    certificates: number;
    milestones: number;
  };
}

const INITIAL_PINS = [
  { id: "GPIO2", label: "LED_TX", active: true },
  { id: "GPIO12", label: "RELAY_01", active: false },
  { id: "GPIO14", label: "SENSOR_BUS", active: true },
  { id: "GPIO18", label: "PWM_OUT", active: true },
];

export function IoTHero({ profile, counts }: IoTHeroProps) {
  const { theme } = useTheme();
  const safeCvUrl = getSafeHref(profile?.cvUrl);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [signalMode, setSignalMode] = useState<SignalMode>("PWM");
  const [pins, setPins] = useState(INITIAL_PINS);
  const [telemetry, setTelemetry] = useState({
    temp: 38.4,
    voltage: 3.31,
    latency: 12,
  });

  const activePinCount = pins.filter(p => p.active).length;

  // Periodic realistic hardware sensor jitter
  useEffect(() => {
    const id = window.setInterval(() => {
      setTelemetry(prev => ({
        temp: Number((37.6 + activePinCount * 0.45 + (Math.random() - 0.5) * 0.6).toFixed(1)),
        voltage: Number((3.29 + (Math.random() - 0.5) * 0.04).toFixed(2)),
        latency: Math.max(7, Math.min(24, prev.latency + Math.round((Math.random() - 0.5) * 4))),
      }));
    }, 1800);
    return () => window.clearInterval(id);
  }, [activePinCount]);

  // 60fps Live Oscilloscope Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion = Boolean(
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    );
    const isDark = theme === "dark";

    let rafId = 0;
    let phase = 0;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(rect.width, 280);
      const height = Math.max(rect.height, 140);

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Subtle oscilloscope grid
      ctx.strokeStyle = isDark ? "rgba(16, 185, 129, 0.1)" : "rgba(16, 185, 129, 0.16)";
      ctx.lineWidth = 1;
      const stepX = width / 10;
      const stepY = height / 4;
      for (let x = stepX; x < width; x += stepX) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = stepY; y < height; y += stepY) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Center baseline
      const midY = height / 2;
      ctx.strokeStyle = isDark ? "rgba(148, 163, 184, 0.18)" : "rgba(71, 85, 105, 0.18)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Signal waveform
      const amplitude = height * (0.2 + activePinCount * 0.045);
      const speed = signalMode === "PWM" ? 0.06 : signalMode === "I2C" ? 0.08 : 0.045;

      ctx.beginPath();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = isDark ? "#34d399" : "#059669";
      ctx.shadowColor = "rgba(16, 185, 129, 0.55)";
      ctx.shadowBlur = isDark ? 10 : 4;

      for (let x = 0; x <= width; x += 2) {
        const t = (x / width) * Math.PI * 6 + phase;
        let y: number;

        if (signalMode === "PWM") {
          const duty = 0.28 + activePinCount * 0.12;
          const cycle = ((t / (Math.PI * 2)) % 1 + 1) % 1;
          y = cycle < duty ? midY - amplitude : midY + amplitude * 0.72;
        } else if (signalMode === "I2C") {
          const clock = Math.sin(t * 2.2) > 0 ? 1 : -1;
          const burst = Math.sin(t * 0.55) > -0.25 ? 1 : 0.15;
          y = midY - clock * burst * amplitude * 0.85;
        } else {
          // Smooth MQTT telemetry sine + harmonic modulation
          y =
            midY -
            Math.sin(t * 0.85) * amplitude * 0.75 -
            Math.sin(t * 2.1 + 0.8) * amplitude * 0.25;
        }

        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      if (!prefersReducedMotion) {
        phase += speed;
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [signalMode, activePinCount, theme]);

  const togglePin = (id: string) => {
    setPins(prev => prev.map(p => (p.id === id ? { ...p, active: !p.active } : p)));
  };

  const totalNodes = (counts?.projects ?? 0) + (counts?.certificates ?? 0);

  return (
    <section className="relative overflow-x-clip pb-10 pt-24 md:pb-12 md:pt-26 lg:pt-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-8 xl:gap-12">
          {/* LEFT COLUMN: Square Portrait, Executive Headline, Bio, CTAs */}
          <div className="flex lg:col-span-6">
            <div className="flex w-full flex-col justify-between gap-6 text-center sm:text-left lg:min-h-[520px]">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-5 lg:items-start xl:gap-6"
              >
                {profile?.avatarUrl && (
                  <div className="relative shrink-0">
                    <img
                      src={profile.avatarUrl}
                      alt={profile.name || "Portfolio owner"}
                      fetchPriority="high"
                      decoding="async"
                      className="h-40 w-40 rounded-2xl border-2 border-emerald-500/40 bg-white object-cover shadow-xl sm:h-44 sm:w-44 lg:h-36 lg:w-36 xl:h-48 xl:w-48"
                    />
                  </div>
                )}

                <h1 className="min-w-0 flex-1 text-2xl font-bold leading-[1.12] tracking-tight text-foreground sm:text-3xl md:text-4xl lg:text-[1.85rem] xl:text-[2.45rem] 2xl:text-[2.75rem]">
                  {profile?.title || "Embedded Systems & IoT Architect"}
                </h1>
              </motion.div>

              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="mx-auto max-w-2xl text-[15px] leading-relaxed text-muted-foreground sm:mx-0 sm:max-w-none sm:text-base sm:leading-[1.72] lg:text-[15px] lg:leading-[1.68] xl:text-[1.06rem] xl:leading-[1.72]"
              >
                {profile?.bio}
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-wrap items-center justify-center gap-3 sm:justify-start"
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

          {/* RIGHT COLUMN: Live Edge Sensor Telemetry & Oscilloscope Console */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="flex lg:col-span-6"
          >
            <div className="flex min-h-[480px] w-full flex-col overflow-hidden rounded-xl border border-emerald-500/25 bg-card/90 font-mono text-xs shadow-2xl backdrop-blur-md lg:min-h-[520px]">
              {/* Console Header */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/70 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-emerald-500" />
                  <span className="font-semibold text-foreground">ESP32-S3 // EDGE_NODE_01</span>
                </div>
                <div className="flex items-center gap-1">
                  {(["PWM", "I2C", "MQTT"] as const).map(mode => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setSignalMode(mode)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        signalMode === mode
                          ? "bg-emerald-500 text-zinc-950"
                          : "bg-background/70 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Console Body */}
              <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
                {/* Real-Time Oscilloscope */}
                <div className="rounded-lg border border-emerald-500/20 bg-background/80 p-3">
                  <div className="mb-2 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1.5 font-semibold text-emerald-500">
                      <Activity className="h-3.5 w-3.5" />
                      CH1: {signalMode}_SIGNAL
                    </span>
                    <span>
                      {signalMode === "PWM"
                        ? `DUTY ${28 + activePinCount * 12}% · 1.2kHz`
                        : signalMode === "I2C"
                          ? "SCL 400kHz · ACK OK"
                          : "BROKER TLS · 60Hz"}
                    </span>
                  </div>
                  <div className="h-[145px] w-full overflow-hidden rounded bg-card/60">
                    <canvas ref={canvasRef} className="h-full w-full" />
                  </div>
                </div>

                {/* Live Telemetry Metrics */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-lg border border-border/80 bg-background/70 p-2.5">
                    <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <Thermometer className="h-3 w-3 text-emerald-500" />
                      MCU Temp
                    </div>
                    <p className="mt-1 text-sm font-bold text-foreground">{telemetry.temp}°C</p>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-background/70 p-2.5">
                    <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <Zap className="h-3 w-3 text-amber-500" />
                      VDD Rail
                    </div>
                    <p className="mt-1 text-sm font-bold text-foreground">{telemetry.voltage}V</p>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-background/70 p-2.5">
                    <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <Radio className="h-3 w-3 text-teal-500" />
                      MQTT Ping
                    </div>
                    <p className="mt-1 text-sm font-bold text-foreground">{telemetry.latency}ms</p>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-background/70 p-2.5">
                    <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <Cpu className="h-3 w-3 text-emerald-500" />
                      Nodes
                    </div>
                    <p className="mt-1 text-sm font-bold text-foreground">
                      {totalNodes > 0 ? totalNodes : "ACTIVE"}
                    </p>
                  </div>
                </div>

                {/* Interactive GPIO Pin Controls */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>INTERACTIVE GPIO PINS (CLICK TO TOGGLE)</span>
                    <span className="text-emerald-500">{activePinCount}/4 HIGH</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {pins.map(pin => (
                      <button
                        key={pin.id}
                        type="button"
                        onClick={() => togglePin(pin.id)}
                        className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-all ${
                          pin.active
                            ? "border-emerald-500/60 bg-emerald-500/12 text-foreground shadow-[0_0_16px_-6px_rgba(16,185,129,0.5)]"
                            : "border-border bg-background/60 text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="text-[10px] font-bold">{pin.id}</span>
                          <span
                            className={`h-2 w-2 rounded-full ${
                              pin.active ? "bg-emerald-400 animate-pulse" : "bg-zinc-500/50"
                            }`}
                          />
                        </div>
                        <span className="mt-1 truncate text-[10px] opacity-80">{pin.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Console Footer */}
                <div className="flex shrink-0 items-center justify-between border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
                  <span>UART0 · 115200 baud · 3D PCB Active</span>
                  <span className="flex items-center gap-1.5 text-emerald-500">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    STREAMING
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
