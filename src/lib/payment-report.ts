// Pure helpers for "จ่ายแล้วแต่ยังไม่ปลดล็อก?" reports (no Stripe / Supabase imports).
import type { SessionLike } from './checkout-session';

/** What Stripe said when the report came in; stored as payment_reports.stripe_check. */
// A type alias (not an interface) so it is assignable to the DB's Json column type.
export type StripeCheck = {
  checked_at: string;
  sessions_seen: number;
  sessions: { id: string; status: string | null; payment_status: string; created: number }[];
  paid_session_id: string | null;
};

export function stripeCheckSummary(
  sessions: SessionLike[],
  paidSessionId: string | null,
  now: Date,
): StripeCheck {
  const sorted = [...sessions].sort((a, b) => b.created - a.created);
  return {
    checked_at: now.toISOString(),
    sessions_seen: sessions.length,
    sessions: sorted.slice(0, 10).map((s) => ({
      id: s.id,
      status: s.status,
      payment_status: s.payment_status,
      created: s.created,
    })),
    paid_session_id: paidSessionId,
  };
}

/** Only ids and counts go to Discord — no names, emails or slip images. */
export function discordReportMessage(r: {
  reportId: string;
  memoryId: string;
  sessionsSeen: number;
  adminUrl: string;
}): string {
  return (
    `🧾 แจ้งจ่ายแล้วแต่ยังไม่ปลดล็อก (The Memory)\n` +
    `memory: ${r.memoryId}\nreport: ${r.reportId}\n` +
    `Stripe: ไม่พบ session ที่จ่ายแล้ว (ตรวจ ${r.sessionsSeen} session)\n` +
    `ตรวจสลิป: ${r.adminUrl}`
  );
}

/** Object path inside the private payment-slips bucket. */
export function slipObjectPath(userId: string, memoryId: string, reportKey: string, ext: string): string {
  return `${userId}/${memoryId}/${reportKey}.${ext}`;
}

/** The image type the bytes really are (jpeg/png/webp), or null. The declared type is not trusted. */
export function sniffImageType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)
  ) return 'image/png';
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  ) return 'image/webp';
  return null;
}

/** payment_reports.status: open = รอตรวจ, unlocked = ปลดล็อกแล้ว, not_found = ไม่พบยอด. */
export const REPORT_STATUSES = ['open', 'unlocked', 'not_found'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export function parseReportStatus(value: unknown): ReportStatus | null {
  return typeof value === 'string' && (REPORT_STATUSES as readonly string[]).includes(value)
    ? (value as ReportStatus)
    : null;
}
