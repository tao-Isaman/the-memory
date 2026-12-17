import type Stripe from 'stripe';
import type { getSupabaseServiceClient } from '@/lib/supabase-server';
import {
  getUserReferral,
  markReferralDiscountUsed,
  recordReferralConversion,
} from '@/lib/referral';
import { utmColsFromMetadata } from '@/lib/utm';

type Service = ReturnType<typeof getSupabaseServiceClient>;

/**
 * Activate a memory from a Stripe Checkout Session that Stripe says is PAID.
 * Callers must have checked payment_status === 'paid' and sessionBelongsTo().
 * Guarded on paid_at IS NULL, so it flips a row once and paid_at is never re-stamped;
 * the referral payout runs only when this call is the one that flipped it.
 * Returns true when this call activated the memory.
 */
export async function activateMemoryFromPaidSession(
  supabase: Service,
  memoryId: string,
  userId: string | null,
  session: Stripe.Checkout.Session,
): Promise<boolean> {
  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;

  const { data: updated, error } = await supabase
    .from('memories')
    .update({
      status: 'active',
      stripe_payment_intent_id: paymentIntentId || null,
      paid_at: new Date().toISOString(),
      ...utmColsFromMetadata(session.metadata),
    })
    .eq('id', memoryId)
    .is('paid_at', null)
    .select('id');

  if (error) throw new Error(error.message);
  if (!updated || updated.length === 0) return false; // already activated elsewhere

  if (session.metadata?.has_referral_discount === 'true' && userId) {
    try {
      const referral = await getUserReferral(supabase, userId);
      if (referral?.referredBy && !referral.hasUsedReferralDiscount) {
        await markReferralDiscountUsed(supabase, userId);
        await recordReferralConversion(supabase, referral.referredBy, userId, memoryId);
      }
    } catch (refErr) {
      console.error(`referral error for ${memoryId}:`, refErr);
    }
  }
  return true;
}
