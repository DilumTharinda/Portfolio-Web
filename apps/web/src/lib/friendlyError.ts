const TECHNICAL_PATTERNS = [
  /^\s*[[{]/, // Raw JSON / Zod error arrays
  /TRPCError|ZodError|DrizzleQueryError|SyntaxError|TypeError/i,
  /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|getaddrinfo/i,
  /Failed query:|SELECT |INSERT |UPDATE |DELETE |postgres|relation "/i,
  /at\s+\S+\s+\(\S+:\d+:\d+\)/, // Stack trace frames
  /HTTP\s+\d{3}|status\s+code\s+\d{3}|Unexpected token/i,
  /INTERNAL_SERVER_ERROR|BAD_REQUEST|UNAUTHORIZED|FORBIDDEN/i,
  /RESEND_API_KEY|PORTFOLIO_SMTP|JWT_SECRET|DATABASE_URL|CLOUDINARY_/i,
];

/**
 * Returns a clean, user-friendly error message without leaking raw backend,
 * Zod JSON, SQL, or system error details into toast popups.
 */
export function getFriendlyErrorMessage(err: unknown, fallback: string): string {
  const raw =
    typeof err === "string"
      ? err
      : err && typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string"
        ? (err as { message: string }).message
        : "";

  const cleaned = raw.trim();
  if (!cleaned || cleaned.length > 140) return fallback;
  if (TECHNICAL_PATTERNS.some(pattern => pattern.test(cleaned))) {
    return fallback;
  }
  return cleaned;
}
