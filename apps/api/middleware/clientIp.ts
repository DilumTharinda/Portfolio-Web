import { BlockList, isIP } from "node:net";
import type { Request } from "express";

/**
 * Cloudflare's published edge ranges (https://www.cloudflare.com/ips/).
 * `CF-Connecting-IP` is only trusted when the direct peer is one of these,
 * so visitors cannot spoof their IP by sending the header themselves.
 */
const CLOUDFLARE_IPV4 = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
];

const CLOUDFLARE_IPV6 = [
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
];

const cloudflareRanges = new BlockList();
for (const cidr of CLOUDFLARE_IPV4) {
  const [net, prefix] = cidr.split("/");
  cloudflareRanges.addSubnet(net, Number(prefix), "ipv4");
}
for (const cidr of CLOUDFLARE_IPV6) {
  const [net, prefix] = cidr.split("/");
  cloudflareRanges.addSubnet(net, Number(prefix), "ipv6");
}

function normalizeIp(raw: string | undefined | null): string {
  return (raw ?? "").trim().replace(/^::ffff:/i, "");
}

export function isCloudflareIp(ip: string): boolean {
  const normalized = normalizeIp(ip);
  const family = isIP(normalized);
  if (!family) return false;
  return cloudflareRanges.check(normalized, family === 6 ? "ipv6" : "ipv4");
}

/**
 * Returns the real visitor IP. Behind Cloudflare the direct peer is a Cloudflare edge,
 * so we read `CF-Connecting-IP`, but only when the peer is a verified Cloudflare address.
 */
export function getClientIp(req: Pick<Request, "ip" | "headers" | "socket">): string {
  const peer = normalizeIp(req.ip || req.socket?.remoteAddress);
  const cfHeader = req.headers?.["cf-connecting-ip"];
  const cfIp = normalizeIp(Array.isArray(cfHeader) ? cfHeader[0] : cfHeader);
  if (cfIp && isIP(cfIp) && peer && isCloudflareIp(peer)) {
    return cfIp;
  }
  return peer || "unknown";
}
