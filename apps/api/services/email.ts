import crypto from "node:crypto";
import dns from "node:dns";
import nodemailer, { type Transporter } from "nodemailer";
import type { ContactMessageAttachment } from "../../../drizzle/schema";
import { resolveMediaDownloadUrl } from "./cloudinary";
import { sanitizeEmailAttachmentUrl } from "../middleware/security";

// Prefer IPv4 to avoid 5-10s IPv6 connection fallback stalls on Linux/ISP networks
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore on runtimes that don't support setDefaultResultOrder
}

export type PortfolioEmailProvider = "smtp" | "resend" | "none";

export type PortfolioEmailConfig = {
  configured: boolean;
  provider: PortfolioEmailProvider;
  fromName: string;
  fromEmail: string;
  fromFormatted: string;
  imapConfigured: boolean;
};

export type EmailProfileSignature = {
  name?: string | null;
  title?: string | null;
  email?: string | null;
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  twitterUrl?: string | null;
  portfolioUrl?: string | null;
};

let cachedTransporter: Transporter | null = null;
let cachedTransporterKey = "";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeHttpUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

/**
 * Safely converts basic inline Markdown (**bold**, *italic*, `code`, [label](url))
 * into clean email-safe HTML after escaping all raw HTML.
 */
function renderEmailMarkdownHtml(raw: string): string {
  let safe = escapeHtml(raw.trim());
  safe = safe.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" style="color:#18181b;text-decoration:underline;font-weight:500;">$1</a>'
  );
  safe = safe.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  safe = safe.replace(
    /`([^`\n]+)`/g,
    '<code style="background:#f4f4f5;border:1px solid #e4e4e7;border-radius:4px;padding:1px 5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;">$1</code>'
  );
  return safe.replace(/\r?\n/g, "<br />");
}

function getSmtpConfig() {
  const host = process.env.PORTFOLIO_SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.PORTFOLIO_SMTP_PORT?.trim() || "465");
  const user = process.env.PORTFOLIO_SMTP_USER?.trim() || "";
  const pass = process.env.PORTFOLIO_SMTP_PASS?.trim() || "";
  const fromName = process.env.PORTFOLIO_FROM_NAME?.trim() || "Portfolio";
  return {
    configured: Boolean(user && pass),
    host,
    port: Number.isFinite(port) && port > 0 ? port : 465,
    user,
    pass,
    fromName,
  };
}

function getPooledTransporter(smtp: ReturnType<typeof getSmtpConfig>): Transporter {
  const key = `${smtp.host}:${smtp.port}:${smtp.user}:${crypto
    .createHash("sha256")
    .update(smtp.pass)
    .digest("hex")
    .slice(0, 12)}`;

  if (cachedTransporter && cachedTransporterKey === key) {
    return cachedTransporter;
  }

  if (cachedTransporter) {
    try {
      cachedTransporter.close();
    } catch {
      // ignore close errors
    }
  }

  cachedTransporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    pool: true,
    maxConnections: 3,
    maxMessages: 100,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 8_000,
    socketTimeout: 12_000,
  });
  cachedTransporterKey = key;
  return cachedTransporter;
}

function resetPooledTransporter() {
  if (cachedTransporter) {
    try {
      cachedTransporter.close();
    } catch {
      // ignore
    }
  }
  cachedTransporter = null;
  cachedTransporterKey = "";
}

function getResendConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim() || "";
  const fromRaw =
    process.env.PORTFOLIO_FROM_EMAIL?.trim() ||
    process.env.ALERT_FROM_EMAIL?.trim() ||
    "Portfolio <onboarding@resend.dev>";
  return {
    configured: Boolean(apiKey),
    apiKey,
    fromRaw,
  };
}

export function getPortfolioEmailConfig(): PortfolioEmailConfig {
  const smtp = getSmtpConfig();
  if (smtp.configured) {
    return {
      configured: true,
      provider: "smtp",
      fromName: smtp.fromName,
      fromEmail: smtp.user,
      fromFormatted: `${smtp.fromName} <${smtp.user}>`,
      imapConfigured: true,
    };
  }

  const resend = getResendConfig();
  if (resend.configured) {
    const emailMatch = resend.fromRaw.match(/<([^>]+)>/);
    const fromEmail = emailMatch ? emailMatch[1].trim() : resend.fromRaw;
    const fromName = emailMatch
      ? resend.fromRaw.replace(/<[^>]+>/, "").replace(/^["']|["']$/g, "").trim() || "Portfolio"
      : "Portfolio";
    return {
      configured: true,
      provider: "resend",
      fromName,
      fromEmail,
      fromFormatted: resend.fromRaw,
      imapConfigured: false,
    };
  }

  return {
    configured: false,
    provider: "none",
    fromName: "Portfolio",
    fromEmail: "",
    fromFormatted: "",
    imapConfigured: false,
  };
}

export async function sendPortfolioEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  messageId?: string;
  inReplyTo?: string;
  references?: string[];
  attachments?: Array<{ filename: string; path: string; contentType?: string }>;
}): Promise<{ sent: boolean; messageId?: string; fromEmail: string; fromName: string; error?: string }> {
  const smtp = getSmtpConfig();
  if (smtp.configured) {
    try {
      const transporter = getPooledTransporter(smtp);
      const info = await transporter.sendMail({
        from: `"${smtp.fromName.replace(/"/g, "")}" <${smtp.user}>`,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
        ...(params.messageId ? { messageId: params.messageId } : {}),
        ...(params.inReplyTo ? { inReplyTo: params.inReplyTo } : {}),
        ...(params.references?.length ? { references: params.references } : {}),
        ...(params.attachments?.length ? { attachments: params.attachments } : {}),
      });

      return {
        sent: true,
        messageId: info.messageId || params.messageId,
        fromEmail: smtp.user,
        fromName: smtp.fromName,
      };
    } catch (err) {
      resetPooledTransporter();
      const message = err instanceof Error ? err.message : "SMTP send failed";
      console.warn("[Email] SMTP send failed:", message);
      return {
        sent: false,
        fromEmail: smtp.user,
        fromName: smtp.fromName,
        error: message,
      };
    }
  }

  const resend = getResendConfig();
  if (resend.configured) {
    const config = getPortfolioEmailConfig();
    try {
      const headers: Record<string, string> = {};
      if (params.inReplyTo) headers["In-Reply-To"] = params.inReplyTo;
      if (params.references?.length) headers["References"] = params.references.join(" ");

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resend.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: resend.fromRaw,
          to: [params.to],
          subject: params.subject,
          text: params.text,
          html: params.html,
          ...(Object.keys(headers).length ? { headers } : {}),
          ...(params.attachments?.length
            ? {
                attachments: params.attachments.map(a => ({
                  filename: a.filename,
                  path: a.path,
                })),
              }
            : {}),
        }),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        console.warn("[Email] Resend API failed:", res.status, errBody);
        return {
          sent: false,
          fromEmail: config.fromEmail,
          fromName: config.fromName,
          error: `Email provider returned ${res.status}`,
        };
      }
      return {
        sent: true,
        messageId: params.messageId,
        fromEmail: config.fromEmail,
        fromName: config.fromName,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Network error";
      console.warn("[Email] Resend send failed:", message);
      return {
        sent: false,
        fromEmail: config.fromEmail,
        fromName: config.fromName,
        error: message,
      };
    }
  }

  return {
    sent: false,
    fromEmail: "",
    fromName: "Portfolio",
    error: "Portfolio email is not configured. Set PORTFOLIO_SMTP_USER and PORTFOLIO_SMTP_PASS (or RESEND_API_KEY).",
  };
}

