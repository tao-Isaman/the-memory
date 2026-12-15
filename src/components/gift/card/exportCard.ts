// /gift card screen: compose the card into a PNG on a canvas, from the same
// model the page renders (card units, see lib/gift/card.ts). Nothing is uploaded.

import { CARD_H, CARD_W, TEXT_LINE_HEIGHT, itemHeight, paintStroke, type CardItem, type Stroke } from '@/lib/gift/card';

export const CARD_BG = '#fffaf0';
export const CARD_BORDER = '#e7b347';
export const CARD_RADIUS = 40;
export const CARD_INSET = 26;
export const CARD_BORDER_W = 10;
/** Text box padding above the first line, as a fraction of the font size. */
export const TEXT_PAD_TOP = 0.2;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`image failed: ${src}`));
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

/**
 * Card background (matches the page): a G05 design image when one is chosen, else the
 * plain card = cream paper + a gold inner border. Clipped to the rounded corners.
 */
export function paintCardBackground(ctx: CanvasRenderingContext2D, bg?: HTMLImageElement | null) {
  ctx.fillStyle = CARD_BG;
  roundRect(ctx, 0, 0, CARD_W, CARD_H, CARD_RADIUS);
  ctx.fill();
  if (bg) {
    ctx.save();
    roundRect(ctx, 0, 0, CARD_W, CARD_H, CARD_RADIUS);
    ctx.clip();
    ctx.drawImage(bg, 0, 0, CARD_W, CARD_H);
    ctx.restore();
    return;
  }
  ctx.strokeStyle = CARD_BORDER;
  ctx.lineWidth = CARD_BORDER_W;
  roundRect(ctx, CARD_INSET, CARD_INSET, CARD_W - CARD_INSET * 2, CARD_H - CARD_INSET * 2, CARD_RADIUS - 14);
  ctx.stroke();
}

/**
 * Render the card to a PNG blob at `scale`× card units.
 * @param linesFor the wrapped lines of a text item, exactly as shown on screen.
 */
export async function exportCard(
  items: CardItem[],
  strokes: Stroke[],
  fontFamily: string,
  linesFor: (item: Extract<CardItem, { kind: 'text' }>) => string[],
  scale = 1.5,
  bgSrc: string | null = null,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(CARD_W * scale);
  canvas.height = Math.round(CARD_H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas not supported');
  ctx.scale(scale, scale);

  // transparent outside the rounded corners
  paintCardBackground(ctx, bgSrc ? await loadImage(bgSrc) : null);

  // Drawing layer on its own canvas, so the eraser only cuts the drawing.
  const ink = document.createElement('canvas');
  ink.width = CARD_W;
  ink.height = CARD_H;
  const inkCtx = ink.getContext('2d');
  if (inkCtx) for (const s of strokes) paintStroke(inkCtx, s);
  ctx.drawImage(ink, 0, 0);

  const images = new Map<string, HTMLImageElement>();
  await Promise.all(
    [...new Set(items.flatMap((i) => (i.kind === 'sticker' ? [i.src] : [])))].map(async (src) => {
      images.set(src, await loadImage(src));
    }),
  );
  if (document.fonts?.ready) await document.fonts.ready;

  for (const item of items) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate((item.rot * Math.PI) / 180);
    if (item.kind === 'sticker') {
      const img = images.get(item.src);
      if (img) ctx.drawImage(img, -item.w / 2, -item.w / 2, item.w, item.w);
    } else if (item.text.trim()) {
      const lines = linesFor(item);
      const h = itemHeight(item, lines);
      ctx.font = `${item.fs}px ${fontFamily}`;
      ctx.fillStyle = item.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((line, i) => {
        ctx.fillText(line, 0, -h / 2 + item.fs * TEXT_PAD_TOP + item.fs * TEXT_LINE_HEIGHT * (i + 0.5));
      });
    }
    ctx.restore();
  }

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('export failed'))), 'image/png'));
}
