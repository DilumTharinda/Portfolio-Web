export function formatRelativeTime(value: string | Date): string {
  const diffMs = Date.now() - new Date(value).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(value).toLocaleDateString();
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isPdfUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.pdf(\?|$)/i.test(url);
}

export function buildPdfPreviewUrl(url: string): string {
  if (!url) return url;
  return url.includes("?") ? `${url}&preview=1` : `${url}?preview=1`;
}

export function isImageFile(nameOrUrl?: string | null, contentType?: string | null): boolean {
  if (contentType?.toLowerCase().startsWith("image/")) return true;
  if (!nameOrUrl) return false;
  return /\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i.test(nameOrUrl);
}
