'use client';

import type { ReactNode } from 'react';
import { GIFT_PROGRESS as P } from '@/lib/gift/assets';
import { progressLayout } from '@/lib/gift/progress';
import { useArtOk } from './useArtOk';

/**
 * Ribbon-step progress bar on น้องหลิว's G06 art: frame → pale track → red fill
 * (clipped to the last node reached) → one bow node per tap. Fill and node changes
 * animate unless prefers-reduced-motion. Any layer missing → `fallback` (the old dots).
 * Landscape (iPad, phone on its side): the thin 5.5:1 strip grows past the box and the
 * max-w-md column so the bows stay readable. Portrait: up to 94vw (phone) but never past
 * the 400px column, so iPad portrait keeps the box width. Node size comes from assets.ts.
 */
export default function GiftProgressBar({ taps, total, fallback }: { taps: number; total: number; fallback: ReactNode }) {
  const { ok, imgProps } = useArtOk();
  if (!ok) return <>{fallback}</>;
  const { nodes, fillClipRightPct } = progressLayout({ left: P.trackLeft, right: P.trackRight, width: P.bg.w }, total, taps);
  const layer = 'pointer-events-none absolute inset-0 h-full w-full';
  const nodeW = `${(P.nodeOn.w / P.bg.w) * 100}%`;
  const top = `${(P.trackY / P.bg.h) * 100}%`;
  return (
    <div
      role="progressbar"
      aria-label="แกะโบว์"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={taps}
      data-testid="gift-progress"
      className="relative w-[min(94vw,46vh,400px)] max-w-none landscape:w-[min(88vw,72vh,640px)]"
      style={{ aspectRatio: `${P.bg.w} / ${P.bg.h}` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...imgProps} src={P.bg.file} alt="" className={layer} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...imgProps} src={P.track.file} alt="" className={layer} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        {...imgProps}
        src={P.fill.file}
        alt=""
        className={`${layer} transition-[clip-path] duration-300 ease-out motion-reduce:transition-none`}
        style={{ clipPath: `inset(0 ${fillClipRightPct}% 0 0)` }}
      />
      {nodes.map((n, i) => (
        <span
          key={i}
          data-on={n.on || undefined}
          className="absolute aspect-square -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${n.xPct}%`, top, width: nodeW }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img {...imgProps} src={P.nodeOff.file} alt="" className={layer} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            {...imgProps}
            src={P.nodeOn.file}
            alt=""
            className={`${layer} transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none ${n.on ? 'scale-100 opacity-100' : 'scale-50 opacity-0 motion-reduce:scale-100'}`}
          />
        </span>
      ))}
    </div>
  );
}
