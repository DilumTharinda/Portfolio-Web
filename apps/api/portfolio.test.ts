import { describe, expect, it } from "vitest";
import { appRouter } from "./routes";
import type { TrpcContext } from "./middleware/context";
import { BLOG_CATEGORIES, normalizeBlogCategory } from "../../packages/shared/const";
import { stripQuotedReplyText } from "./services/inboundEmail";

function createTestContext(role: "user" | "admin" = "user"): TrpcContext {
  return {
    user: {
      id: 1,
      openId: "test-user-openid",
      email: "test@example.com",
      name: "Test User",
      passwordHash: null,
      twoFactorEnabled: true,
      otpEmail: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
      pendingOtpHash: null,
      pendingOtpExpiresAt: null,
      pendingOtpPurpose: null,
      pendingOtpAttempts: 0,
      pendingOtpChallengeId: null,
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

  it("denies admin blog comment moderation for non-admin users", async () => {
    const caller = appRouter.createCaller(createTestContext("user"));
    await expect(caller.portfolio.getAdminBlogComments()).rejects.toThrow();
    await expect(caller.portfolio.deleteBlogComment({ id: 1 })).rejects.toThrow();
    await expect(caller.portfolio.addAdminBlogComment({ blogId: 1, content: "Hello" })).rejects.toThrow();
  });

  it("fetches experiences successfully", async () => {
    const caller = appRouter.createCaller(createTestContext("user"));
    const list = await caller.portfolio.getExperiences();
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBeGreaterThan(0);
  });

  it("denies admin experience management for non-admin users", async () => {
    const caller = appRouter.createCaller(createTestContext("user"));
    await expect(caller.portfolio.getAdminExperiences()).rejects.toThrow();
    await expect(caller.portfolio.deleteExperience({ id: 1 })).rejects.toThrow();
  });

  it("denies admin notifications & message management for non-admin users", async () => {
    const caller = appRouter.createCaller(createTestContext("user"));
    await expect(caller.portfolio.getNotifications()).rejects.toThrow();
    await expect(caller.portfolio.getNotificationSettings()).rejects.toThrow();
    await expect(caller.portfolio.markAllNotificationsRead()).rejects.toThrow();
    await expect(caller.portfolio.deleteContactMessage({ id: 1 })).rejects.toThrow();
    await expect(caller.portfolio.getMessageEmailStatus()).rejects.toThrow();
    await expect(caller.portfolio.syncInboundReplies()).rejects.toThrow();
    await expect(
      caller.portfolio.replyToContactMessage({ id: 1, subject: "Re: Hi", body: "Hello", includeOriginal: true })
    ).rejects.toThrow();
  });

  it("strips quoted email history from inbound visitor replies", () => {
    const sample = "Thanks for getting back to me! Tuesday works great.\n\nOn Thu, Dec 10, 2026 at 2:00 PM Dilum <tharindadilum6@gmail.com> wrote:\n> Sure, let's meet next week.";
    expect(stripQuotedReplyText(sample)).toBe("Thanks for getting back to me! Tuesday works great.");
  });

  it("normalizes legacy and new blog categories accurately", () => {
    expect(BLOG_CATEGORIES).toEqual([
      "DevOps & Cloud",
      "IoT & Embedded",
      "Software Development",
      "AI",
      "UI/UX",
      "Other",
    ]);
    expect(normalizeBlogCategory("DevOps")).toBe("DevOps & Cloud");
    expect(normalizeBlogCategory("IoT")).toBe("IoT & Embedded");
    expect(normalizeBlogCategory("Full Stack")).toBe("Software Development");
    expect(normalizeBlogCategory("Architecture")).toBe("Software Development");
    expect(normalizeBlogCategory("AI")).toBe("AI");
    expect(normalizeBlogCategory("UI/UX")).toBe("UI/UX");
    expect(normalizeBlogCategory("Unknown")).toBe("Other");
  });
});
