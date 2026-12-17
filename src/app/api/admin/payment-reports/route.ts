import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient, requireAdmin } from '@/lib/supabase-server';
import { parseReportStatus } from '@/lib/payment-report';

/**
 * GET   /api/admin/payment-reports?status=open|unlocked|not_found|all → { reports, openCount }
 * PATCH /api/admin/payment-reports  { id, status, note? }  → sets รอตรวจ / ปลดล็อกแล้ว / ไม่พบยอด
 * Unlocking the memory itself stays a separate, deliberate admin action.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const supabase = getSupabaseServiceClient();
  const status = request.nextUrl.searchParams.get('status') || 'open';

  let query = supabase
    .from('payment_reports')
    .select('id, memory_id, user_id, status, stripe_check, admin_note, created_at, resolved_at, memories(title, status)')
    .order('created_at', { ascending: false })
    .limit(200);
  const only = parseReportStatus(status);
  if (only) query = query.eq('status', only);

  const [{ data, error }, { count }] = await Promise.all([
    query,
    supabase.from('payment_reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
  ]);
  if (error) {
    console.error('admin payment-reports query failed:', error.message);
    return NextResponse.json({ error: 'Failed to load reports' }, { status: 500 });
  }
  return NextResponse.json({ reports: data || [], openCount: count ?? 0 });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const { id, status, note } = await request.json().catch(() => ({}));
  const next = parseReportStatus(status);
  if (typeof id !== 'string' || !id || !next) {
    return NextResponse.json({ error: 'Missing id or invalid status' }, { status: 400 });
  }

  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('payment_reports')
    .update({
      status: next,
      resolved_at: next === 'open' ? null : new Date().toISOString(),
      ...(typeof note === 'string' && note ? { admin_note: note.slice(0, 500) } : {}),
    })
    .eq('id', id)
    .select('id');
  if (error) {
    // 23505: re-opening while another report for the memory is already open.
    const msg = error.code === '23505' ? 'Another open report exists' : 'Failed to update';
    return NextResponse.json({ error: msg }, { status: error.code === '23505' ? 409 : 500 });
  }
  if (!data?.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
