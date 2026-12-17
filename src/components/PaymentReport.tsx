'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Receipt } from 'lucide-react';
import { authFetch } from '@/lib/auth-fetch';
import { SLIP_MAX_BYTES } from '@/lib/referral-claims';

type ReportStatus = 'open' | 'unlocked' | 'not_found';
const SLIP_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * "จ่ายแล้วแต่ยังไม่ปลดล็อก?" under the pay button of a pending memory: the customer attaches
 * the slip, the server asks Stripe first (paid → unlocked now), otherwise files a report.
 * Also shows the latest report's status on the card (รอตรวจ / ปลดล็อกแล้ว / ไม่พบยอด).
 */
export default function PaymentReport({ memoryId }: { memoryId: string }) {
  const t = useTranslations('payment.report');
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [status, setStatus] = useState<ReportStatus | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    authFetch(`/api/payment/report?memoryId=${encodeURIComponent(memoryId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => alive && setStatus(b?.status ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [memoryId]);

  const send = async () => {
    if (!file || !SLIP_TYPES.includes(file.type) || file.size > SLIP_MAX_BYTES) {
      setMessage({ text: t('badFile'), ok: false });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.set('memoryId', memoryId);
      form.set('slip', file);
      const res = await authFetch('/api/payment/report', { method: 'POST', body: form });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.status === 'activated') {
        setMessage({ text: t('activated'), ok: true });
        setTimeout(() => window.location.reload(), 1500);
      } else if (res.ok && (body.status === 'reported' || body.status === 'already_reported')) {
        setStatus('open');
        setOpen(false);
        setMessage({ text: body.status === 'reported' ? t('reported') : t('alreadyReported'), ok: true });
      } else {
        setMessage({ text: body.error?.startsWith?.('SLIP_') ? t('badFile') : t('error'), ok: false });
      }
    } catch {
      setMessage({ text: t('error'), ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="text-xs text-center">
      {status && (
        <p className="text-gray-600 mb-1">
          {t('statusLabel', { status: t(`status_${status}`) })}
        </p>
      )}
      {!open && status !== 'open' && (
        <button type="button" onClick={() => setOpen(true)} className="text-pink-600 hover:underline">
          {t('link')}
        </button>
      )}
      {open && (
        <div className="mt-2 p-3 rounded-xl bg-pink-50 border border-pink-100 text-left space-y-2">
          <p className="font-medium text-gray-800 flex items-center gap-1">
            <Receipt size={14} /> {t('title')}
          </p>
          <p className="text-gray-600">{t('hint')}</p>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="w-full px-3 py-2 rounded-lg bg-white border text-gray-700 truncate"
          >
            {file ? file.name : t('choose')}
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={send}
              disabled={!file || busy}
              className="flex-1 px-3 py-2 rounded-lg bg-pink-500 text-white disabled:opacity-60 inline-flex items-center justify-center gap-1"
            >
              {busy && <Loader2 size={14} className="animate-spin" />}
              {busy ? t('sending') : t('send')}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={busy}
              className="px-3 py-2 rounded-lg bg-white border text-gray-600"
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
      {message && (
        <p className={`mt-2 ${message.ok ? 'text-green-700' : 'text-red-600'}`}>{message.text}</p>
      )}
    </div>
  );
}
