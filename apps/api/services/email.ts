import crypto from "node:crypto";
import dns from "node:dns";
import nodemailer, { type Transporter } from "nodemailer";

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

let cachedTransporter: Transporter | null = null;
let cachedTransporterKey = "";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
}) {
  const config = getPortfolioEmailConfig();
  const domainPart = config.fromEmail.includes("@") ? config.fromEmail.split("@")[1] : "portfolio.local";
  const generatedMessageId = `<portfolio-msg-${params.contactMessageId}-${crypto.randomUUID()}@${domainPart}>`;

  const cleanBody = params.body.trim();
  const textParts = [cleanBody];
  if (params.includeOriginal && params.originalMessage) {
    const dateLabel = params.originalDate ? new Date(params.originalDate).toLocaleString() : "";
    textParts.push(
      "",
      `--- On ${dateLabel || "earlier"}, ${params.toName} wrote: ---`,
      params.originalMessage.trim()
    );
  }
  const text = textParts.join("\n");

  const quotedHtml =
    params.includeOriginal && params.originalMessage
      ? `
        <div style="margin-top: 20px; padding-left: 14px; border-left: 2px solid #d4d4d8; color: #52525b; font-size: 13px;">
          <div style="margin-bottom: 6px; font-size: 12px; color: #71717a;">
            On ${escapeHtml(params.originalDate ? new Date(params.originalDate).toLocaleString() : "earlier")}, ${escapeHtml(params.toName)} wrote:
          </div>
          <div style="white-space: pre-wrap;">${escapeHtml(params.originalMessage.trim())}</div>
        </div>
      `
      : "";

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #18181b; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 12px;">
      <div style="font-size: 14px; line-height: 1.65; color: #18181b; white-space: pre-wrap;">${escapeHtml(cleanBody)}</div>
      ${quotedHtml}
      <hr style="margin: 22px 0 14px; border: 0; border-top: 1px solid #e4e4e7;" />
      <p style="margin: 0; font-size: 12px; color: #71717a;">
        Sent by ${escapeHtml(config.fromName)} via Portfolio Mail. You can reply directly to this email.
      </p>
    </div>
  `;

  const result = await sendPortfolioEmail({
    to: params.toEmail,
    subject: params.subject,
    text,
    html,
    messageId: generatedMessageId,
    inReplyTo: params.inReplyTo,
    references: params.references,
  });

  return {
    ...result,
    messageId: result.messageId || generatedMessageId,
  };
}
