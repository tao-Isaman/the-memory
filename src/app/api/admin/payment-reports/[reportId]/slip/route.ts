import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient, requireAdmin } from '@/lib/supabase-server';

/** GET: the slip image of one report, admins only. The private bucket is never exposed. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ reportId: string }> }) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const { reportId } = await params;

  const supabase = getSupabaseServiceClient();
  const { data: report } = await supabase
    .from('payment_reports')
    .select('slip_path')
    .eq('id', reportId)
    .maybeSingle();
  if (!report?.slip_path) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { data: file, error } = await supabase.storage.from('payment-slips').download(report.slip_path);
  if (error || !file) return NextResponse.json({ error: 'Slip unavailable' }, { status: 502 });
  return new NextResponse(file.stream(), {
    headers: {
      'Content-Type': file.type || 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
