import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { getSupabaseServiceClient } from '@/lib/supabase-server';
import {
  paidSessionsByMemory,
  sessionBelongsTo,
  type SessionLike,
} from '@/lib/checkout-session';
import { activateMemoryFromPaidSession } from '@/lib/memory-activation';

// Safety net for async (PromptPay) payments that paid on Stripe's side but never
// got activated here — e.g. the success page never ran (Safari discarded the tab)
// AND the async_payment_succeeded webhook was missed. Finds pending memories that
// reached checkout, asks Stripe if they actually paid, and activates the ones that did.
// Runnable as a Vercel Cron or on-demand: GET with Bearer CRON_SECRET, optional ?days= & ?limit=.

export const maxDuration = 300;

export async function GET(request: NextRequest) {
  // Secret-only: this endpoint mutates payment status + triggers referral payouts,
  // so unlike update-stats it must NOT accept the spoofable x-vercel-cron header.
  // Vercel auto-sends `Authorization: Bearer $CRON_SECRET` to cron requests.
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const days = Math.min(parseInt(searchParams.get('days') || '14', 10) || 14, 365);
  const limit = Math.min(parseInt(searchParams.get('limit') || '300', 10) || 300, 3000);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const supabase = getSupabaseServiceClient();

  const { data: stuck, error } = await supabase
    .from('memories')
    .select('id, user_id, stripe_checkout_session_id')
    .eq('status', 'pending')
    .not('stripe_checkout_session_id', 'is', null)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('reconcile-payments query error:', error);
    return NextResponse.json({ error: 'query failed' }, { status: 500 });
  }

  // Every paid session in the window, not only the one stored on the row: a customer who
  // pressed pay twice may have paid an earlier session after the row was pointed at a new
  // one. One list call (paged) for the whole run instead of a lookup per memory.
  let paidByMemory: Map<string, Stripe.Checkout.Session[]>;
  try {
    const complete: Stripe.Checkout.Session[] = [];
    for await (const s of stripe.checkout.sessions.list({
      status: 'complete',
      created: { gte: Math.floor(Date.parse(since) / 1000) },
      limit: 100,
    })) {
      complete.push(s);
    }
    paidByMemory = paidSessionsByMemory(complete as (Stripe.Checkout.Session & SessionLike)[]);
  } catch (e) {
    console.error('reconcile-payments: listing sessions failed:', e);
    return NextResponse.json({ error: 'stripe list failed' }, { status: 502 });
  }

  let checked = 0;
  let activated = 0;
  const activatedIds: string[] = [];
  const errors: string[] = [];

  for (const m of stuck || []) {
    checked++;
    try {
      let paid = paidByMemory.get(m.id)?.[0] ?? null;
      if (!paid) {
        // Fallback: the stored session (e.g. created just before the window).
        const stored = await stripe.checkout.sessions.retrieve(
          m.stripe_checkout_session_id as string,
        );
        if (stored.payment_status === 'paid') paid = stored;
      }
      if (!paid) continue;

      // H3: only a session Stripe says was issued FOR this memory and user counts — the
      // row's stored id was historically client-writable. Mismatch ⇒ skip + log.
      if (!sessionBelongsTo(paid as Stripe.Checkout.Session & SessionLike, m.id, m.user_id ?? null)) {
        errors.push(`${m.id}: session/row mismatch — not activated`);
        console.warn(
          `reconcile: skip ${m.id} — session ${paid.id} metadata ` +
            `memory_id=${paid.metadata?.memory_id ?? 'null'} user_id=${paid.metadata?.user_id ?? 'null'}`,
        );
        continue;
      }

      // Guarded on paid_at IS NULL inside; referral runs only for the call that flips it.
      if (!(await activateMemoryFromPaidSession(supabase, m.id, m.user_id ?? null, paid))) continue;
      activated++;
      activatedIds.push(m.id);
      console.log(`reconcile: activated ${m.id} from session ${paid.id}`);
    } catch (e) {
      errors.push(`${m.id}: ${e instanceof Error ? e.message : 'stripe error'}`);
    }
  }

  console.log(
    `reconcile-payments: checked=${checked} activated=${activated} errors=${errors.length}`,
  );
  return NextResponse.json({
    success: true,
    window_days: days,
    checked,
    activated,
    activatedIds,
    errors: errors.slice(0, 50),
  });
}