function buildSocialLinks(profile?: EmailProfileSignature) {
  const items: Array<{ label: string; iconUrl: string; accent: string; url: string }> = [];
  const github = sanitizeHttpUrl(profile?.githubUrl);
  const linkedin = sanitizeHttpUrl(profile?.linkedinUrl);
  const youtube = sanitizeHttpUrl(profile?.twitterUrl);
  const portfolio = sanitizeHttpUrl(profile?.portfolioUrl) || "https://dilumtharinda.tech/";

  if (linkedin) {
    items.push({
      label: "LinkedIn",
      iconUrl: "https://img.icons8.com/color/96/linkedin.png",
      accent: "#0A66C2",
      url: linkedin,
    });
  }
  if (github) {
    items.push({
      label: "GitHub",
      iconUrl: "https://img.icons8.com/fluency/96/github.png",
      accent: "#24292F",
      url: github,
    });
  }
  if (youtube) {
    items.push({
      label: "YouTube",
      iconUrl: "https://img.icons8.com/color/96/youtube-play.png",
      accent: "#FF0000",
      url: youtube,
    });
  }
  items.push({
    label: "Portfolio",
    iconUrl: "https://img.icons8.com/fluency/96/domain.png",
    accent: "#0284C7",
    url: portfolio,
  });

  return items;
}

