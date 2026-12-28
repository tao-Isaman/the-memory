import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';

interface Props {
  params: Promise<{ locale: string }>;
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// Printable A4 QR poster for the gift-box campaign (G-07).
// Watercolor art by intern Liu, text + QR (→ memory.korat.tech/gift) by Zerem.
export const metadata: Metadata = {
  title: 'โปสเตอร์กล่องของขวัญ 🎁 | The Memory',
  description: 'โปสเตอร์ A4 พร้อม QR สแกนเล่น "เปิดกล่องของขวัญ" ดาวน์โหลดไปพิมพ์ได้',
  robots: { index: false, follow: false },
};

export default async function GiftPosterPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="min-h-screen bg-[#fbf3ee] px-4 py-8 text-[#5a2e2a]">
      <div className="mx-auto flex max-w-md flex-col items-center gap-5">
        <h1 className="text-center text-2xl font-bold">โปสเตอร์ เปิดกล่องของขวัญ</h1>
        <p className="text-center text-sm opacity-80">
          ขนาด A4 · 300 dpi · สแกน QR แล้วเล่นที่ memory.korat.tech/gift
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/gift/poster-preview.webp"
          width={900}
          height={1273}
          alt="โปสเตอร์สีน้ำ มาสคอตกล่องของขวัญบนโต๊ะดินเนอร์คริสต์มาส พร้อม QR"
          className="h-auto w-full rounded-xl shadow-lg"
        />
        <a
          href="/gift/poster-a4.jpg"
          download="the-memory-gift-poster-a4.jpg"
          className="rounded-full bg-[#c0392b] px-6 py-3 font-semibold text-white shadow active:scale-95"
        >
          ดาวน์โหลดไฟล์พิมพ์ (A4)
        </a>
        <Link href="/gift" className="text-sm underline opacity-80">
          ลองเล่นเปิดกล่องของขวัญ
        </Link>
        <p className="text-center text-xs opacity-60">ภาพวาดโดย น้องหลิว · The Memory</p>
      </div>
    </main>
  );
}
