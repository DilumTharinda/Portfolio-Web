import { describe, expect, it, vi } from "vitest";
import type { Request } from "express";
import type { TrpcContext } from "./middleware/context";

const auditTestState = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));

vi.mock("./models/db", () => ({
  getDb: async () => ({
    insert: () => ({
      values: async (row: Record<string, unknown>) => {
        auditTestState.rows.push(row);
      },
    }),
  }),
}));

import {
  computeChangedFields,
  getAuditRequestId,
  getAuditRequestMetadata,
  getAuditRetentionCutoff,
  sanitizeAuditValue,
  shouldAuditTrpcRequest,
  shouldDeduplicateAuditEvent,
} from "./services/audit";
import { publicProcedure, router } from "./middleware/auth";

const userActivityRouter = router({
  portfolio: router({
    getProfile: publicProcedure.query(() => ({ name: "Profile" })),
    submitContact: publicProcedure.mutation(() => ({ success: true })),
  }),
});

describe("audit event sanitization and filtering", () => {
  it("omits credentials, emails, contact message bodies, and URL query values", () => {
    const clean = sanitizeAuditValue({
      password: "passphrase",
      email: "private@example.com",
      message: "private message",
      avatarUrl: "https://cdn.example.test/avatar.png?token=private",
      nested: { accessKey: "private", retained: "visible" },
    }, 0, true);

    expect(clean).toEqual({
      avatarUrl: "https://cdn.example.test/avatar.png",
      nested: { retained: "visible" },
    });
  });

  it("uses a validated request id or generates a UUID", () => {
    const req = { header: () => "request-123" } as unknown as Request;
    expect(getAuditRequestId(req)).toBe("request-123");

    const invalidRequest = { header: () => "invalid id" } as unknown as Request;
    expect(getAuditRequestId(invalidRequest)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it("records request IP and user agent while tolerating private addresses", () => {
    const req = {
      ip: "127.0.0.1",
      get: () => "test-agent",
    } as unknown as Request;

    expect(getAuditRequestMetadata(req)).toMatchObject({
      ipAddress: "127.0.0.1",
      geoCountry: null,
      geoRegion: null,
      geoCity: null,
      userAgent: "test-agent",
    });
  });

  it("audits mutations but skips automatic background read queries and telemetry", () => {
    expect(shouldAuditTrpcRequest("portfolio.submitContact", "mutation")).toBe(true);
    expect(shouldAuditTrpcRequest("portfolio.upsertProject", "mutation")).toBe(true);
    expect(shouldAuditTrpcRequest("portfolio.updateAuditRetention", "mutation")).toBe(true);

    // Background page-load queries must NOT generate fake 'viewed' audit rows
    expect(shouldAuditTrpcRequest("portfolio.getBlogPosts", "query")).toBe(false);
    expect(shouldAuditTrpcRequest("portfolio.getProjects", "query")).toBe(false);
    expect(shouldAuditTrpcRequest("portfolio.getProfile", "query")).toBe(false);
    expect(shouldAuditTrpcRequest("portfolio.getSkills", "query")).toBe(false);
    expect(shouldAuditTrpcRequest("portfolio.getCertificates", "query")).toBe(false);
    expect(shouldAuditTrpcRequest("auth.me", "query")).toBe(false);
    expect(shouldAuditTrpcRequest("system.health", "query")).toBe(false);
    expect(shouldAuditTrpcRequest("portfolio.recordTrafficVisit", "mutation")).toBe(false);
    expect(shouldAuditTrpcRequest("portfolio.recordContentOpen", "mutation")).toBe(false);
  });

  it("records mutations with actor identity while skipping background queries", async () => {
    auditTestState.rows.length = 0;
    const user = {
      id: 42,
      openId: "regular-user",
      name: "Regular User",
      email: null,
      loginMethod: "password",
      role: "user",
      tokenVersion: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastSignedIn: new Date().toISOString(),
    };
    const ctx = {
      user,
      requestId: "audit-user-test",
      req: {
        ip: "203.0.113.10",
        headers: {},
        get: () => "audit-test-agent",
      },
      res: {},
    } as unknown as TrpcContext;

    const caller = userActivityRouter.createCaller(ctx);
    await caller.portfolio.getProfile();
    expect(auditTestState.rows).toHaveLength(0);

    await caller.portfolio.submitContact();
    expect(auditTestState.rows).toHaveLength(1);
    expect(auditTestState.rows[0]).toMatchObject({
      actorUserId: 42,
      actorIdentifier: "regular-user",
      actorName: "Regular User",
      actorRole: "user",
      action: "contact_message.submit_contact",
      category: "messages",
      outcome: "success",
    });
  });

  it("computes only actually changed fields between before and after snapshots", () => {
    const before = { title: "Old", summary: "Same", orderIndex: 1, updatedAt: "2026-01-01" };
    const after = { title: "New", summary: "Same", orderIndex: 1, updatedAt: "2026-01-02" };
    expect(computeChangedFields(before, after)).toEqual(["title"]);
  });

  it("deduplicates rapid identical events within the window", () => {
    const t0 = 1_700_000_000_000;
    expect(shouldDeduplicateAuditEvent("cv:1.2.3.4:resume.pdf", 15_000, t0)).toBe(false);
    expect(shouldDeduplicateAuditEvent("cv:1.2.3.4:resume.pdf", 15_000, t0 + 2_000)).toBe(true);
    expect(shouldDeduplicateAuditEvent("cv:1.2.3.4:resume.pdf", 15_000, t0 + 16_000)).toBe(false);
  });

  it("calculates retention cutoffs for 3m, 6m, 1y and never", () => {
    const now = new Date("2026-12-09T00:00:00.000Z");
    expect(getAuditRetentionCutoff("never", now)).toBeNull();
    expect(getAuditRetentionCutoff("3m", now)?.toISOString()).toBe("2026-09-09T00:00:00.000Z");
    expect(getAuditRetentionCutoff("6m", now)?.toISOString()).toBe("2026-06-09T00:00:00.000Z");
    expect(getAuditRetentionCutoff("1y", now)?.toISOString()).toBe("2025-12-09T00:00:00.000Z");
  });
});
