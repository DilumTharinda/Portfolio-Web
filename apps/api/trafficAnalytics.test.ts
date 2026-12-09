import { describe, expect, it } from "vitest";
import { shouldAuditTrpcRequest } from "./services/audit";
import { classifyTrafficSource, consumeTrafficRateLimit } from "./services/trafficAnalytics";

describe("traffic source attribution", () => {
  it("classifies direct visits without retaining a referrer", () => {
    expect(classifyTrafficSource({})).toMatchObject({
      category: "direct",
      sourceName: "Direct",
      campaignSource: null,
    });
  });

  it("recognizes search and social referrers by host", () => {
    expect(classifyTrafficSource({ referrerHost: "www.google.com" })).toMatchObject({
      category: "search",
      sourceName: "Google",
    });
    expect(classifyTrafficSource({ referrerHost: "l.facebook.com" })).toMatchObject({
      category: "social",
      sourceName: "Facebook",
    });
  });

  it("normalizes referral hosts without storing a full referrer URL", () => {
    expect(classifyTrafficSource({ referrerHost: "www.example.org" })).toMatchObject({
      category: "referral",
      sourceName: "example.org",
    });
  });

  it("separates email from campaign attribution and sanitizes labels", () => {
    expect(classifyTrafficSource({
      utmSource: "newsletter\u0000",
      utmMedium: "email",
      utmCampaign: "winter launch",
    })).toMatchObject({
      category: "email",
      sourceName: "newsletter",
      campaignName: "winter launch",
    });
    expect(classifyTrafficSource({
      utmSource: "partner",
      utmMedium: "referral",
      utmCampaign: "launch",
    })).toMatchObject({
      category: "campaign",
      sourceName: "partner",
      campaignMedium: "referral",
    });
    expect(classifyTrafficSource({ utmSource: "reader@example.com" }).sourceName).not.toContain("@");
  });
});

describe("traffic visit rate limiting", () => {
  it("limits an IP to 120 requests per minute and resets the window", () => {
    const key = `traffic-test-${crypto.randomUUID()}`;
    const start = 1_000_000;

    for (let request = 0; request < 120; request += 1) {
      expect(consumeTrafficRateLimit(key, start)).toBe(true);
    }
    expect(consumeTrafficRateLimit(key, start)).toBe(false);
    expect(consumeTrafficRateLimit(key, start + 60_000)).toBe(true);
  });
});

describe("analytics audit handling", () => {
  it("does not audit automated page-view or audit-log read queries", () => {
    expect(shouldAuditTrpcRequest("portfolio.recordTrafficVisit", "mutation")).toBe(false);
    expect(shouldAuditTrpcRequest("portfolio.getAuditLogs", "query")).toBe(false);
    expect(shouldAuditTrpcRequest("portfolio.getAuditLogEntry", "query")).toBe(false);
  });

  it("continues auditing explicit audit exports and other admin activity while skipping background queries", () => {
    expect(shouldAuditTrpcRequest("portfolio.exportAuditReport", "mutation")).toBe(true);
    expect(shouldAuditTrpcRequest("portfolio.upsertProject", "mutation")).toBe(true);
    expect(shouldAuditTrpcRequest("portfolio.getProjects", "query")).toBe(false);
  });
});
