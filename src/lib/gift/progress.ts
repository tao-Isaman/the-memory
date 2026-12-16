// Pure maths for the G06 ribbon-step progress bar (art: น้องหลิว 2026-12-16).
// The bar is stacked layers on one canvas (bg → track → fill → nodes); this
// works out where the nodes sit and how far the fill is shown, in % of the
// canvas width, so it scales with the rendered size. No React/DOM: unit-tested
// with node --test (progress.test.mjs).

export interface ProgressTrack {
  /** Track start / end x on the art canvas, px. */
  left: number;
  right: number;
  /** Canvas width, px. */
  width: number;
}

export interface ProgressLayout {
  /** One node per tap, left → right; `xPct` = node centre. */
  nodes: { xPct: number; on: boolean }[];
  /** CSS `clip-path: inset(0 <this>% 0 0)` for the fill layer. */
  fillClipRightPct: number;
}

const round = (n: number) => +n.toFixed(4);

/** Node i (1-based) sits at i/count along the track, so tap k fills up to node k. */
export function progressLayout(t: ProgressTrack, count: number, taps: number): ProgressLayout {
  const n = Math.max(1, Math.floor(count));
  const k = Math.min(n, Math.max(0, Math.floor(taps)));
  const xAt = (i: number) => round(((t.left + ((t.right - t.left) * i) / n) / t.width) * 100);
  const nodes = Array.from({ length: n }, (_, i) => ({ xPct: xAt(i + 1), on: i < k }));
  return { nodes, fillClipRightPct: k === 0 ? 100 : round(100 - xAt(k)) };
}
