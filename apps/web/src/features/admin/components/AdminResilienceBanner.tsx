import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import {
  CF_CHALLENGE_EVENT,
  SESSION_EXPIRED_EVENT,
  type SecurityInterruptionReason,
} from "@/lib/resilientFetch";
import { ExternalLink, RefreshCw, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";

const KEEPALIVE_INTERVAL_MS = 3.5 * 60 * 1000; // 3.5 minutes

/**
 * Keeps the admin session, DB pool, and Cloudflare clearance warm while forms sit open,
 * and shows a non-destructive Re-verify banner if Cloudflare or session expiry interrupts
 * a Save or Upload — so the admin never loses typed form data.
 */
export function AdminResilienceBanner({ isAuthenticated }: { isAuthenticated: boolean }) {
  const [interruption, setInterruption] = useState<SecurityInterruptionReason | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const utils = trpc.useUtils();

  // Periodic keep-alive ping while the Admin tab is visible
  useEffect(() => {
    if (!isAuthenticated) return;

    const ping = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/health", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });
        const ct = (res.headers.get("content-type") ?? "").toLowerCase();
        if (res.headers.get("cf-mitigated") === "challenge" || ct.includes("text/html")) {
          setInterruption("cloudflare_challenge");
          return;
        }
        if (res.ok) {
          await utils.auth.me.fetch().catch(() => {});
        }
      } catch {
        // Silent background keep-alive
      }
    };

    const timer = window.setInterval(() => void ping(), KEEPALIVE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, utils]);

  // Listen for Cloudflare challenge / 405 / session-expired events from resilientTrpcFetch
  useEffect(() => {
    const onChallenge = (e: Event) => {
      const detail = (e as CustomEvent<{ reason?: SecurityInterruptionReason }>).detail;
      setInterruption(detail?.reason ?? "cloudflare_challenge");
    };
    const onSessionExpired = () => {
      setInterruption("session_expired");
    };

    window.addEventListener(CF_CHALLENGE_EVENT, onChallenge);
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => {
      window.removeEventListener(CF_CHALLENGE_EVENT, onChallenge);
      window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    };
  }, []);

  // Automatically re-check connectivity when returning from the verification popup/tab
  useEffect(() => {
    if (!interruption) return;

    const checkRecovered = async () => {
      try {
        const res = await fetch("/api/health", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });
        const ct = (res.headers.get("content-type") ?? "").toLowerCase();
        if (!res.ok || !ct.includes("application/json")) return;
        const me = await utils.auth.me.fetch().catch(() => null);
        if (interruption === "session_expired" && !me) return;
        setInterruption(null);
        toast.success("Verification restored — you can now save or upload.");
      } catch {
        // Still waiting for user to complete verification
      }
    };

    const onFocus = () => void checkRecovered();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [interruption, utils]);

  if (!interruption) return null;

  const isSession = interruption === "session_expired";

  const handleOpenVerification = () => {
    const targetUrl = isSession ? "/login" : "/api/health";
    window.open(targetUrl, "portfolio_reverify", "width=560,height=680,noopener");
  };

  const handleManualCheck = async () => {
    setIsChecking(true);
    try {
      const res = await fetch("/api/health", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      const ct = (res.headers.get("content-type") ?? "").toLowerCase();
      if (!res.ok || !ct.includes("application/json")) {
        toast.error("Verification is still required. Click 'Re-verify in New Tab' first.");
        return;
      }
      const me = await utils.auth.me.fetch().catch(() => null);
      if (isSession && !me) {
        toast.error("Please finish signing in inside the new tab first.");
        return;
      }
      setInterruption(null);
      toast.success("Connection verified — click Save or Upload again now.");
    } catch {
      toast.error("Could not verify connection yet. Please try again.");
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div
      role="alert"
      className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-foreground sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
        <div className="space-y-0.5 text-xs sm:text-sm">
          <p className="font-semibold">
            {isSession
              ? "Your admin session expired while this window was open"
              : "Cloudflare security check expired while this form was open"}
          </p>
          <p className="text-muted-foreground">
            Your typed form changes are still safe on this page. Complete verification in a new tab, then click Save or Upload again.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={handleOpenVerification}
          className="h-8 gap-1.5 text-xs"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>{isSession ? "Sign In in New Tab" : "Re-verify in New Tab"}</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isChecking}
          onClick={() => void handleManualCheck()}
          className="h-8 gap-1.5 text-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? "animate-spin" : ""}`} />
          <span>Check &amp; Resume</span>
        </Button>
        <button
          type="button"
          aria-label="Dismiss alert"
          onClick={() => setInterruption(null)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
