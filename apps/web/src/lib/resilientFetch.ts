export const CF_CHALLENGE_EVENT = "portfolio:cf-challenge";
export const SESSION_EXPIRED_EVENT = "portfolio:session-expired";

export type SecurityInterruptionReason = "cloudflare_challenge" | "http_405" | "session_expired";

export function notifySecurityInterruption(reason: SecurityInterruptionReason) {
  if (typeof window === "undefined") return;
  const eventName = reason === "session_expired" ? SESSION_EXPIRED_EVENT : CF_CHALLENGE_EVENT;
  window.dispatchEvent(new CustomEvent(eventName, { detail: { reason } }));
}

function isLikelyHtmlChallenge(res: Response, bodyPreview: string): boolean {
  if (res.headers.get("cf-mitigated") === "challenge") return true;
  const ct = (res.headers.get("content-type") ?? "").toLowerCase();
  if (!ct.includes("text/html")) return false;
  return /cloudflare|cf-chl|verify you are human|just a moment|challenge-platform/i.test(bodyPreview);
}

function isTransientStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => window.setTimeout(resolve, ms));
}

/**
 * Resilient fetch wrapper for tRPC calls:
 * 1. Enforces a 30s request timeout so hung sockets never freeze Save/Upload buttons forever.
 * 2. Detects Cloudflare Managed/Interactive HTML challenge responses on background API calls
 *    and triggers the in-app Re-verify banner without losing unsaved form work.
 * 3. Detects HTTP 405 responses caused by Cloudflare challenge POST redirects.
 * 4. Automatically retries once on transient 502/503/504 or network reset errors.
 */
export async function resilientTrpcFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const executeOnce = async (): Promise<Response> => {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 30_000);

    if (init?.signal) {
      if (init.signal.aborted) {
        globalThis.clearTimeout(timeoutId);
        controller.abort();
      } else {
        init.signal.addEventListener("abort", () => controller.abort(), { once: true });
      }
    }

    try {
      return await globalThis.fetch(input, {
        ...(init ?? {}),
        credentials: "include",
        signal: controller.signal,
      });
    } finally {
      globalThis.clearTimeout(timeoutId);
    }
  };

  let res: Response;
  try {
    res = await executeOnce();
  } catch (err) {
    // Retry once on transient network / connection-reset failures (unless caller explicitly aborted)
    if (init?.signal?.aborted) throw err;
    await delay(750);
    res = await executeOnce();
  }

  // Detect HTTP 405 (often caused by Cloudflare challenge or 301/302 redirect downgrading POST)
  if (res.status === 405) {
    notifySecurityInterruption("http_405");
    throw new Error(
      "Request blocked (HTTP 405). Cloudflare security verification likely intercepted this action — click 'Re-verify Security' at the top and save again."
    );
  }

  // Detect Cloudflare HTML challenge returned to an XHR /api/trpc request
  const ct = (res.headers.get("content-type") ?? "").toLowerCase();
  if (res.headers.get("cf-mitigated") === "challenge" || (!res.ok && ct.includes("text/html"))) {
    const preview = await res.clone().text().then(t => t.slice(0, 1500)).catch(() => "");
    if (isLikelyHtmlChallenge(res, preview)) {
      notifySecurityInterruption("cloudflare_challenge");
      throw new Error(
        "Security verification expired while this window was open. Click 'Re-verify Security' at the top — your typed details are safe."
      );
    }
  }

  // Retry once on transient gateway / cold-start 502/503/504 JSON/text errors
  if (isTransientStatus(res.status) && !init?.signal?.aborted) {
    await delay(800);
    const retried = await executeOnce();
    const retryCt = (retried.headers.get("content-type") ?? "").toLowerCase();
    if (retried.headers.get("cf-mitigated") === "challenge" || (!retried.ok && retryCt.includes("text/html"))) {
      const preview = await retried.clone().text().then(t => t.slice(0, 1500)).catch(() => "");
      if (isLikelyHtmlChallenge(retried, preview)) {
        notifySecurityInterruption("cloudflare_challenge");
        throw new Error(
          "Security verification expired while this window was open. Click 'Re-verify Security' at the top — your typed details are safe."
        );
      }
    }
    return retried;
  }

  return res;
}
