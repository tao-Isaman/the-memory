// /gift card screen: pure model + maths for decorating the card.
// No React/DOM here, so it runs under `node --test`. Everything is in CARD units
// (a fixed 1500×1000 (3:2) landscape card); the page scales it to the screen and the
// PNG export draws the same model, so what you see is what you save.

export const CARD_W = 1500;
export const CARD_H = 1000;

export type Pt = { x: number; y: number };

export interface Stroke {
  color: string; // ignored when erase
  width: number;
  erase: boolean;
  points: Pt[];
}

interface ItemBase {
  id: string;
  x: number; // centre
  y: number;
  w: number; // box width (card units)
  rot: number; // degrees
}
export interface TextItem extends ItemBase {
  kind: 'text';
  text: string;
  color: string;
  fs: number; // font size (card units); scales with w
}
export interface StickerItem extends ItemBase {
  kind: 'sticker';
  src: string; // one of Liu's frame shapes (GIFT_FRAMES)
}
export type CardItem = TextItem | StickerItem;

export const PEN_COLORS = ['#d62f3a', '#1f8a4c', '#3a2240'] as const;
export const PEN_WIDTH = 9;
export const ERASER_WIDTH = 44;
export const MIN_ITEM_W = 60;
export const MAX_ITEM_W = 1400;
export const TEXT_LINE_HEIGHT = 1.3;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Screen point → card units, given the card's on-screen rect. */
export function toCard(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }): Pt {
  return { x: ((clientX - rect.left) / rect.width) * CARD_W, y: ((clientY - rect.top) / rect.height) * CARD_H };
}

/**
 * Two-finger gesture → new centre/width/rotation. `a0,b0` = finger positions at the
 * start, `a1,b1` now; the item follows the midpoint, scales with the finger spread
 * and turns with the finger angle.
 */
export function pinch(
  start: { x: number; y: number; w: number; rot: number },
  a0: Pt, b0: Pt, a1: Pt, b1: Pt,
): { x: number; y: number; w: number; rot: number } {
  const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1;
  const d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y);
  const ang0 = Math.atan2(b0.y - a0.y, b0.x - a0.x);
  const ang1 = Math.atan2(b1.y - a1.y, b1.x - a1.x);
  const m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 };
  const m1 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 };
  return {
    x: start.x + (m1.x - m0.x),
    y: start.y + (m1.y - m0.y),
    w: clamp(start.w * (d1 / d0), MIN_ITEM_W, MAX_ITEM_W),
    rot: start.rot + ((ang1 - ang0) * 180) / Math.PI,
  };
}

/**
 * Corner handle drag: the handle sits at the item's bottom-right corner; dragging it
 * scales (distance from the centre) and rotates (angle from the centre) together.
 */
export function handleTransform(
  start: { x: number; y: number; w: number; rot: number },
  p0: Pt, p1: Pt,
): { w: number; rot: number } {
  const c = { x: start.x, y: start.y };
  const r0 = Math.hypot(p0.x - c.x, p0.y - c.y) || 1;
  const r1 = Math.hypot(p1.x - c.x, p1.y - c.y);
  const a0 = Math.atan2(p0.y - c.y, p0.x - c.x);
  const a1 = Math.atan2(p1.y - c.y, p1.x - c.x);
  return { w: clamp(start.w * (r1 / r0), MIN_ITEM_W, MAX_ITEM_W), rot: start.rot + ((a1 - a0) * 180) / Math.PI };
}

/** Text font size follows its box: width changes scale the font by the same factor. */
export function scaledFont(item: TextItem, newW: number): number {
  return clamp((item.fs * newW) / item.w, 14, 400);
}

type Measure = (s: string) => number;

/**
 * Break text into lines that fit `maxW`. Thai has no spaces between words, so break
 * on word segments (Intl.Segmenter when present, else per character). Explicit
 * newlines are kept. The page renders these exact lines and the export draws them,
 * so the PNG wraps the same way as the screen.
 */
export function wrapText(text: string, maxW: number, measure: Measure): string[] {
  const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('th', { granularity: 'word' })
    : null;
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const pieces = seg ? Array.from(seg.segment(para), (s) => s.segment) : Array.from(para);
    let line = '';
    for (const piece of pieces) {
      const next = line + piece;
      if (line && measure(next) > maxW) {
        out.push(line.trimEnd());
        line = piece.trimStart();
        // a single piece wider than the box: split it per character
        while (measure(line) > maxW && line.length > 1) {
          let cut = line.length - 1;
          while (cut > 1 && measure(line.slice(0, cut)) > maxW) cut--;
          out.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      } else {
        line = next;
      }
    }
    out.push(line);
  }
  return out;
}

/** Item height in card units (stickers are square; text = its lines). */
export function itemHeight(item: CardItem, lines?: string[]): number {
  if (item.kind === 'sticker') return item.w;
  const n = Math.max(1, lines?.length ?? 1);
  return n * item.fs * TEXT_LINE_HEIGHT + item.fs * 0.4;
}

/** Minimal 2D-context surface used by the stroke painter (canvas or a test double). */
export interface PaintCtx {
  globalCompositeOperation: string;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  fillStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  stroke(): void;
  fill(): void;
}

/** Paint one stroke (smoothed through midpoints). Eraser strokes cut through the drawing layer. */
export function paintStroke(ctx: PaintCtx, s: Stroke): void {
  if (!s.points.length) return;
  ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
  ctx.strokeStyle = s.erase ? '#000' : s.color;
  ctx.fillStyle = s.erase ? '#000' : s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const p = s.points;
  if (p.length === 1) {
    ctx.beginPath();
    ctx.arc(p[0].x, p[0].y, s.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(p[0].x, p[0].y);
  for (let i = 1; i < p.length - 1; i++) {
    const mx = (p[i].x + p[i + 1].x) / 2;
    const my = (p[i].y + p[i + 1].y) / 2;
    ctx.quadraticCurveTo(p[i].x, p[i].y, mx, my);
  }
  const last = p[p.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

let seq = 0;
export const newId = () => `i${Date.now().toString(36)}${(seq++).toString(36)}`;

/** `?card=N` → background index: 1..count picks a G05 design, anything else is the plain card (0). */
export function cardBgFromParam(param: string | null, count: number): number {
  if (!param || !/^[1-9]\d*$/.test(param)) return 0;
  const n = Number(param);
  return n <= count ? n : 0;
}
