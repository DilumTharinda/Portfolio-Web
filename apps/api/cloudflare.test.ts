import { afterEach, describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";
import { getClientIp, isCloudflareIp } from "./middleware/clientIp";
import { enforceCustomDomain, getAllowedHosts } from "./middleware/hostGuard";

describe("Cloudflare real client IP extraction", () => {
  it("identifies published Cloudflare IPv4 and IPv6 edge addresses", () => {
    expect(isCloudflareIp("172.64.10.25")).toBe(true);
    expect(isCloudflareIp("104.16.100.1")).toBe(true);
    expect(isCloudflareIp("2606:4700::6810:1")).toBe(true);
    expect(isCloudflareIp("203.0.113.45")).toBe(false);
    expect(isCloudflareIp("not-an-ip")).toBe(false);
  });

  it("trusts CF-Connecting-IP only when direct peer is a Cloudflare edge IP", () => {
    const reqFromCf = {
      ip: "172.64.10.25",
      headers: { "cf-connecting-ip": "198.51.100.77" },
      socket: { remoteAddress: "172.64.10.25" },
    } as unknown as Request;

    expect(getClientIp(reqFromCf)).toBe("198.51.100.77");
  });

  it("ignores spoofed CF-Connecting-IP when direct peer is not Cloudflare", () => {
    const directReq = {
      ip: "203.0.113.45",
      headers: { "cf-connecting-ip": "1.2.3.4" },
      socket: { remoteAddress: "203.0.113.45" },
    } as unknown as Request;

    expect(getClientIp(directReq)).toBe("203.0.113.45");
  });
});

describe("enforceCustomDomain host guard", () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("allows custom domain, www variant, and health/cron paths when ENFORCE_CUSTOM_DOMAIN=true", () => {
    process.env.ENFORCE_CUSTOM_DOMAIN = "true";
    process.env.PORTFOLIO_SITE_URL = "https://dilumtharinda.tech/";

    const hosts = getAllowedHosts();
    expect(hosts.has("dilumtharinda.tech")).toBe(true);
    expect(hosts.has("www.dilumtharinda.tech")).toBe(true);

    const next = vi.fn() as unknown as NextFunction;
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;

    enforceCustomDomain(
      { path: "/api/trpc/portfolio.getProfile", headers: { host: "dilumtharinda.tech" } } as unknown as Request,
      res,
      next
    );
    expect(next).toHaveBeenCalledTimes(1);

    // Reject direct *.vercel.app bypass attempts
    enforceCustomDomain(
      { path: "/api/trpc/portfolio.getProfile", headers: { host: "my-portfolio.vercel.app" } } as unknown as Request,
      res,
      next
    );
    expect(res.status).toHaveBeenCalledWith(403);

    // Still allow Vercel Cron on /api/cron/cleanup
    enforceCustomDomain(
      { path: "/api/cron/cleanup", headers: { host: "my-portfolio.vercel.app" } } as unknown as Request,
      res,
      next
    );
    expect(next).toHaveBeenCalledTimes(2);
  });
});
