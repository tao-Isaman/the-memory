// Pure maths for a horizontal sprite-sheet strip (see GiftImageAsset in
// assets.ts). Kept free of React/DOM so it can be unit-tested with node --test.

export interface SpriteSheet {
  frames: number;
  fps?: number;
}

const DEFAULT_FPS = 8;

/** One full play-through in ms (frames / fps). */
export function spriteDurationMs(s: SpriteSheet): number {
  const fps = s.fps && s.fps > 0 ? s.fps : DEFAULT_FPS;
  return Math.round((Math.max(1, s.frames) / fps) * 1000);
}

/**
 * CSS for showing frame `i` of the strip at any rendered size: the sheet is
 * scaled to `frames * 100%` wide and frame i sits at i/(frames-1) along it.
 */
export function spriteFrameStyle(s: SpriteSheet, i: number): { backgroundSize: string; backgroundPosition: string } {
  const n = Math.max(1, s.frames);
  const idx = Math.min(n - 1, Math.max(0, Math.floor(i)));
  const x = n === 1 ? 0 : (idx / (n - 1)) * 100;
  return { backgroundSize: `${n * 100}% 100%`, backgroundPosition: `${x}% 0%` };
}
