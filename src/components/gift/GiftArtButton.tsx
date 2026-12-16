'use client';

import type { ReactNode } from 'react';
import { GIFT_UI } from '@/lib/gift/assets';
import { useArtOk } from './useArtOk';

// น้องหลิว's G06 button art. Each is one frame, so pressed = darker + slightly smaller
// and disabled = faded, both in CSS. The button keeps the art's aspect ratio (no
// stretch: snow caps, stripes and brush ends stay as drawn); size it by width or height.
const VARIANTS = {
  // green, snow on top — the intro start button
  primary: { art: GIFT_UI.btnPrimary, pad: 'px-6 pt-0.5', shadow: '[text-shadow:0_1px_2px_rgba(20,60,20,0.9),0_0_6px_rgba(20,60,20,0.6)]' },
  // red/green candy stripes — the card-screen CTA; a darker shadow keeps white text readable on the stripes
  cta: { art: GIFT_UI.btnCta, pad: 'px-5', shadow: '[text-shadow:0_1px_2px_rgba(40,0,0,0.95),0_0_3px_rgba(40,0,0,0.9),0_0_10px_rgba(40,0,0,0.7)]' },
  // soft green brush — the small share button next to the CTA
  share: { art: GIFT_UI.btnShare, pad: 'px-3', shadow: '[text-shadow:0_1px_2px_rgba(10,50,10,0.95),0_0_6px_rgba(10,50,10,0.7)]' },
} as const;
export type GiftArtButtonVariant = keyof typeof VARIANTS;

/** If the art fails to load the button renders with `fallbackClassName` (the old look). */
export default function GiftArtButton({
  children,
  onClick,
  disabled,
  variant = 'primary',
  fallbackVariant,
  className = '',
  artClassName = '',
  fallbackClassName,
  testId,
  ariaLabel,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: GiftArtButtonVariant;
  /** Art to try when this variant's file fails, before `fallbackClassName`. */
  fallbackVariant?: GiftArtButtonVariant;
  /** Layout only (width, flex); applies with or without the art. */
  className?: string;
  /** Extra classes only when the art is shown (e.g. the size that drives the aspect ratio). */
  artClassName?: string;
  fallbackClassName: string;
  testId?: string;
  ariaLabel?: string;
}) {
  const { ok, imgProps } = useArtOk();
  if (!ok && fallbackVariant && fallbackVariant !== variant) {
    return (
      <GiftArtButton onClick={onClick} disabled={disabled} variant={fallbackVariant} className={className} fallbackClassName={fallbackClassName} testId={testId} ariaLabel={ariaLabel}>
        {children}
      </GiftArtButton>
    );
  }
  if (!ok) {
    return (
      <button type="button" onClick={onClick} disabled={disabled} data-testid={testId} aria-label={ariaLabel} className={`${className} ${fallbackClassName}`}>
        {children}
      </button>
    );
  }
  const v = VARIANTS[variant];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      aria-label={ariaLabel}
      data-art={v.art.file.split('/').pop()?.replace(/\.\w+$/, '')}
      className={`group relative flex items-center justify-center font-bold text-white ${v.pad} ${v.shadow} transition-[transform,filter] duration-100 active:scale-[0.97] active:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 disabled:active:brightness-100 motion-reduce:transition-none motion-reduce:active:scale-100 ${className} ${artClassName}`}
      style={{ aspectRatio: `${v.art.w} / ${v.art.h}` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...imgProps} src={v.art.file} alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-lg" />
      <span className="relative min-w-0 truncate">{children}</span>
    </button>
  );
}
