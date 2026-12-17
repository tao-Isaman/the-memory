'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle, Receipt, RotateCcw, XCircle } from 'lucide-react';
import HeartLoader from '@/components/HeartLoader';
import SlipButton from '@/components/SlipButton';
import { useToast } from '@/hooks/useToast';
import { authFetch } from '@/lib/auth-fetch';

interface Report {
  id: string;
  memory_id: string;
  user_id: string;
  status: 'open' | 'unlocked' | 'not_found';
  stripe_check: { sessions_seen?: number; sessions?: { id: string; status: string | null; payment_status: string }[] };
  admin_note: string | null;
  created_at: string;
  resolved_at: string | null;
  memories: { title: string | null; status: string } | null;
}

const LABEL = { open: 'รอตรวจ', unlocked: 'ปลดล็อกแล้ว', not_found: 'ไม่พบยอด' } as const;
type Filter = keyof typeof LABEL | 'all';

/** "จ่ายแล้วแต่ยังไม่ปลดล็อก?" reports that Stripe could not confirm — check the slip, unlock by hand. */
export default function PaymentReportsPage() {
  const { showToast } = useToast();
  const [filter, setFilter] = useState<Filter>('open');
  const [reports, setReports] = useState<Report[] | null>(null);

  const load = useCallback(async () => {
    const res = await authFetch(`/api/admin/payment-reports?status=${filter}`);
    const body = await res.json();
    if (!res.ok) return showToast(body.error || 'โหลดไม่สำเร็จ', 'error');
    setReports(body.reports);
  }, [filter, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (id: string, status: Report['status']) => {
    const res = await authFetch('/api/admin/payment-reports', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return showToast(body.error || 'เปลี่ยนสถานะไม่สำเร็จ', 'error');
    showToast(`เปลี่ยนเป็น "${LABEL[status]}" แล้ว`, 'success');
    load();
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-1">แจ้งจ่ายแล้วแต่ยังไม่ปลดล็อก</h1>
      <p className="text-sm text-gray-500 mb-6">
        รายการที่ Stripe ไม่พบการจ่ายเงิน ตรวจสลิป ถ้าถูกต้องให้ปลดล็อกความทรงจำจากหน้า Memories แล้วตั้งสถานะเป็น
        “ปลดล็อกแล้ว” ถ้าไม่พบยอดให้ตั้ง “ไม่พบยอด” ลูกค้าเห็นสถานะนี้บนการ์ดความทรงจำ
      </p>

      <div className="flex gap-2 mb-4">
        {(['open', 'unlocked', 'not_found', 'all'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-full text-sm ${filter === f ? 'bg-pink-500 text-white' : 'bg-white text-gray-600 border'}`}
          >
            {f === 'all' ? 'ทั้งหมด' : LABEL[f]}
          </button>
        ))}
      </div>

      {reports === null ? (
        <HeartLoader message="กำลังโหลด..." />
      ) : reports.length === 0 ? (
        <p className="text-gray-500">ไม่มีรายการ</p>
      ) : (
        <div className="bg-white rounded-xl shadow-sm divide-y">
          {reports.map((r) => (
            <div key={r.id} className="p-4 flex flex-wrap items-center gap-4">
              <Receipt className="text-pink-500" size={20} />
              <div className="flex-1 min-w-[220px]">
                <Link href={`/admin/memories/${r.memory_id}`} className="font-medium text-gray-800 hover:underline">
                  {r.memories?.title || r.memory_id}
                </Link>
                <div className="text-xs text-gray-500">
                  {new Date(r.created_at).toLocaleString('th-TH')} · สถานะความทรงจำ: {r.memories?.status ?? '-'} ·
                  {' '}Stripe ตรวจ {r.stripe_check?.sessions_seen ?? 0} session ไม่พบที่จ่ายแล้ว
                </div>
                {r.admin_note && <div className="text-xs text-gray-600 mt-1">บันทึก: {r.admin_note}</div>}
              </div>
              <SlipButton
                src={`/api/admin/payment-reports/${encodeURIComponent(r.id)}/slip`}
                label="ดูสลิป"
                loadingLabel="กำลังเปิด..."
                errorLabel="เปิดสลิปไม่ได้"
              />
              <span className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-700">{LABEL[r.status]}</span>
              {r.status === 'open' ? (
                <>
                  <button
                    onClick={() => setStatus(r.id, 'unlocked')}
                    className="inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-lg bg-green-50 text-green-700 hover:bg-green-100"
                  >
                    <CheckCircle size={16} /> ปลดล็อกแล้ว
                  </button>
                  <button
                    onClick={() => setStatus(r.id, 'not_found')}
                    className="inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                  >
                    <XCircle size={16} /> ไม่พบยอด
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setStatus(r.id, 'open')}
                  className="inline-flex items-center gap-1 text-xs text-gray-500 hover:underline"
                >
                  <RotateCcw size={12} /> กลับเป็นรอตรวจ
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
