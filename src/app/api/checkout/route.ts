import { NextRequest, NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { getSupabaseServiceClient, requireUser } from '@/lib/supabase-server';
import { isEligibleForReferralDiscount } from '@/lib/referral';
import { sanitizeUtm } from '@/lib/utm';
import {
  normalizeLocale,
  paymentMethodsFor,
  stripeLocaleFor,
  localizedUrl,
  ensureReferralCoupon,
} from '@/lib/checkout-locale';
import {
  decideExistingSession,
  promptPayNotice,
  SESSION_TTL_SECONDS,
  type SessionLike,
} from '@/lib/checkout-session';
import { activateMemoryFromPaidSession } from '@/lib/memory-activation';
import Stripe from 'stripe';

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const userId = auth.user.id;

  try {
    const { memoryId, memoryTitle, locale: rawLocale, utm } = await request.json();
    const locale = normalizeLocale(rawLocale);
    // First-touch UTM from the client (best-effort attribution); sanitized to the known
    // keys before it rides along in the Stripe session metadata. Never required.
    const utmParams = sanitizeUtm(utm);

    if (!memoryId) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServiceClient();

    // Verify memory exists and belongs to user
    const { data: memory, error: memoryError } = await supabase
      .from('memories')
      .select('id, user_id, status, stripe_checkout_session_id')
      .eq('id', memoryId)
      .eq('user_id', userId)
      .single();

    if (memoryError || !memory) {
      return NextResponse.json(
        { error: 'Memory not found' },
        { status: 404 }
      );
    }

    if (memory.status === 'active') {
      return NextResponse.json(
        { error: 'Memory is already paid' },
        { status: 400 }
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const successUrl = localizedUrl(
      appUrl,
      locale,
      `/payment/success?session_id={CHECKOUT_SESSION_ID}&memory_id=${memoryId}`,
    );

    // Pressed pay again? Look at the session we already gave this memory before making
    // a new one. Overwriting it used to strand payments: the customer scanned the QR of
    // an earlier session while we only tracked the newest. One open session at a time.
    const existing = await retrieveStoredSession(memory.stripe_checkout_session_id);
    const nowSec = Math.floor(Date.now() / 1000);
    const action = decideExistingSession(
      existing as SessionLike | null,
      memoryId,
      userId,
      nowSec,
    );

    if (action.kind === 'activate' && existing) {
      const activated = await activateMemoryFromPaidSession(supabase, memoryId, userId, existing);
      console.log(
        `checkout: memory ${memoryId} already paid in ${existing.id} (activated now=${activated})`,
      );
      return NextResponse.json({
        sessionId: existing.id,
        url: successUrl.replace('{CHECKOUT_SESSION_ID}', existing.id),
        alreadyPaid: true,
      });
    }
    if (action.kind === 'reuse' && existing) {
      console.log(`checkout: reusing open session ${existing.id} for memory ${memoryId}`);
      return NextResponse.json({ sessionId: existing.id, url: action.url, reused: true });
    }
    if (action.kind === 'processing') {
      return NextResponse.json(
        {
          error:
            locale === 'th'
              ? 'กำลังรอยืนยันการชำระเงินจากธนาคาร กรุณารอสักครู่แล้วรีเฟรชหน้านี้ ไม่ต้องจ่ายซ้ำ'
              : 'Your payment is still being confirmed. Please wait a moment and refresh; do not pay again.',
          code: 'payment_processing',
        },
        { status: 409 },
      );
    }

    const priceId = process.env.STRIPE_PRICE_ID;

    if (!priceId) {
      return NextResponse.json(
        { error: 'Stripe price not configured' },
        { status: 500 }
      );
    }

    // Check if user is eligible for referral discount
    const { eligible: hasReferralDiscount, discountAmount } =
      await isEligibleForReferralDiscount(supabase, userId);

    // Prepare checkout session options
    const expiresAt = nowSec + SESSION_TTL_SECONDS;
    const sessionOptions: Stripe.Checkout.SessionCreateParams = {
      // PromptPay is Thailand-only — non-Thai customers get card only.
      payment_method_types: paymentMethodsFor(locale),
      locale: stripeLocaleFor(locale),
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      mode: 'payment',
      // Short life so a forgotten QR stops working soon; repeat presses reuse this session.
      expires_at: expiresAt,
      // Also on the PaymentIntent, so a payment can be traced back to its memory in Stripe.
      payment_intent_data: { metadata: { memory_id: memoryId, user_id: userId } },
      ...(locale === 'th'
        ? { custom_text: { submit: { message: promptPayNotice(expiresAt) } } }
        : {}),
      success_url: successUrl,
      cancel_url: localizedUrl(appUrl, locale, `/payment/cancel?memory_id=${memoryId}`),
      metadata: {
        memory_id: memoryId,
        user_id: userId,
        memory_title: memoryTitle || 'Memory',
        has_referral_discount: hasReferralDiscount ? 'true' : 'false',
        discount_amount: hasReferralDiscount ? discountAmount.toString() : '0',
        ...utmParams,
      },
    };

    // Apply referral discount if eligible
    if (hasReferralDiscount) {
      // Per-locale coupon: its name is the discount line on Stripe's checkout page.
      const couponId = await ensureReferralCoupon(locale);
      if (couponId) {
        sessionOptions.discounts = [{ coupon: couponId }];
      }
    }

    // Create Stripe Checkout session
    const session = await stripe.checkout.sessions.create(sessionOptions);

    // Store checkout session ID in memory record
    const { error: updateError } = await supabase
      .from('memories')
      .update({
        stripe_checkout_session_id: session.id,
      })
      .eq('id', memoryId);

    if (updateError) {
      console.error('Error updating memory with session ID:', updateError);
    }

    return NextResponse.json({
      sessionId: session.id,
      url: session.url,
      hasDiscount: hasReferralDiscount,
      discountAmount: hasReferralDiscount ? discountAmount : 0,
    });
  } catch (error) {
    console.error('Checkout error:', error);
    return NextResponse.json(
      { error: 'Failed to create checkout session' },
      { status: 500 }
    );
  }
}

/** The memory's stored session, or null when there is none or Stripe can't find it. */
async function retrieveStoredSession(
  sessionId: string | null,
): Promise<Stripe.Checkout.Session | null> {
  if (!sessionId) return null;
  try {
    return await stripe.checkout.sessions.retrieve(sessionId);
  } catch (err) {
    console.warn(`checkout: could not retrieve stored session ${sessionId}:`, err);
    return null;
  }
}