export async function sendPortfolioReplyEmail(params: {
  contactMessageId: number;
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  includeOriginal: boolean;
  originalMessage?: string;
  originalDate?: string;
  inReplyTo?: string;
  references?: string[];
  attachments?: ContactMessageAttachment[];
  profile?: EmailProfileSignature;
}) {
  const config = getPortfolioEmailConfig();
  const domainPart = config.fromEmail.includes("@") ? config.fromEmail.split("@")[1] : "portfolio.local";
  const generatedMessageId = `<portfolio-msg-${params.contactMessageId}-${crypto.randomUUID()}@${domainPart}>`;

  const senderDisplayName = params.profile?.name?.trim() || config.fromName || "Portfolio";
  const senderTitle = params.profile?.title?.trim() || "";
  const socialLinks = buildSocialLinks(params.profile);
  const cleanBody = params.body.trim();

  // Plain-text version
  const textParts = [cleanBody];
  if (params.attachments?.length) {
    textParts.push(
      "",
      `Attachments (${params.attachments.length}):`,
      ...params.attachments.map(a => `- ${a.name}`)
    );
  }
  textParts.push("", "---", senderDisplayName);
  if (senderTitle) textParts.push(senderTitle);
  if (socialLinks.length > 0) {
    textParts.push("", ...socialLinks.map(s => `${s.label}: ${s.url}`));
  }
  if (params.includeOriginal && params.originalMessage) {
    const dateLabel = params.originalDate ? new Date(params.originalDate).toLocaleString() : "";
    textParts.push(
      "",
      `--- On ${dateLabel || "earlier"}, ${params.toName} wrote: ---`,
      params.originalMessage.trim()
    );
  }
  const text = textParts.join("\n");

  // HTML version: clean, executive monochrome layout (email-client safe table structure)
  const quotedHtml =
    params.includeOriginal && params.originalMessage
      ? `
        <div style="margin-top:24px;padding:14px 16px;border-left:3px solid #d4d4d8;background:#fafafa;border-radius:0 8px 8px 0;color:#52525b;font-size:13px;line-height:1.55;">
          <div style="margin-bottom:6px;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;color:#71717a;">
            On ${escapeHtml(params.originalDate ? new Date(params.originalDate).toLocaleString() : "earlier")}, ${escapeHtml(params.toName)} wrote
          </div>
          <div style="white-space:pre-wrap;">${escapeHtml(params.originalMessage.trim())}</div>
        </div>
      `
      : "";

  const socialButtonsHtml =
    socialLinks.length > 0
      ? `
        <div style="margin-top:16px;line-height:1;">
          ${socialLinks
            .map(
              item => `
                <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:0 8px 8px 0;padding:7px 13px;border-radius:10px;border:1px solid #d4d4d8;background:#ffffff;color:#18181b;font-size:13px;font-weight:600;text-decoration:none;white-space:nowrap;vertical-align:middle;">
                  <img src="${item.iconUrl}" alt="${escapeHtml(item.label)}" width="24" height="24" style="display:inline-block;width:24px;height:24px;vertical-align:middle;margin-right:7px;border:0;border-radius:4px;background:#ffffff;" /><span style="vertical-align:middle;color:#18181b;">${escapeHtml(item.label)}</span>
                </a>
              `
            )
            .join("")}
        </div>
      `
      : "";

  const html = `
    <div style="margin:0;padding:24px 12px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:14px;overflow:hidden;">
        <!-- Header -->
        <tr>
          <td style="padding:20px 26px;background:#18181b;color:#ffffff;">
            <div style="font-size:16px;font-weight:700;letter-spacing:-0.01em;color:#ffffff;">${escapeHtml(senderDisplayName)}</div>
            ${senderTitle ? `<div style="margin-top:3px;font-size:12px;color:#a1a1aa;">${escapeHtml(senderTitle)}</div>` : ""}
          </td>
        </tr>
        <!-- Body -->
        <tr>
          <td style="padding:26px;color:#18181b;font-size:14px;line-height:1.7;">
            <div>${renderEmailMarkdownHtml(cleanBody)}</div>
            ${quotedHtml}
          </td>
        </tr>
        <!-- Signature & Dynamic Social Links Footer -->
        <tr>
          <td style="padding:20px 26px;background:#fafafa;border-top:1px solid #e4e4e7;">
            <div style="font-size:13px;font-weight:700;color:#18181b;">${escapeHtml(senderDisplayName)}</div>
            ${senderTitle ? `<div style="margin-top:2px;font-size:12px;color:#52525b;">${escapeHtml(senderTitle)}</div>` : ""}
            ${socialButtonsHtml}
            <p style="margin:14px 0 0;font-size:11px;color:#71717a;">
              You can reply directly to this email — your response will arrive straight in my portfolio inbox.
            </p>
          </td>
        </tr>
      </table>
    </div>
  `;

  const mailAttachments = (params.attachments ?? [])
    .map(att => {
      const safeUrl = sanitizeEmailAttachmentUrl(att.url);
      if (!safeUrl) return null;
      const resolvedPath = resolveMediaDownloadUrl(safeUrl);
      if (!/^https:\/\//i.test(resolvedPath)) return null;
      return {
        filename: att.name,
        path: resolvedPath,
        ...(att.contentType ? { contentType: att.contentType } : {}),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const result = await sendPortfolioEmail({
    to: params.toEmail,
    subject: params.subject,
    text,
    html,
    messageId: generatedMessageId,
    inReplyTo: params.inReplyTo,
    references: params.references,
    ...(mailAttachments.length > 0 ? { attachments: mailAttachments } : {}),
  });

  return {
    ...result,
    messageId: result.messageId || generatedMessageId,
  };
}

export async function sendLoginOtpEmail(params: {
  to: string;
  ownerName: string;
  code: string;
  purpose: "login" | "reset" | "change_password" | "change_email";
  ip?: string;
  deviceSummary?: string;
}): Promise<{ sent: boolean; error?: string }> {
  const isReset = params.purpose === "reset";
  const isChangePassword = params.purpose === "change_password";
  const isChangeEmail = params.purpose === "change_email";
  const subject = isReset
    ? `[Portfolio Admin] Password Reset Code: ${params.code}`
    : isChangePassword
      ? `[Portfolio Admin] Confirm Password Change Code: ${params.code}`
      : isChangeEmail
        ? `[Portfolio Admin] Confirm Email Change Code: ${params.code}`
        : `[Portfolio Admin] Your Sign-In Verification Code: ${params.code}`;
  const heading = isReset
    ? "Password Reset Verification"
    : isChangePassword
      ? "Confirm Password Change"
      : isChangeEmail
        ? "Confirm Account Email Change"
        : "Admin Sign-In Verification";
  const intro = isReset
    ? "Use the 6-digit security code below to reset your Portfolio Admin password."
    : isChangePassword
      ? "Use the 6-digit security code below to confirm changing your Portfolio Admin password."
      : isChangeEmail
        ? "Use the 6-digit security code below to confirm updating your Portfolio Admin login or OTP delivery email."
        : "Use the 6-digit verification code below to finish signing in to your Portfolio Admin dashboard.";

  const cleanIp = params.ip ? params.ip.replace(/^::ffff:/i, "") : undefined;
  const text = [
    heading,
    "",
    `Hi ${params.ownerName},`,
    intro,
    "",
    `Verification Code: ${params.code}`,
    "This code expires in 5 minutes.",
    "",
    params.deviceSummary ? `Device: ${params.deviceSummary}` : "",
    cleanIp ? `IP Address: ${cleanIp}` : "",
    "",
    "If you did not request this code, ignore this email and consider changing your password.",
  ]
    .filter(Boolean)
    .join("\n");

  const html = `
    <div style="margin:0;padding:24px 12px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:14px;overflow:hidden;">
        <tr>
          <td style="padding:20px 24px;background:#18181b;color:#ffffff;">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#a1a1aa;">Portfolio Admin Security</div>
            <div style="margin-top:4px;font-size:17px;font-weight:700;color:#ffffff;">${escapeHtml(heading)}</div>
          </td>
        </tr>
        <tr>
          <td style="padding:24px;color:#18181b;font-size:14px;line-height:1.6;">
            <p style="margin:0 0 10px;">Hi ${escapeHtml(params.ownerName)},</p>
            <p style="margin:0 0 20px;color:#3f3f46;">${escapeHtml(intro)}</p>
            <div style="margin:0 auto 20px;padding:18px 16px;text-align:center;background:#fafafa;border:1px solid #d4d4d8;border-radius:12px;">
              <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:28px;font-weight:800;letter-spacing:0.26em;padding-left:0.26em;white-space:nowrap;color:#18181b;">${escapeHtml(params.code)}</div>
              <div style="margin-top:8px;font-size:12px;color:#71717a;">Expires in 5 minutes · Single use</div>
            </div>
            ${
              params.deviceSummary || cleanIp
                ? `<div style="padding:12px 14px;background:#fafafa;border-radius:8px;border:1px solid #e4e4e7;font-size:12px;color:#52525b;">
                    ${params.deviceSummary ? `<div><strong>Device:</strong> ${escapeHtml(params.deviceSummary)}</div>` : ""}
                    ${cleanIp ? `<div style="margin-top:3px;"><strong>IP Address:</strong> ${escapeHtml(cleanIp)}</div>` : ""}
                  </div>`
                : ""
            }
            <p style="margin:18px 0 0;font-size:12px;color:#71717a;">
              If you did not initiate this request, you can safely ignore this email.
            </p>
          </td>
        </tr>
      </table>
    </div>
  `;

  const result = await sendPortfolioEmail({
    to: params.to,
    subject,
    text,
    html,
  });
  return { sent: result.sent, error: result.error };
}
