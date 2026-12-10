/**
 * Sanitizes external and internal URLs before binding to <a href> or window.open.
 * Allows only safe protocols (https:, http:, mailto:) or relative app paths (/media/..., /...).
 * Rejects javascript:, data:, vbscript:, and protocol-relative // URLs.
 */
export function getSafeHref(rawUrl?: string | null): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  // Allow relative paths within this origin (e.g. /media/..., /#projects), but block protocol-relative //
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    ) {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }

  return undefined;
}
