'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import GiftSprite from './GiftSprite';
import { GIFT_IMAGES } from '@/lib/gift/assets';

// G-05 sparkles (art: น้องหลิว): twinkles around the box start as the lid flies
// off and keep twinkling for as long as the reveal is on screen (Liu 2026-12-11:
// "เล่นวนซ้ำเรื่อยๆ"). Each spot replays the 8-frame strip (its last frames are
// empty, so each loop ends invisible) after a short random pause, so the spots
// drift out of sync. Reduced motion: each spot shows once, then stays hidden.
// Purely decorative.

interface Spot {
  left: string;
  top: string;
  size: string;
  delayMs: number;
}

// Positions are % of the box container (512×656 frame), clustered around the lid opening.
const SPOTS: Spot[] = [
  { left: '-4%', top: '24%', size: '34%', delayMs: 0 },
  { left: '66%', top: '16%', size: '38%', delayMs: 120 },
  { left: '34%', top: '-2%', size: '30%', delayMs: 240 },
  { left: '74%', top: '48%', size: '28%', delayMs: 360 },
  { left: '-2%', top: '54%', size: '26%', delayMs: 480 },
];

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

function Twinkle({ spot, startMs }: { spot: Spot; startMs: number }) {
  // run = how many times this spot has started; 0 = waiting for the first start.
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const pause = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const t = setTimeout(() => { setRun(1); setPlaying(true); }, startMs + spot.delayMs);
    return () => { clearTimeout(t); clearTimeout(pause.current); };
  }, [startMs, spot.delayMs]);

  const onDone = useCallback(() => {
    setPlaying(false);
    if (prefersReducedMotion()) return;
    // pause 250–1050 ms before the next twinkle so the five spots don't sync up
    pause.current = setTimeout(() => { setRun((r) => r + 1); setPlaying(true); }, 250 + Math.random() * 800);
  }, []);

  if (!playing) return null;
  return (
    <div className="pointer-events-none absolute aspect-square" style={{ left: spot.left, top: spot.top, width: spot.size }}>
      <GiftSprite key={run} asset={GIFT_IMAGES.sparkle} onDone={onDone} className="h-full w-full" />
    </div>
  );
}

/** Render inside the (relative) box container. `startMs` = delay before the first twinkle. */
export default function GiftSparkles({ startMs = 0 }: { startMs?: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
      {SPOTS.map((spot, i) => (
        <Twinkle key={i} spot={spot} startMs={startMs} />
      ))}
    </div>
  );
}
