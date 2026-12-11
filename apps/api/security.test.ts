import { afterEach, describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { appRouter } from "./routes";
import type { TrpcContext } from "./middleware/context";
import {
  assertRateLimit,
  getAllowedOrigins,
  resetRateLimit,
  sanitizeEmailAttachmentUrl,
  securityHeaders,
  verifyBearerSecret,
} from "./middleware/security";
import { safeUrl } from "./controllers/admin/common";
import {
  formatTableLabel,
  isAllowedBackupTable,
  restoreBackupInputSchema,
} from "./controllers/admin/backup";
import { formatMediaFolderLabel } from "./services/cloudinary";
import { createSessionToken, createTrustedDeviceToken, verifySession } from "./services/session";
import {
  generateOtpCode,
  hashOtpCode,
  hashPassword,
  maskEmailAddress,
  verifyOtpCode,
  verifyPassword,
} from "./services/password";

function mockReq(ip = "203.0.113.10"): TrpcContext["req"] {
  return {
    ip,
    protocol: "https",
    headers: {},
    socket: { remoteAddress: ip },
    get: () => undefined,
    header: () => undefined,
  } as unknown as TrpcContext["req"];
}

function createContext(user: TrpcContext["user"], ip = "203.0.113.10"): TrpcContext {
  return {
    user,
    req: mockReq(ip),
    res: {
      cookie: () => {},
      clearCookie: () => {},
    } as unknown as TrpcContext["res"],
    requestId: "security-test",
  };
}

describe("security middleware", () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("sanitizes email attachment URLs and blocks SSRF and local file reads", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "my-cloud";
    expect(sanitizeEmailAttachmentUrl("/media/message_attachments/resume.pdf")).toBe(
      "/media/message_attachments/resume.pdf"
    );
    expect(sanitizeEmailAttachmentUrl("/media/cv/resume.pdf?rt=raw")).toBe(
      "/media/cv/resume.pdf?rt=raw"
    );
    expect(
      sanitizeEmailAttachmentUrl("https://res.cloudinary.com/my-cloud/raw/upload/v1/doc.pdf")
    ).toBe("https://res.cloudinary.com/my-cloud/raw/upload/v1/doc.pdf");

    // Reject local paths, path traversal, file://, metadata IPs, and external hosts
    expect(sanitizeEmailAttachmentUrl("/etc/passwd")).toBeNull();
    expect(sanitizeEmailAttachmentUrl(".env")).toBeNull();
    expect(sanitizeEmailAttachmentUrl("file:///etc/passwd")).toBeNull();
    expect(sanitizeEmailAttachmentUrl("/media/cv/../../etc/passwd")).toBeNull();
    expect(sanitizeEmailAttachmentUrl("/media/cv/%2e%2e/secret")).toBeNull();
    expect(sanitizeEmailAttachmentUrl("http://169.254.169.254/latest/meta-data/")).toBeNull();
    expect(sanitizeEmailAttachmentUrl("https://evil.example.com/payload.pdf")).toBeNull();
    expect(
      sanitizeEmailAttachmentUrl("https://res.cloudinary.com/other-cloud/image/upload/x.png")
    ).toBeNull();
  });

  it("parses and trims CORS_ORIGIN and fails closed in production", () => {
    process.env.CORS_ORIGIN = " https://a.example.com , https://b.example.com ";
    expect(getAllowedOrigins()).toEqual(["https://a.example.com", "https://b.example.com"]);

    delete process.env.CORS_ORIGIN;
    process.env.NODE_ENV = "production";
    expect(getAllowedOrigins()).toEqual([]);

    process.env.NODE_ENV = "development";
    expect(getAllowedOrigins()).toEqual(["http://localhost:5173", "http://localhost:3000"]);
  });

  it("sets expected security headers and HSTS only in production", () => {
    const headers: Record<string, string> = {};
    const removed: string[] = [];
    const res = {
      setHeader: (k: string, v: string) => { headers[k] = v; },
      removeHeader: (k: string) => { removed.push(k); },
    } as unknown as Response;
    const next = vi.fn();

    process.env.NODE_ENV = "development";
    securityHeaders({} as Request, res, next);
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Content-Security-Policy"]).toContain("default-src 'self'");
    expect(headers["Strict-Transport-Security"]).toBeUndefined();
    expect(removed).toContain("X-Powered-By");
    expect(next).toHaveBeenCalledTimes(1);

    process.env.NODE_ENV = "production";
    securityHeaders({} as Request, res, next);
    expect(headers["Strict-Transport-Security"]).toContain("max-age=");
  });

  it("enforces per-IP rate limits and supports reset", () => {
    const req = mockReq("198.51.100.77");
    resetRateLimit(req, "unit-bucket");

    assertRateLimit(req, "unit-bucket", 2, 60_000);
    assertRateLimit(req, "unit-bucket", 2, 60_000);
    expect(() => assertRateLimit(req, "unit-bucket", 2, 60_000)).toThrow(/Too many requests/);

    resetRateLimit(req, "unit-bucket");
    expect(() => assertRateLimit(req, "unit-bucket", 2, 60_000)).not.toThrow();
  });

  it("fails closed when JWT_SECRET is missing or too short in production", async () => {
    delete process.env.JWT_SECRET;
    await expect(createSessionToken("owner-admin", { name: "Admin" })).rejects.toThrow(/JWT_SECRET/);

    process.env.NODE_ENV = "production";
    process.env.JWT_SECRET = "too-short-secret";
    await expect(createSessionToken("owner-admin", { name: "Admin" })).rejects.toThrow(/JWT_SECRET/);

    process.env.JWT_SECRET = "a".repeat(32);
    const token = await createSessionToken("owner-admin", { name: "Admin", tokenVersion: 3 });
    expect(typeof token).toBe("string");
    expect(token.split(".").length).toBe(3);

    const decoded = await verifySession(token);
    expect(decoded).toMatchObject({ openId: "owner-admin", name: "Admin", tokenVersion: 3 });
  });

  it("verifies cron Bearer secret in constant time", () => {
    expect(verifyBearerSecret("Bearer top-secret", "top-secret")).toBe(true);
    expect(verifyBearerSecret("Bearer wrong", "top-secret")).toBe(false);
    expect(verifyBearerSecret("Basic top-secret", "top-secret")).toBe(false);
    expect(verifyBearerSecret(undefined, "top-secret")).toBe(false);
    expect(verifyBearerSecret("Bearer top-secret", undefined)).toBe(false);
  });

  it("hashes and verifies passwords asynchronously with salted scrypt and validates 6-digit OTPs", async () => {
    const hash = await hashPassword("MyStr0ng!Pass");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("MyStr0ng!Pass", hash)).toBe(true);
    expect(await verifyPassword("wrong-pass", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);

    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);
    const otpHash = hashOtpCode(code, "challenge-123");
    expect(verifyOtpCode(code, "challenge-123", otpHash)).toBe(true);
    expect(verifyOtpCode("000000", "challenge-123", otpHash)).toBe(code === "000000");
    expect(verifyOtpCode(code, "other-challenge", otpHash)).toBe(false);

    expect(maskEmailAddress("tharindadilum6@gmail.com")).toBe("th***@gmail.com");

    process.env.JWT_SECRET = "b".repeat(32);
    const trusted = await createTrustedDeviceToken("owner-1", 2);
    expect(trusted.split(".").length).toBe(3);
  });
});

