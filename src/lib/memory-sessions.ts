import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { sessionBelongsTo, type SessionLike } from '@/lib/checkout-session';

/** How far back to look, and the most sessions to page through, per lookup. */
const LOOKBACK_DAYS = 30;
const MAX_LISTED = 1000;

/**
 * Every Checkout Session Stripe has for this memory (issued for it and this user), plus
 * the paid one if any. Checkout Sessions can't be searched by metadata, so the complete
 * sessions since the memory was created are listed and filtered here; the stored session
 * is retrieved too in case it is still open or older than the lookback.
 */
export async function sessionsForMemory(memory: {
  id: string;
  user_id: string;
  created_at: string;
  stripe_checkout_session_id: string | null;
}): Promise<{ sessions: Stripe.Checkout.Session[]; paid: Stripe.Checkout.Session | null }> {
  const byId = new Map<string, Stripe.Checkout.Session>();
  const mine = (s: Stripe.Checkout.Session) =>
    sessionBelongsTo(s as Stripe.Checkout.Session & SessionLike, memory.id, memory.user_id);

  if (memory.stripe_checkout_session_id) {
    try {
      const stored = await stripe.checkout.sessions.retrieve(memory.stripe_checkout_session_id);
      if (mine(stored)) byId.set(stored.id, stored);
    } catch (err) {
      console.warn(`sessionsForMemory: stored session not retrievable for ${memory.id}:`, err);
    }
  }

  const floor = Math.floor(Date.now() / 1000) - LOOKBACK_DAYS * 86400;
  const since = Math.max(Math.floor(Date.parse(memory.created_at) / 1000) - 60, floor);
  let listed = 0;
  for await (const s of stripe.checkout.sessions.list({
    status: 'complete',
    created: { gte: since },
    limit: 100,
  })) {
    if (mine(s)) byId.set(s.id, s);
    if (++listed >= MAX_LISTED) break;
  }

  const sessions = [...byId.values()];
  const paid = sessions.find((s) => s.payment_status === 'paid') ?? null;
  return { sessions, paid };
}
