'use client';

import { useMemo } from 'react';
import { GIFT_CONFETTI } from '@/lib/gift/assets';

// Surprise burst as น้องปู's lid pops (Liu's idea): a gold/white flash + her paper
// confetti shot out of the box. Cheap CSS only (transforms + opacity); reduced
// motion keeps the flash only. Fills its (relative) parent = the mascot box.

// Stable pseudo-random (render must stay pure): same seed → same value.
function rnd(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export default function GiftBurst({ delayMs = 400 }: { delayMs?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => {
        const a = (i / 30) * Math.PI * 2 + rnd(i + 1) * 0.4;
        const d = 38 + rnd(i + 31) * 46; // vmin
        return {
          src: GIFT_CONFETTI[i % GIFT_CONFETTI.length].file,
          style: {
            '--dx': `${(Math.cos(a) * d).toFixed(1)}vmin`,
            '--dy': `${(Math.sin(a) * d - 12).toFixed(1)}vmin`,
            '--rot': `${Math.round(rnd(i + 61) * 900 - 450)}deg`,
            animationDelay: `${delayMs + Math.round(rnd(i + 91) * 120)}ms`,
            width: `${(3.5 + rnd(i + 121) * 3).toFixed(1)}vmin`,
          } as React.CSSProperties,
        };
      }),
    [delayMs],
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-20" data-testid="gift-burst">
      <div
        className="gift-flash absolute left-1/2 top-[45%] aspect-square w-[160%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,1),rgba(255,231,150,0.9)_35%,rgba(255,200,90,0.35)_65%,rgba(255,200,90,0))]"
        style={{ animationDelay: `${Math.max(0, delayMs - 50)}ms` }}
      />
      {pieces.map((p, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={p.src} alt="" className="gift-piece absolute left-1/2 top-[45%] aspect-square" style={p.style} />
      ))}
      <style>{`@keyframes giftFlash{0%{opacity:0;transform:translate(-50%,-50%) scale(.25)}30%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}}.gift-flash{opacity:0;animation:giftFlash 1.1s ease-out forwards}@keyframes giftPiece{0%{opacity:1;transform:translate(-50%,-50%) rotate(0) scale(.4)}80%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) rotate(var(--rot)) scale(1)}}.gift-piece{opacity:0;animation:giftPiece 1.4s cubic-bezier(.15,.75,.35,1) forwards}@media (prefers-reduced-motion: reduce){.gift-piece{display:none}}`}</style>
    </div>
  );
}