describe("input validation and auth guards", () => {
  it("safeUrl allows safe links and blocks javascript:/data:/protocol-relative URLs", () => {
    expect(safeUrl.safeParse("").success).toBe(true);
    expect(safeUrl.safeParse("/media/projects/demo.png").success).toBe(true);
    expect(safeUrl.safeParse("https://example.com/app").success).toBe(true);
    expect(safeUrl.safeParse("http://localhost:3000").success).toBe(true);
    expect(safeUrl.safeParse("mailto:me@example.com").success).toBe(true);

    expect(safeUrl.safeParse("javascript:alert(1)").success).toBe(false);
    expect(safeUrl.safeParse("data:text/html,<script>alert(1)</script>").success).toBe(false);
    expect(safeUrl.safeParse("//evil.example.com/x").success).toBe(false);
  });

  it("returns UNAUTHORIZED for anonymous callers on admin procedures", async () => {
    const caller = appRouter.createCaller(createContext(null));
    await expect(caller.portfolio.getAdminProjects()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.portfolio.getAdminBlogPosts()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.portfolio.getBackupOverview()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      caller.portfolio.restoreBackup({ mode: "merge", tables: {} })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      caller.portfolio.previewBackupTable({ table: "projects" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      caller.portfolio.getMediaRestoreSignature({ folder: "projects", publicId: "demo", resourceType: "image" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.auth.getAccountSecurity()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.auth.revokeAllSessions()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("dynamic backup table allowlist blocks users and SQL injection identifiers", () => {
    const discovered = new Set(["projects", "skills", "users", "testimonials"]);
    expect(isAllowedBackupTable("projects", discovered)).toBe(true);
    expect(isAllowedBackupTable("testimonials", discovered)).toBe(true);
    expect(isAllowedBackupTable("users", discovered)).toBe(false);
    expect(isAllowedBackupTable("projects; DROP TABLE users;--", discovered)).toBe(false);
    expect(isAllowedBackupTable("nonexistent", discovered)).toBe(false);

    expect(formatTableLabel("blog_posts")).toBe("Blog Posts");
    expect(formatTableLabel("audit_logs")).toBe("Audit Logs");
    expect(formatTableLabel("custom_awards")).toBe("Custom Awards");
    expect(formatMediaFolderLabel("cv")).toBe("CV");
    expect(formatMediaFolderLabel("projects")).toBe("Projects");
    expect(formatMediaFolderLabel("team-photos")).toBe("Team Photos");

    const parsed = restoreBackupInputSchema.parse({
      mode: "merge",
      tables: {
        skills: [{ name: "Docker", level: "Expert", description: "Containers", category: "DevOps", orderIndex: 0 }],
      },
    });
    expect(parsed.tables.skills).toHaveLength(1);
  });

  it("returns FORBIDDEN for non-admin authenticated callers on admin procedures", async () => {
    const nonAdmin = {
      id: 2,
      openId: "regular-user",
      email: "user@example.com",
      name: "Regular",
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
      loginMethod: "password",
      role: "user" as const,
      tokenVersion: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastSignedIn: new Date().toISOString(),
    };
    const caller = appRouter.createCaller(createContext(nonAdmin));
    await expect(caller.portfolio.getAdminBlogPosts()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rate limits failed admin password logins after 5 attempts", async () => {
    const ip = "198.51.100.99";
    const caller = appRouter.createCaller(createContext(null, ip));
    for (let i = 0; i < 5; i++) {
      await expect(
        caller.auth.loginWithPassword({ email: "nobody@example.com", password: "wrong" })
      ).rejects.toThrow();
    }
    await expect(
      caller.auth.loginWithPassword({ email: "nobody@example.com", password: "wrong" })
    ).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("rejects invalid URLs and slugs on admin mutations", async () => {
    const adminUser = {
      id: 1,
      openId: "admin-user",
      email: "admin@example.com",
      name: "Admin",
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
      loginMethod: "password",
      role: "admin" as const,
      tokenVersion: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastSignedIn: new Date().toISOString(),
    };
    const caller = appRouter.createCaller(createContext(adminUser));
    await expect(
      caller.portfolio.upsertProject({
        title: "XSS Test",
        slug: "valid-slug",
        category: "DevOps",
        imageUrl: "javascript:alert(1)",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      caller.portfolio.upsertProject({
        title: "Bad Slug",
        slug: "not valid/slug!",
        category: "DevOps",
        imageUrl: "https://example.com/a.png",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
