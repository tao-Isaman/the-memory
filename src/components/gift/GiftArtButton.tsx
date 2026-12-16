'use client';

import type { ReactNode } from 'react';
import { GIFT_UI } from '@/lib/gift/assets';
import { useArtOk } from './useArtOk';

const ART = GIFT_UI.btnPrimary;

/**
 * Primary button on น้องหลิว's G06 art (green, snow on top). One frame only, so
 * pressed = darker + slightly smaller and disabled = faded, both in CSS. The button
 * keeps the art's aspect ratio (no stretch) so the snow caps stay as drawn; size it
 * by width. If the art fails to load it renders with `fallbackClassName` (the old look).
 */
export default function GiftArtButton({
  children,
  onClick,
  disabled,
  className = '',
  fallbackClassName,
  testId,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Layout only (width, flex); applies with or without the art. */
  className?: string;
  fallbackClassName: string;
  testId?: string;
}) {
  const { ok, imgProps } = useArtOk();
  if (!ok) {
    return (
      <button type="button" onClick={onClick} disabled={disabled} data-testid={testId} className={`${className} ${fallbackClassName}`}>
        {children}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      data-art="btn-primary"
      className={`group relative flex items-center justify-center px-[7%] pt-[1.5%] font-bold text-white [text-shadow:0_1px_2px_rgba(20,60,20,0.9),0_0_6px_rgba(20,60,20,0.6)] transition-[transform,filter] duration-100 active:scale-[0.97] active:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 disabled:active:brightness-100 motion-reduce:transition-none motion-reduce:active:scale-100 ${className}`}
      style={{ aspectRatio: `${ART.w} / ${ART.h}` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...imgProps} src={ART.file} alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-lg" />
      <span className="relative min-w-0 truncate">{children}</span>
    </button>
  );
}
