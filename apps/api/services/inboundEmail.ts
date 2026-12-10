import crypto from "node:crypto";
import dns from "node:dns";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { desc, eq } from "drizzle-orm";
import { appSettings, contactMessages, type ContactMessageAttachment, type ContactMessageReply } from "../../../drizzle/schema";
import { getDb } from "../models/db";
import { uploadBufferToCloudinary } from "./cloudinary";
import { createNotification } from "./notifications";

// Prefer IPv4 to avoid 5-10s IPv6 connection fallback stalls on Linux/ISP networks
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore on runtimes that don't support setDefaultResultOrder
}

const SYNC_STATE_KEY = "email_inbound_sync_state";
const AUTO_SYNC_COOLDOWN_MS = 10_000;
const MAX_MESSAGES_PER_SYNC = 40;

type SyncState = {
  lastSyncedAt: string;
  lastUid?: number;
  uidValidity?: string;
};

export type InboundSyncResult = {
  syncedCount: number;
  checkedCount: number;
  skipped: boolean;
  lastSyncedAt: string | null;
  error?: string;
};

let activeSyncPromise: Promise<InboundSyncResult> | null = null;

function normalizeSubject(subject: string): string {
  return subject
    .replace(/^(\s*(re|fwd|fw)\s*:\s*)+/i, "")
    .trim()
    .toLowerCase();
}

function normalizeMessageId(id?: string | null): string {
  if (!id) return "";
  return id.trim().replace(/^<|>$/g, "").toLowerCase();
}

function extractHeaderMessageIds(headersBuf?: Buffer): string[] {
  if (!headersBuf || headersBuf.length === 0) return [];
  const text = headersBuf.toString("utf8");
  const matches = text.match(/<[^<>\s]+>/g);
  return matches ? matches.map(m => normalizeMessageId(m)).filter(Boolean) : [];
}

/**
 * Strips quoted reply history from plain-text email bodies so only the
 * visitor's fresh reply text is stored in the conversation thread.
 */
export function stripQuotedReplyText(raw: string): string {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const kept: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^On .+ wrote:\s*$/i.test(trimmed)) break;
    if (/^On .+, .+ <[^>]+> wrote:\s*$/i.test(trimmed)) break;
    if (/^-{2,}\s*Original Message\s*-{2,}$/i.test(trimmed)) break;
    if (/^---\s*On .+, .+ wrote:\s*---$/i.test(trimmed)) break;
    if (/^From:\s+.+/i.test(trimmed) && i > 0 && lines.slice(i, i + 4).some(l => /^Sent:|^Date:/i.test(l.trim()))) {
      break;
    }
    if (trimmed.startsWith(">")) {
      if (kept.some(l => l.trim().length > 0)) break;
      continue;
    }

    kept.push(line);
  }

  const cleaned = kept.join("\n").trim();
  return cleaned || raw.trim();
}

async function getSyncState(): Promise<SyncState | null> {
  try {
    const db = await getDb();
    const [row] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, SYNC_STATE_KEY))
      .limit(1);
    if (!row?.value) return null;
    const parsed = JSON.parse(row.value) as Partial<SyncState>;
    if (typeof parsed.lastSyncedAt !== "string") return null;
    return {
      lastSyncedAt: parsed.lastSyncedAt,
      lastUid: typeof parsed.lastUid === "number" ? parsed.lastUid : undefined,
      uidValidity: typeof parsed.uidValidity === "string" ? parsed.uidValidity : undefined,
    };
  } catch {
    return null;
  }
}

async function saveSyncState(state: SyncState): Promise<void> {
  try {
    const db = await getDb();
    await db
      .insert(appSettings)
      .values({
        key: SYNC_STATE_KEY,
        value: JSON.stringify(state),
        updatedAt: state.lastSyncedAt,
      })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: {
          value: JSON.stringify(state),
          updatedAt: state.lastSyncedAt,
        },
      });
  } catch (err) {
    console.warn("[InboundEmail] Could not save sync state:", err);
  }
}

