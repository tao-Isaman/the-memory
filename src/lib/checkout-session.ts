// Pure rules for "the customer pressed pay again" (no Stripe / Supabase imports, so
// node --test can load it directly). Used by /api/checkout and the reconcile cron.
//
// Why: each press used to create a NEW Stripe Checkout session and overwrite
// memories.stripe_checkout_session_id. A customer who scanned the PromptPay QR from
// an earlier session then paid into a session nobody was tracking any more.
// Now a still-open session is always reused, so there is only one QR at a time.

/** The fields of a Stripe Checkout Session these rules read. */
export interface SessionLike {
  id: string;
  status: 'open' | 'complete' | 'expired' | null;
  payment_status: 'paid' | 'unpaid' | 'no_payment_required';
  url: string | null;
  created: number; // unix seconds
  expires_at: number; // unix seconds
  metadata: Record<string, string> | null;
}

export type ExistingSessionAction =
  | { kind: 'activate' } // already paid: activate the memory, don't charge again
  | { kind: 'reuse'; url: string } // still open: send the customer back to the same page/QR
  | { kind: 'processing' } // submitted, async payment still settling: don't open a 2nd one
  | { kind: 'create' }; // nothing usable: make a new session

/** Checkout sessions last this long (Stripe's minimum is 30 min, default 24 h). */
export const SESSION_TTL_SECONDS = 60 * 60;
/** Don't hand out a session that is about to expire under the customer. */
export const REUSE_MARGIN_SECONDS = 5 * 60;
/** A submitted-but-unpaid session older than this is treated as dead. */
export const PROCESSING_WINDOW_SECONDS = 30 * 60;

/** A session only counts for a memory when Stripe's metadata says it was made for it (H3). */
export function sessionBelongsTo(
  session: Pick<SessionLike, 'metadata'>,
  memoryId: string,
  userId: string | null,
): boolean {
  const md = session.metadata;
  if (!md || md.memory_id !== memoryId) return false;
  return userId == null || md.user_id === userId;
}

export function decideExistingSession(
  session: SessionLike | null,
  memoryId: string,
  userId: string,
  nowSec: number,
): ExistingSessionAction {
  if (!session || !sessionBelongsTo(session, memoryId, userId)) return { kind: 'create' };
  if (session.payment_status === 'paid') return { kind: 'activate' };
  if (
    session.status === 'open' &&
    session.url &&
    session.expires_at > nowSec + REUSE_MARGIN_SECONDS
  ) {
    return { kind: 'reuse', url: session.url };
  }
  if (
    session.status === 'complete' &&
    session.payment_status === 'unpaid' &&
    nowSec - session.created < PROCESSING_WINDOW_SECONDS
  ) {
    return { kind: 'processing' };
  }
  return { kind: 'create' };
}

/** "10:50" in Bangkok time. */
export function bangkokTime(unixSec: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(unixSec * 1000));
}

/**
 * Shown on Stripe's hosted page above the pay button (custom_text.submit), Thai only
 * because PromptPay is offered only to Thai customers. Max 1200 chars per Stripe.
 */
export function promptPayNotice(expiresAtSec: number): string {
  return (
    `หน้าชำระเงินและ QR นี้ใช้ได้ถึง ${bangkokTime(expiresAtSec)} น. ` +
    'โปรดสแกนเฉพาะ QR ที่แสดงบนหน้านี้ อย่าสแกน QR เก่าที่บันทึกไว้หรือจากหน้าก่อนหน้า ' +
    'ถ้ากดชำระซ้ำ ระบบจะพากลับมาที่หน้านี้'
  );
}

/** memory_id → paid sessions, from a list of Stripe sessions (any order). */
export function paidSessionsByMemory<T extends SessionLike>(sessions: Iterable<T>): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const s of sessions) {
    const id = s.metadata?.memory_id;
    if (!id || s.payment_status !== 'paid') continue;
    const list = out.get(id);
    if (list) list.push(s);
    else out.set(id, [s]);
  }
  return out;
}
