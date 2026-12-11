# Security Architecture & Hardening

This document summarizes the security controls enforced across the **Executive Tech Portfolio** API, database, and frontend.

---

## 1. Authentication & Session Management
- **Password Storage (`apps/api/services/password.ts`):** Salted asynchronous `scrypt` (`N=16384, r=8, p=1`, 64-byte derived key, 16-byte random salt) with `crypto.timingSafeEqual`.
- **Anti-Enumeration:** Unknown emails run a constant-time dummy `scrypt` verification and return the same generic error message.
- **Account Lockout:** 5 consecutive failed logins lock the account for 15 minutes and emit a security notification + audit log entry.
- **6-Digit Email OTP 2FA:** Generated via `crypto.randomInt`, stored as keyed `HMAC-SHA256(challengeId:code)` using `JWT_SECRET` (throws in production if `< 32` chars). Resending rotates `challengeId` without resetting cumulative attempt counts.
- **Fail-Closed Sessions (`apps/api/services/session.ts`):**
  - HS256 JWT stored in an `httpOnly`, `SameSite=Lax`, `Secure` (on HTTPS) cookie (`app_session_id`), valid for 7 days.
  - Every authenticated request verifies `user.tokenVersion === jwt.tv` **and** checks that `user_sessions.id` exists, has `status = 'active'`, and is unexpired. If the row is missing, revoked, expired, or the DB check fails, access is denied.
  - Admin logout revokes the session row in PostgreSQL, clears the cookie, and clears the client React Query cache (`queryClient.clear()`).

---

## 2. Distributed Rate Limiting & Anti-Abuse
- **PostgreSQL-Backed Rate Limits (`apps/api/middleware/security.ts`):** `consumeDbRateLimit` / `assertDbRateLimit` enforce atomic fixed-window limits across all Vercel serverless instances on:
  - Admin login (`5 / 15m`), OTP verify (`10 / 15m`), OTP resend (`4 / 5m`), password reset (`5 / 15m`)
  - Contact form (`5 / 1h`), Blog comments (`5 / 10m`), Blog/Comment reactions (`40 / 1h`, `10 / 1h` per item), Content opens (`30 / 1m`)
  - `/api/health/ready` (`30 / 1m`) and `/media/*` (`120 / 1m`)
- **Bot & Manipulation Protection:**
  - Invisible `website` honeypot field on Contact Form and Blog Comments.
  - Server-side `content_reactions` deduplication table keyed by hashed visitor fingerprint prevents client-controlled like/dislike inflation.

---

## 3. Input Validation, SSRF & XSS Protections
- **Strict Zod Schemas:** Every tRPC procedure validates types, string lengths, and formats with Zod.
- **Email Attachment SSRF & Local File Read Prevention:** `sanitizeEmailAttachmentUrl` rejects `file://`, local paths (`.env`, `/etc/passwd`), path traversal (`..`, `%2e%2e`, `\`), private IPs, and external domains — permitting only `/media/<valid-folder>/...` or HTTPS URLs on the configured Cloudinary account.
- **Media Proxy Hardening (`/media/*`):** Validates folder allowlist, rejects raw and URL-decoded path traversal and null bytes, enforces a 10-second `AbortSignal.timeout`, and applies a sandboxed CSP on active file types (such as SVG).
- **Zero `dangerouslySetInnerHTML`:** All public and admin views render text safely via React or sanitized Markdown. External links are sanitized with `getSafeHref()` (blocking `javascript:`, `data:`, `vbscript:`, and protocol-relative URLs).
- **Friendly Error Masking (`friendlyError.ts`):** Technical stack traces, SQL errors, and environment variable names are stripped before displaying toast messages.

---

## 4. Security Headers & Enforced CSP
Applied in both Express (`apps/api/middleware/security.ts`) and Vercel Edge (`vercel.json`):
- `Content-Security-Policy` *(enforced)*
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `Cross-Origin-Opener-Policy: same-origin`
- `Strict-Transport-Security: max-age=15552000; includeSubDomains` (production)

---

## 5. Auditability & Backup Protections
- **Append-Only Audit Logs:** All authentication events, admin CRUD mutations (with before/after diffs), backups, and CV downloads are logged to `audit_logs` with redacted sensitive fields.
- **Protected Tables:** `users`, `user_sessions`, `rate_limits`, and `content_reactions` are excluded from Backup & Restore. `audit_logs` is additionally blocked from deletion or overwrite during restore.
- **Cron Endpoint Protection:** `/api/cron/cleanup` requires `Authorization: Bearer <CRON_SECRET>` verified in constant time (`verifyBearerSecret`).
