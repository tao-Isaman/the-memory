'use client';

import { GIFT_UI } from '@/lib/gift/assets';
import { ICON_SIZE } from './GiftIconButton';
import { useArtOk } from './useArtOk';

/**
 * Sound toggle as น้องหลิว's orange baubles (G06): on = speaker, off = speaker with a
 * red X. Both images stay mounted (one hidden) so a toggle never waits for a download;
 * if either fails, the button goes back to the white circle with 🔊/🔇.
 */
export default function GiftSoundButton({ on, onToggle, fallbackClassName }: { on: boolean; onToggle: () => void; fallbackClassName: string }) {
  const { ok, imgProps } = useArtOk();
  const label = on ? 'ปิดเสียงเพลง' : 'เปิดเสียงเพลง';
  if (!ok) {
    return (
      <button type="button" aria-label={label} data-testid="gift-sound" data-on={on || undefined} className={fallbackClassName} onClick={onToggle}>
        {on ? '🔊' : '🔇'}
      </button>
    );
  }
  const img = 'pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-md';
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      data-testid="gift-sound"
      data-on={on || undefined}
      data-art="icon-sound"
      style={{ aspectRatio: `${GIFT_UI.iconSoundOn.w} / ${GIFT_UI.iconSoundOn.h}` }}
      className={`relative shrink-0 ${ICON_SIZE} transition-[transform,filter] duration-100 active:scale-90 active:brightness-90 motion-reduce:transition-none motion-reduce:active:scale-100`}
      onClick={onToggle}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...imgProps} src={GIFT_UI.iconSoundOn.file} alt="" aria-hidden="true" draggable={false} className={`${img} ${on ? '' : 'invisible'}`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...imgProps} src={GIFT_UI.iconSoundOff.file} alt="" aria-hidden="true" draggable={false} className={`${img} ${on ? 'invisible' : ''}`} />
    </button>
  );
}
