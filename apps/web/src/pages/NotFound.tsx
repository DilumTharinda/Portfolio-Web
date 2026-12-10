import { motion } from "framer-motion";
import { Compass, Home, Terminal } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";

const DIGITS = ["4", "0", "4"] as const;

export default function NotFound() {
  const [location, setLocation] = useLocation();

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-white px-4 py-16 text-zinc-950 transition-colors dark:bg-[#09090b] dark:text-zinc-50">

      {/* Main animated monochrome card */}
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[460px] overflow-hidden rounded-2xl border border-zinc-200 bg-white/95 shadow-2xl shadow-black/5 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/90 dark:shadow-black/50"
      >
        {/* Top animated monochrome scan bar */}
        <div className="h-[2px] w-full overflow-hidden bg-zinc-200 dark:bg-zinc-800">
          <div className="h-full w-2/5 rounded-full bg-zinc-950 dark:bg-white [animation:adminVerifySlide_2.4s_ease-in-out_infinite]" />
        </div>

        <div className="px-6 py-9 text-center sm:px-9 sm:py-11">
          {/* Animated orbital compass emblem */}
          <div className="relative mx-auto mb-6 flex h-20 w-20 items-center justify-center">
            <motion.span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border border-dashed border-zinc-300 dark:border-zinc-700"
              animate={{ rotate: 360 }}
              transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
            />
            <motion.span
              aria-hidden="true"
              className="absolute inset-2 rounded-full border border-zinc-200 dark:border-zinc-800"
              animate={{ scale: [1, 1.08, 1], opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
            />
            <motion.div
              animate={{ y: [0, -3, 0] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
              className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-950 text-white shadow-md dark:bg-white dark:text-zinc-950"
            >
              <Compass className="h-6 w-6" />
            </motion.div>
          </div>

          {/* Staggered 404 digits */}
          <div
            className="mb-2 flex items-center justify-center gap-1.5 font-mono text-6xl font-bold tracking-tight sm:text-7xl"
            aria-label="404"
          >
            {DIGITS.map((digit, idx) => (
              <motion.span
                key={`${digit}-${idx}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  delay: 0.1 + idx * 0.08,
                  duration: 0.4,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className={
                  idx === 1
                    ? "text-zinc-400 dark:text-zinc-600"
                    : "text-zinc-950 dark:text-white"
                }
              >
                {digit}
              </motion.span>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.35 }}
          >
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-xl">
              Page Not Found
            </h1>

            <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-zinc-500 dark:text-zinc-400 sm:text-sm">
              The page you&apos;re looking for doesn&apos;t exist or has been moved.
            </p>

            {/* Requested path pill */}
            <div className="mx-auto mt-5 inline-flex max-w-full items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-[0.72rem] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
              <span className="truncate">{location || "/"}</span>
              <motion.span
                aria-hidden="true"
                className="inline-block h-3.5 w-1.5 shrink-0 bg-zinc-900 dark:bg-zinc-100"
                animate={{ opacity: [1, 0, 1] }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              />
            </div>

            {/* Action button */}
            <div
              id="not-found-button-group"
              className="mt-7 flex justify-center"
            >
              <Button
                type="button"
                onClick={() => setLocation("/")}
                className="h-10 gap-2 rounded-lg bg-zinc-950 px-6 text-xs font-semibold text-white transition-all hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 sm:text-sm"
              >
                <Home className="h-4 w-4" />
                <span>Back Home</span>
              </Button>
            </div>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
