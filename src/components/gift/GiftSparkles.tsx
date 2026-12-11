'use client';

import { useEffect, useState } from 'react';
import GiftSprite from './GiftSprite';
import { GIFT_IMAGES } from '@/lib/gift/assets';

// G-05 sparkle burst (art: น้องหลิว): a few twinkles pop around the box as the
// lid flies off. Each one plays the 8-frame strip once (its last frames are
// empty, so it ends invisible) and then unmounts. Purely decorative.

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

function Twinkle({ spot, startMs }: { spot: Spot; startMs: number }) {
  const [phase, setPhase] = useState<'wait' | 'play' | 'done'>('wait');

  useEffect(() => {
    const t = setTimeout(() => setPhase('play'), startMs + spot.delayMs);
    return () => clearTimeout(t);
  }, [startMs, spot.delayMs]);

  if (phase !== 'play') return null;
  return (
    <div className="pointer-events-none absolute aspect-square" style={{ left: spot.left, top: spot.top, width: spot.size }}>
      <GiftSprite asset={GIFT_IMAGES.sparkle} onDone={() => setPhase('done')} className="h-full w-full" />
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
