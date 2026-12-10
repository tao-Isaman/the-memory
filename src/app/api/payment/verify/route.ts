import { NextRequest, NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { getSupabaseServiceClient } from '@/lib/supabase-server';
import { getUserReferral, markReferralDiscountUsed, recordReferralConversion } from '@/lib/referral';
import { addCredits } from '@/lib/credits';

export async function POST(request: NextRequest) {
  try {
    const { sessionId } = await request.json();

    if (!sessionId) {
      return NextResponse.json(
        { error: 'Missing session_id' },
        { status: 400 }
      );
    }

    // Retrieve checkout session from Stripe
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (!session) {
      return NextResponse.json(
        { error: 'Session not found' },
        { status: 404 }
      );
    }

    const userId = session.metadata?.user_id;
    const hasReferralDiscount = session.metadata?.has_referral_discount === 'true';

    // Check payment status
    if (session.payment_status !== 'paid') {
      return NextResponse.json({
        status: 'pending',
        message: 'Payment is still processing',
      });
    }

    const supabase = getSupabaseServiceClient();
    const paymentIntentId = typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;

    // Handle credit package purchase
    if (session.metadata?.type === 'credits') {
      const packageId = session.metadata.package_id;
      const credits = parseInt(session.metadata.credits, 10);

      if (!packageId || !credits || !userId) {
        return NextResponse.json(
          { error: 'Invalid credits metadata' },
          { status: 400 }
        );
      }

      const result = await addCredits(
        supabase, userId, credits, packageId,
        session.id, paymentIntentId || null
      );

      if (!result.success) {
        return NextResponse.json(
          { error: 'Failed to add credits' },
          { status: 500 }
        );
      }

      // Handle referral if applicable
      if (userId && hasReferralDiscount) {
        await handleReferralPayment(supabase, userId, 'credits_purchase');
      }

      return NextResponse.json({
        status: 'active',
        type: 'credits',
        credits,
        newBalance: result.newBalance,
      });
    }

    // Handle regular memory payment
    const memoryId = session.metadata?.memory_id;

    if (!memoryId) {
      return NextResponse.json(
        { error: 'No memory_id in session' },
        { status: 400 }
      );
    }

    // Payment is complete - update database
    const { error } = await supabase
      .from('memories')
      .update({
        status: 'active',
        stripe_payment_intent_id: paymentIntentId || null,
        paid_at: new Date().toISOString(),
      })
      .eq('id', memoryId)
      .is('paid_at', null); // never re-stamp paid_at on a revisit/retry (keeps sales counts true)

    if (error) {
      console.error('Error updating memory:', error);
      return NextResponse.json(
        { error: 'Failed to update memory status' },
        { status: 500 }
      );
    }

    // If user paid with referral discount, update referrer's stats and create conversion record
    if (userId && hasReferralDiscount) {
      await handleReferralPayment(supabase, userId, memoryId);
    }

    return NextResponse.json({
      memoryId,
      status: 'active',
      paidAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Payment verification error:', error);
    return NextResponse.json(
      { error: 'Failed to verify payment' },
      { status: 500 }
    );
  }
}

async function handleReferralPayment(
  supabase: ReturnType<typeof getSupabaseServiceClient>,
  userId: string,
  memoryId: string
) {
  try {
    // Get user's referral to find who referred them
    const referral = await getUserReferral(supabase, userId);

    if (!referral || !referral.referredBy || referral.hasUsedReferralDiscount) {
      // No referrer or already used discount
      return;
    }

    // Mark discount as used for this user
    await markReferralDiscountUsed(supabase, userId);

    // Record the conversion (this increments referrer's paid_referral_count and pending_discount_claims)
    await recordReferralConversion(supabase, referral.referredBy, userId, memoryId);

    console.log(`Referral conversion recorded: referrer=${referral.referredBy}, referred=${userId}, memory=${memoryId}`);
  } catch (error) {
    console.error('Error handling referral payment:', error);
  }
}
