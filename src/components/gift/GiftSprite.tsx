'use client';

import { useEffect, useState } from 'react';
import type { GiftImageAsset } from '@/lib/gift/assets';
import { spriteDurationMs, spriteFrameStyle } from '@/lib/gift/sprite';

// Plays a horizontal sprite-sheet strip ONCE (frames/fps read from the asset
// manifest), then calls onDone. Mount it with a fresh `key` to replay.
// prefers-reduced-motion: no frame flipping — one still frame is held for the
// same duration, so the game's timing is identical either way.

interface Props {
  asset: GiftImageAsset;
  onDone: () => void;
  className?: string;
  label?: string;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

export default function GiftSprite({ asset, onDone, className, label }: Props) {
  const [reduced] = useState(prefersReducedMotion);
  const stillFrame = Math.floor(asset.frames / 2);
  const [frame, setFrame] = useState(reduced ? stillFrame : 0);

  useEffect(() => {
    const total = spriteDurationMs(asset);
    const done = setTimeout(onDone, total);
    if (reduced || asset.frames <= 1) return () => clearTimeout(done);
    const step = total / asset.frames;
    const started = performance.now();
    const tick = setInterval(() => {
      setFrame(Math.min(asset.frames - 1, Math.floor((performance.now() - started) / step)));
    }, step / 2);
    return () => {
      clearTimeout(done);
      clearInterval(tick);
    };
  }, [asset, onDone, reduced]);

  return (
    <div
      role="img"
      aria-label={label}
      data-sprite-frame={frame}
      className={className}
      style={{ backgroundImage: `url(${asset.file})`, backgroundRepeat: 'no-repeat', ...spriteFrameStyle(asset, frame) }}
    />
  );
}
