import type { Metadata } from 'next';
import { Suspense } from 'react';
import { setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import GiftGame from '@/components/gift/GiftGame';

interface Props {
  params: Promise<{ locale: string }>;
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// Static metadata (campaign mini-game, demo). Not indexed — it is a QR-only
// entry point, not an SEO landing.
export const metadata: Metadata = {
  title: 'กล่องของขวัญ 🎁 | The Memory',
  description: 'เปิดกล่องของขวัญ แล้วส่งความรู้สึกถึงคนที่คุณคิดถึง',
  robots: { index: false, follow: false },
  // Share card art by intern Liu (Nong Pu by the fireplace), text added by Zerem.
  openGraph: {
    title: 'เปิดกล่องของขวัญ 🎁 | The Memory',
    description: 'เปิดกล่องของขวัญ แล้วส่งความรู้สึกถึงคนที่คุณคิดถึง',
    siteName: 'The Memory',
    images: [{ url: '/gift/og-share.jpg', width: 1200, height: 630, alt: 'มาสคอตกล่องของขวัญ ข้างเตาผิงคริสต์มาส' }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'เปิดกล่องของขวัญ 🎁 | The Memory',
    description: 'เปิดกล่องของขวัญ แล้วส่งความรู้สึกถึงคนที่คุณคิดถึง',
    images: ['/gift/og-share.jpg'],
  },
};

export default async function GiftPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-[#1a1140]" />}>
      <GiftGame />
    </Suspense>
  );
}
