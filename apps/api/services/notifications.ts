import { eq } from "drizzle-orm";
import { appSettings, notifications } from "../../../drizzle/schema";
import { getDb } from "../models/db";

export type NotificationType = "message" | "comment" | "security" | "system";

export type NotificationSettings = {
  alertEmail: string;
  emailEnabled: boolean;
  events: {
    message: boolean;
    comment: boolean;
    security: boolean;
    system: boolean;
  };
};

const SETTINGS_KEY = "notification_settings";

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  alertEmail: "",
  emailEnabled: true,
  events: {
    message: true,
    comment: true,
    security: true,
    system: false,
  },
};

export function isEmailServiceConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  try {
    const db = await getDb();
    const [row] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, SETTINGS_KEY))
      .limit(1);
    if (!row?.value) return { ...DEFAULT_NOTIFICATION_SETTINGS, events: { ...DEFAULT_NOTIFICATION_SETTINGS.events } };
    const parsed = JSON.parse(row.value) as Partial<NotificationSettings>;
    return {
      alertEmail: typeof parsed.alertEmail === "string" ? parsed.alertEmail.trim() : "",
      emailEnabled: typeof parsed.emailEnabled === "boolean" ? parsed.emailEnabled : true,
      events: {
        message: parsed.events?.message ?? true,
        comment: parsed.events?.comment ?? true,
        security: parsed.events?.security ?? true,
        system: parsed.events?.system ?? false,
      },
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_SETTINGS, events: { ...DEFAULT_NOTIFICATION_SETTINGS.events } };
  }
}

export async function saveNotificationSettings(next: NotificationSettings): Promise<NotificationSettings> {
  const db = await getDb();
  const clean: NotificationSettings = {
    alertEmail: next.alertEmail.trim(),
    emailEnabled: Boolean(next.emailEnabled),
    events: {
      message: Boolean(next.events.message),
      comment: Boolean(next.events.comment),
      security: Boolean(next.events.security),
      system: Boolean(next.events.system),
    },
  };
  await db
    .insert(appSettings)
    .values({
      key: SETTINGS_KEY,
      value: JSON.stringify(clean),
      updatedAt: new Date().toISOString(),
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value: JSON.stringify(clean),
        updatedAt: new Date().toISOString(),
      },
    });
  return clean;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function sendResendEmail(params: {
  to: string;
  subject: string;
  title: string;
  subtitle?: string | null;
  body?: string | null;
  type: NotificationType;
}): Promise<{ sent: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, error: "RESEND_API_KEY is not configured on the server." };
  }
  const from = process.env.ALERT_FROM_EMAIL?.trim() || "Portfolio Alerts <onboarding@resend.dev>";
  const typeLabel = params.type.charAt(0).toUpperCase() + params.type.slice(1);

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111; background: #fff; border: 1px solid #e4e4e7; border-radius: 12px;">
      <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #71717a; margin-bottom: 8px;">
        Portfolio Admin · ${escapeHtml(typeLabel)} Alert
      </div>
      <h2 style="margin: 0 0 6px; font-size: 18px; color: #111;">${escapeHtml(params.title)}</h2>
      ${params.subtitle ? `<p style="margin: 0 0 14px; font-size: 13px; color: #52525b;">${escapeHtml(params.subtitle)}</p>` : ""}
      ${params.body ? `<div style="padding: 14px; background: #f4f4f5; border-radius: 8px; font-size: 14px; line-height: 1.5; color: #18181b; white-space: pre-wrap;">${escapeHtml(params.body)}</div>` : ""}
      <p style="margin: 18px 0 0; font-size: 12px; color: #71717a;">
        Sent from your Portfolio Admin notification system.
      </p>
    </div>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.warn("[Notifications] Resend API failed:", res.status, errBody);
      return { sent: false, error: `Email provider returned ${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    console.warn("[Notifications] Failed to send email:", err);
    return { sent: false, error: err instanceof Error ? err.message : "Network error" };
  }
}

export async function sendTestAlertEmail(toEmail: string): Promise<{ sent: boolean; error?: string }> {
  return sendResendEmail({
    to: toEmail.trim(),
    subject: "[Portfolio Admin] Test Notification Email",
    title: "Email Alerts Connected",
    subtitle: "Your personal alert email is working properly.",
    body: "You will now receive important alerts for the notification types enabled in your Portfolio Admin Notification Settings.",
    type: "system",
  });
}

/**
 * Persists an in-app admin notification and optionally dispatches an email alert
 * to the configured personal alert email. Never throws to callers.
 */
export async function createNotification(input: {
  type: NotificationType;
  title: string;
  subtitle?: string | null;
  body?: string | null;
  targetSection?: "messages" | "blog" | "audit" | "database" | "overview";
  resourceId?: string | number | null;
}): Promise<void> {
  try {
    const db = await getDb();
    await db.insert(notifications).values({
      type: input.type,
      title: input.title.slice(0, 255),
      subtitle: input.subtitle ? input.subtitle.slice(0, 255) : null,
      body: input.body ? input.body.slice(0, 1000) : null,
      targetSection: input.targetSection ?? null,
      resourceId: input.resourceId != null ? String(input.resourceId).slice(0, 64) : null,
      read: false,
      archived: false,
    });

    const settings = await getNotificationSettings();
    if (
      settings.emailEnabled &&
      settings.alertEmail &&
      settings.events[input.type] &&
      isEmailServiceConfigured()
    ) {
      void sendResendEmail({
        to: settings.alertEmail,
        subject: `[Portfolio] ${input.title}`,
        title: input.title,
        subtitle: input.subtitle,
        body: input.body,
        type: input.type,
      });
    }
  } catch (err) {
    console.warn("[Notifications] Failed to record notification:", err);
  }
}
