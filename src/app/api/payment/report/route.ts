import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import type Stripe from 'stripe';
import { getSupabaseServiceClient, requireUser } from '@/lib/supabase-server';
import { slipProblem, slipExtension } from '@/lib/referral-claims';
import { sessionsForMemory } from '@/lib/memory-sessions';
import { activateMemoryFromPaidSession } from '@/lib/memory-activation';
import {
  discordReportMessage,
  slipObjectPath,
  sniffImageType,
  stripeCheckSummary,
} from '@/lib/payment-report';
import type { SessionLike } from '@/lib/checkout-session';

export const maxDuration = 60;

/** GET ?memoryId= → the owner's latest report for that memory: { status } or { status: null }. */
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const memoryId = request.nextUrl.searchParams.get('memoryId');
  if (!memoryId) return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
  const { data } = await getSupabaseServiceClient()
    .from('payment_reports')
    .select('status, created_at')
    .eq('memory_id', memoryId)
    .eq('user_id', auth.user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return NextResponse.json({ status: data?.status ?? null });
}

/**
 * POST /api/payment/report  (multipart: memoryId, slip)
 * "จ่ายแล้วแต่ยังไม่ปลดล็อก?" — the owner of a pending memory says they paid.
 * 1. Ask Stripe about every Checkout Session of this memory. Paid → activate now
 *    (same guarded path as the webhook/reconcile) → { status: 'activated' }.
 * 2. Otherwise keep the slip in the private bucket, file a payment_reports row and
 *    alert Discord → { status: 'reported' }. One open report per memory.
 */
export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const userId = auth.user.id;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'BAD_FORM' }, { status: 400 });
  }
  const memoryId = form.get('memoryId');
  const slip = form.get('slip');
  if (typeof memoryId !== 'string' || !memoryId || !(slip instanceof File)) {
    return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
  }
  const problem = slipProblem({ type: slip.type, size: slip.size });
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const bytes = new Uint8Array(await slip.arrayBuffer());
  const realType = sniffImageType(bytes);
  if (!realType) return NextResponse.json({ error: 'SLIP_TYPE' }, { status: 400 });

  const supabase = getSupabaseServiceClient();
  const { data: memory } = await supabase
    .from('memories')
    .select('id, user_id, status, created_at, stripe_checkout_session_id')
    .eq('id', memoryId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!memory) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (memory.status === 'active') return NextResponse.json({ status: 'activated' });

  // 1. Stripe first: a payment it already has needs no human.
  let found: Awaited<ReturnType<typeof sessionsForMemory>>;
  try {
    found = await sessionsForMemory(memory);
  } catch (err) {
    console.error(`payment report: Stripe lookup failed for ${memoryId}:`, err);
    return NextResponse.json({ error: 'STRIPE_UNAVAILABLE' }, { status: 502 });
  }
  if (found.paid) {
    const activated = await activateMemoryFromPaidSession(supabase, memoryId, userId, found.paid);
    console.log(`payment report: ${memoryId} paid in ${found.paid.id}, activated=${activated}`);
    await supabase
      .from('payment_reports')
      .update({ status: 'unlocked', resolved_at: new Date().toISOString(), admin_note: 'Stripe: paid' })
      .eq('memory_id', memoryId)
      .eq('status', 'open');
    return NextResponse.json({ status: 'activated' });
  }

  // 2. Not paid as far as Stripe knows: one open report per memory.
  const { data: open } = await supabase
    .from('payment_reports')
    .select('id')
    .eq('memory_id', memoryId)
    .eq('status', 'open')
    .maybeSingle();
  if (open) return NextResponse.json({ status: 'already_reported', reportId: open.id });

  const reportId = randomUUID();
  const slipPath = slipObjectPath(userId, memoryId, reportId, slipExtension(realType));
  const { error: upErr } = await supabase.storage
    .from('payment-slips')
    .upload(slipPath, bytes, { contentType: realType, upsert: false });
  if (upErr) {
    console.error('payment report: slip upload failed:', upErr.message);
    return NextResponse.json({ error: 'UPLOAD_FAILED' }, { status: 500 });
  }

  const check = stripeCheckSummary(
    found.sessions as (Stripe.Checkout.Session & SessionLike)[],
    null,
    new Date(),
  );
  const { error: insErr } = await supabase.from('payment_reports').insert({
    id: reportId,
    memory_id: memoryId,
    user_id: userId,
    slip_path: slipPath,
    stripe_check: check,
  });
  if (insErr) {
    await supabase.storage.from('payment-slips').remove([slipPath]);
    if (insErr.code === '23505') return NextResponse.json({ status: 'already_reported' }); // raced
    console.error('payment report: insert failed:', insErr.message);
    return NextResponse.json({ error: 'SAVE_FAILED' }, { status: 500 });
  }

  await alertDiscord(reportId, memoryId, check.sessions_seen);
  return NextResponse.json({ status: 'reported', reportId });
}

/** Best effort: a Discord outage must not fail the customer's report. */
async function alertDiscord(reportId: string, memoryId: string, sessionsSeen: number) {
  const url = process.env.PAYMENT_REPORT_DISCORD_WEBHOOK_URL;
  if (!url) return;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://memory.korat.tech';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: discordReportMessage({
          reportId,
          memoryId,
          sessionsSeen,
          adminUrl: `${appUrl}/admin/payment-reports`,
        }),
        allowed_mentions: { parse: [] },
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error(`payment report: Discord alert failed ${res.status}`);
  } catch (err) {
    console.error('payment report: Discord alert error:', err);
  }
}
