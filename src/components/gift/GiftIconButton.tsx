'use client';

import type { ReactNode } from 'react';
import type { GiftImageAsset } from '@/lib/gift/assets';
import { useArtOk } from './useArtOk';

/**
 * Bauble width on screen; height follows the art's aspect ratio.
 * - Phones, any orientation: 44px (the tap-target minimum).
 * - Large screens (≥768 wide AND ≥700 tall, i.e. iPad either way): bigger, because
 *   44px looked tiny on an iPad.
 * Kept as full literal classes so Tailwind can see them.
 */
export const ICON_SIZE = 'w-11 [@media(min-width:768px)_and_(min-height:700px)]:w-[60px]';

/**
 * A round tool button drawn as one of น้องหลิว's Christmas baubles (2026-12-17).
 * She drew only the normal state, so the other states are CSS:
 * - selected: gold glow that follows the bauble's outline
 * - disabled: faded
 * - busy: not faded (it is disabled only to stop a double tap); pulses with a "…" badge
 * If the file fails to load, it falls back to `fallbackClassName` + `emoji`
 * (the white circle from before).
 */
export default function GiftIconButton({
  art,
  emoji,
  label,
  selected = false,
  busy,
  fallbackClassName,
  testId,
  ...rest
}: {
  art: GiftImageAsset;
  emoji: ReactNode;
  label: string;
  selected?: boolean;
  /** Shown over the bauble (e.g. '…' while saving); in the fallback it replaces the emoji. */
  busy?: ReactNode;
  fallbackClassName: string;
  testId?: string;
} & Pick<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'disabled'>) {
  const { ok, imgProps } = useArtOk();
  const common = { type: 'button' as const, 'aria-label': label, 'data-testid': testId, 'data-selected': selected || undefined, ...rest };
  if (!ok) {
    return (
      <button {...common} className={fallbackClassName}>
        {busy ?? emoji}
      </button>
    );
  }
  return (
    <button
      {...common}
      data-art={art.file.split('/').pop()?.replace(/\.\w+$/, '')}
      className={`relative shrink-0 ${ICON_SIZE} transition-[transform,filter,opacity] duration-100 active:scale-90 active:brightness-90 disabled:active:scale-100 disabled:active:brightness-100 motion-reduce:transition-none motion-reduce:active:scale-100 ${busy ? '' : 'disabled:opacity-40'}`}
      style={{ aspectRatio: `${art.w} / ${art.h}` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        {...imgProps}
        src={art.file}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${
          selected ? '[filter:drop-shadow(0_0_2px_#fde68a)_drop-shadow(0_0_6px_#f59e0b)_drop-shadow(0_0_10px_#fbbf24)]' : 'drop-shadow-md'
        } ${busy ? 'animate-pulse' : ''}`}
      />
      {busy && (
        <span className="pointer-events-none absolute inset-x-0 top-[58%] mx-auto w-fit -translate-y-1/2 rounded-full bg-white px-2 text-base leading-tight font-bold text-[#3a2240] shadow">
          {busy}
        </span>
      )}
    </button>
  );
}
