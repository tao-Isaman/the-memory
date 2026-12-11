import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import GiftCardTest from '@/components/gift/card-test/GiftCardTest';

// PROTOTYPE (Liu's idea, 2026-12-11): box opens → decorate a landscape card → save
// as PNG. A separate test route; the live /gift flow is untouched. Not indexed.

interface Props {
  params: Promise<{ locale: string }>;
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const metadata: Metadata = {
  title: 'การ์ดของขวัญ (ทดลอง) | The Memory',
  robots: { index: false, follow: false },
};

export default async function GiftCardTestPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <GiftCardTest />;
}
