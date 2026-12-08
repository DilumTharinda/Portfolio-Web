import { describe, expect, it } from "vitest";
import { appRouter } from "./routes";
import type { TrpcContext } from "./middleware/context";

function createTestContext(role: "user" | "admin" = "user"): TrpcContext {
  return {
    user: {
      id: 1,
      openId: "test-user-openid",
      email: "test@example.com",
      name: "Test User",
      loginMethod: "manus",
      role,
      tokenVersion: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastSignedIn: new Date().toISOString(),
    },
    req: {
      protocol: "https",
      headers: {},
      get: () => undefined,
      header: () => undefined,
    } as unknown as TrpcContext["req"],
    res: {
      clearCookie: () => {},
    } as unknown as TrpcContext["res"],
    requestId: "test-request",
  };
}

describe("portfolio tRPC procedures", () => {
  it("fetches projects successfully", async () => {
    const ctx = createTestContext("user");
    const caller = appRouter.createCaller(ctx);
    const projects = await caller.portfolio.getProjects();
    expect(Array.isArray(projects)).toBe(true);
  });

  it("fetches certificates successfully", async () => {
    const ctx = createTestContext("user");
    const caller = appRouter.createCaller(ctx);
    const certs = await caller.portfolio.getCertificates();
    expect(Array.isArray(certs)).toBe(true);
  });

  it("fetches blog posts successfully", async () => {
    const ctx = createTestContext("user");
    const caller = appRouter.createCaller(ctx);
    const posts = await caller.portfolio.getBlogPosts();
    expect(Array.isArray(posts)).toBe(true);
  });

  it("denies admin mutation for non-admin users", async () => {
    const ctx = createTestContext("user");
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.portfolio.upsertProject({
        title: "Unauthorized Project",
        slug: "unauthorized",
        summary: "test",
        category: "DevOps",
        imageUrl: "https://example.com/image.png",
        technologies: "Docker",
        problem: "test",
        architecture: "test",
        impact: "test",
      })
    ).rejects.toThrow();
  });

  it("denies admin project listing for non-admin users", async () => {
    const caller = appRouter.createCaller(createTestContext("user"));
    await expect(caller.portfolio.getAdminProjects()).rejects.toThrow();
  });

  it("denies audit log reads for non-admin users", async () => {
    const caller = appRouter.createCaller(createTestContext("user"));
    await expect(caller.portfolio.getAuditLogs({})).rejects.toThrow();
  });

  it("denies traffic analytics reads for non-admin users", async () => {
    const caller = appRouter.createCaller(createTestContext("user"));
    await expect(caller.portfolio.getTrafficSources({ days: 7 })).rejects.toThrow();
  });
});