async function runInboundSync(force: boolean): Promise<InboundSyncResult> {
  const user = process.env.PORTFOLIO_SMTP_USER?.trim() || "";
  const pass = process.env.PORTFOLIO_SMTP_PASS?.trim() || "";
  if (!user || !pass) {
    return {
      syncedCount: 0,
      checkedCount: 0,
      skipped: true,
      lastSyncedAt: null,
      error: "Portfolio Gmail credentials (PORTFOLIO_SMTP_USER / PORTFOLIO_SMTP_PASS) are not configured.",
    };
  }

  const state = await getSyncState();
  if (!force && state?.lastSyncedAt) {
    const elapsed = Date.now() - new Date(state.lastSyncedAt).getTime();
    if (elapsed >= 0 && elapsed < AUTO_SYNC_COOLDOWN_MS) {
      return {
        syncedCount: 0,
        checkedCount: 0,
        skipped: true,
        lastSyncedAt: state.lastSyncedAt,
      };
    }
  }

  const host = process.env.PORTFOLIO_IMAP_HOST?.trim() || "imap.gmail.com";
  const port = Number(process.env.PORTFOLIO_IMAP_PORT?.trim() || "993");

  const db = await getDb();
  const existingMessages = await db
    .select()
    .from(contactMessages)
    .orderBy(desc(contactMessages.createdAt))
    .limit(200);

  if (existingMessages.length === 0) {
    const nowIso = new Date().toISOString();
    await saveSyncState({ ...state, lastSyncedAt: nowIso });
    return { syncedCount: 0, checkedCount: 0, skipped: false, lastSyncedAt: nowIso };
  }

  // Fast lookup maps for thread matching and deduplication
  const knownReplyMsgIds = new Set<string>();
  const msgByReplyId = new Map<string, typeof existingMessages[number]>();
  const msgsByEmail = new Map<string, Array<typeof existingMessages[number]>>();

  for (const msg of existingMessages) {
    const emailKey = msg.email.trim().toLowerCase();
    const list = msgsByEmail.get(emailKey) ?? [];
    list.push(msg);
    msgsByEmail.set(emailKey, list);

    const replies = Array.isArray(msg.replies) ? msg.replies : [];
    for (const r of replies) {
      const norm = normalizeMessageId(r.messageId);
      if (norm) {
        knownReplyMsgIds.add(norm);
        msgByReplyId.set(norm, msg);
      }
    }
  }

  const client = new ImapFlow({
    host,
    port: Number.isFinite(port) && port > 0 ? port : 993,
    secure: true,
    auth: { user, pass },
    logger: false,
    connectionTimeout: 10_000,
    greetingTimeout: 8_000,
    socketTimeout: 12_000,
  });

  let syncedCount = 0;
  let checkedCount = 0;
  let highestUid = state?.lastUid ?? 0;
  let currentUidValidity: string | undefined;
  const pendingNotifications: Array<Parameters<typeof createNotification>[0]> = [];

  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");

    try {
      const mailbox = client.mailbox;
      const uidValidityStr = mailbox && typeof mailbox === "object" ? String(mailbox.uidValidity) : undefined;
      const uidNext = mailbox && typeof mailbox === "object" ? Number(mailbox.uidNext || 0) : 0;
      const canUseIncrementalUid =
        Boolean(uidValidityStr) &&
        uidValidityStr === state?.uidValidity &&
        typeof state?.lastUid === "number" &&
        state.lastUid > 0;

      currentUidValidity = uidValidityStr;

      // Instant short-circuit: no new emails have arrived in INBOX since last sync
      if (canUseIncrementalUid && uidNext > 0 && (state?.lastUid ?? 0) >= uidNext - 1) {
        const nowIso = new Date().toISOString();
        await saveSyncState({
          lastSyncedAt: nowIso,
          lastUid: state?.lastUid,
          uidValidity: uidValidityStr,
        });
        return { syncedCount: 0, checkedCount: 0, skipped: false, lastSyncedAt: nowIso };
      }

      // Determine candidate UIDs
      let candidateRange: string | number[] | null = null;
      if (canUseIncrementalUid && state?.lastUid) {
        candidateRange = `${state.lastUid + 1}:*`;
      } else {
        const sinceDate = new Date(Date.now() - 14 * 86_400_000);
        const searchResult = await client.search({ since: sinceDate }, { uid: true });
        const uids = Array.isArray(searchResult) ? searchResult : [];
        const recentUids = uids.slice(-MAX_MESSAGES_PER_SYNC);
        if (recentUids.length > 0) {
          candidateRange = recentUids;
        }
      }

      if (candidateRange) {
        // PHASE 1: Single batched lightweight fetch (envelopes + threading headers only, NO bodies/attachments)
        const headersList = await client.fetchAll(
          candidateRange,
          {
            uid: true,
            envelope: true,
            headers: ["in-reply-to", "references"],
          },
          { uid: true }
        );

        const matchedByUid = new Map<number, typeof existingMessages[number]>();

        for (const item of headersList) {
          if (item.uid > highestUid) highestUid = item.uid;
          // Ignore the last known UID if IMAP returned it for `lastUid+1:*`
          if (canUseIncrementalUid && state?.lastUid && item.uid <= state.lastUid) continue;

          checkedCount += 1;
          const env = item.envelope;
          if (!env) continue;

          const incomingMsgId = normalizeMessageId(env.messageId);
          if (incomingMsgId && knownReplyMsgIds.has(incomingMsgId)) continue;

          const fromAddr = (env.from?.[0]?.address || "").trim().toLowerCase();
          if (!fromAddr || fromAddr === user.toLowerCase()) continue;

          // 1. Match via In-Reply-To / References headers
          let targetMsg: typeof existingMessages[number] | undefined;
          const refIds = new Set<string>();
          if (env.inReplyTo) refIds.add(normalizeMessageId(env.inReplyTo));
          for (const id of extractHeaderMessageIds(item.headers)) refIds.add(id);

          for (const ref of Array.from(refIds)) {
            if (ref && msgByReplyId.has(ref)) {
              targetMsg = msgByReplyId.get(ref);
              break;
            }
          }

          // 2. Fallback: match by visitor email + subject (Re: stripped)
          if (!targetMsg) {
            const candidates = msgsByEmail.get(fromAddr);
            if (candidates && candidates.length > 0) {
              const incomingSubj = normalizeSubject(env.subject || "");
              targetMsg =
                candidates.find(c => normalizeSubject(c.subject) === incomingSubj) ??
                (candidates.length === 1 ? candidates[0] : undefined);
            }
          }

          if (targetMsg) {
            matchedByUid.set(item.uid, targetMsg);
          }
        }

        // PHASE 2: Download full email source ONLY for the matched visitor replies (usually 0-2 emails)
        const matchedUids = Array.from(matchedByUid.keys());
        if (matchedUids.length > 0) {
          const fullMessages = await client.fetchAll(
            matchedUids,
            { uid: true, source: true },
            { uid: true }
          );

          for (const fetched of fullMessages) {
            if (!fetched.source) continue;
            const targetMsg = matchedByUid.get(fetched.uid);
            if (!targetMsg) continue;

            const parsed = await simpleParser(fetched.source);
            const incomingMsgId = normalizeMessageId(parsed.messageId);
            if (incomingMsgId && knownReplyMsgIds.has(incomingMsgId)) continue;

            const fromEntry = parsed.from?.value?.[0];
            const senderEmail = (fromEntry?.address || targetMsg.email).trim().toLowerCase();
            const senderName = (fromEntry?.name || "").trim() || targetMsg.name;

            const rawText =
              (parsed.text && parsed.text.trim()) ||
              (typeof parsed.html === "string"
                ? parsed.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
                : "");

            // Upload inbound email attachments (up to 5 files, max 10 MB each) to Cloudinary
            const savedAttachments: ContactMessageAttachment[] = [];
            if (Array.isArray(parsed.attachments) && parsed.attachments.length > 0) {
              const eligible = parsed.attachments
                .filter(att => att.content && att.content.length > 0 && att.content.length <= 10 * 1024 * 1024)
                .slice(0, 5);
              for (const att of eligible) {
                const fileName = att.filename || `attachment-${savedAttachments.length + 1}`;
                const uploaded = await uploadBufferToCloudinary({
                  folder: "message_attachments",
                  filename: fileName,
                  buffer: att.content,
                  contentType: att.contentType,
                });
                if (uploaded) {
                  savedAttachments.push({
                    name: fileName,
                    url: uploaded.url,
                    contentType: att.contentType || undefined,
                    size: uploaded.bytes,
                  });
                }
              }
            }

            if (!rawText && savedAttachments.length === 0) continue;

            const cleanedBody = rawText
              ? stripQuotedReplyText(rawText).slice(0, 8000)
              : `[Attached ${savedAttachments.length} ${savedAttachments.length === 1 ? "file" : "files"}]`;
            const sentAt = (parsed.date instanceof Date ? parsed.date : new Date()).toISOString();
            const subject = (parsed.subject || `Re: ${targetMsg.subject}`).slice(0, 255);

            const newReply: ContactMessageReply = {
              id: crypto.randomUUID(),
              direction: "inbound",
              senderName,
              senderEmail,
              subject,
              body: cleanedBody,
              ...(savedAttachments.length > 0 ? { attachments: savedAttachments } : {}),
              messageId: parsed.messageId || undefined,
              sentAt,
            };

            const currentReplies = Array.isArray(targetMsg.replies) ? targetMsg.replies : [];
            const updatedReplies = [...currentReplies, newReply];

            await db
              .update(contactMessages)
              .set({
                replies: updatedReplies,
                read: false,
                archived: false,
              })
              .where(eq(contactMessages.id, targetMsg.id));

            targetMsg.replies = updatedReplies;
            if (incomingMsgId) {
              knownReplyMsgIds.add(incomingMsgId);
              msgByReplyId.set(incomingMsgId, targetMsg);
            }

            syncedCount += 1;
            pendingNotifications.push({
              type: "message",
              title: `New Email Reply from ${targetMsg.name}`,
              subtitle: `${subject} · ${senderEmail}`,
              body: cleanedBody.slice(0, 300),
              targetSection: "messages",
              resourceId: targetMsg.id,
            });
          }
        }
      }
    } finally {
      lock.release();
    }

    await client.logout();

    // Dispatch notifications after releasing IMAP connection
    if (pendingNotifications.length > 0) {
      await Promise.allSettled(pendingNotifications.map(n => createNotification(n)));
    }

    const nowIso = new Date().toISOString();
    await saveSyncState({
      lastSyncedAt: nowIso,
      lastUid: highestUid > 0 ? highestUid : state?.lastUid,
      uidValidity: currentUidValidity,
    });

    return {
      syncedCount,
      checkedCount,
      skipped: false,
      lastSyncedAt: nowIso,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "IMAP sync failed";
    console.warn("[InboundEmail] Sync failed:", message);
    try {
      client.close();
    } catch {
      // ignore close errors
    }
    return {
      syncedCount,
      checkedCount,
      skipped: false,
      lastSyncedAt: state?.lastSyncedAt ?? null,
      error: message,
    };
  }
}

export async function syncInboundEmailReplies(options?: { force?: boolean }): Promise<InboundSyncResult> {
  if (activeSyncPromise) return activeSyncPromise;
  activeSyncPromise = runInboundSync(Boolean(options?.force)).finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}
