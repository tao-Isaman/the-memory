'use client';

import { useEffect, useRef } from 'react';
import { GIFT_CONFETTI } from '@/lib/gift/assets';

// Paper-confetti burst (น้องหลิว's wrap-1..6 pieces, 2026-12-03). The artist
// draws single still pieces; this canvas loop does all the motion: pieces burst
// up from the box, then fall with spin, a paper "flip" (scaleY = cos) and a
// side-to-side flutter. Mount it with a fresh `key` to replay. Decorative only.
// prefers-reduced-motion: renders nothing.

interface Piece {
  img: HTMLImageElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  flip: number;
  vflip: number;
  sway: number;
  size: number;
}

export default function GiftConfetti({ count = 140, durationMs = 3200 }: { count?: number; durationMs?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    const imgs = GIFT_CONFETTI.map((a) => {
      const im = new Image();
      im.src = a.file;
      return im;
    });
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const pieces: Piece[] = Array.from({ length: count }, (_, i) => ({
      img: imgs[i % imgs.length],
      x: W / 2 + rnd(-W * 0.15, W * 0.15),
      y: H * 0.45 + rnd(-30, 30),
      vx: rnd(-7, 7),
      vy: rnd(-17, -6),
      rot: rnd(0, Math.PI * 2),
      vrot: rnd(-0.15, 0.15),
      flip: rnd(0, Math.PI * 2),
      vflip: rnd(0.08, 0.22),
      sway: rnd(0, Math.PI * 2),
      size: rnd(22, 40),
    }));

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = now - start;
      ctx.clearRect(0, 0, W, H);
      const fade = t > durationMs - 700 ? Math.max(0, (durationMs - t) / 700) : 1;
      ctx.globalAlpha = fade;
      for (const p of pieces) {
        p.vy = Math.min(p.vy + 0.35, 3.2); // gravity, capped like air drag on paper
        p.vx *= 0.97;
        p.sway += 0.06;
        p.x += p.vx + Math.sin(p.sway) * 0.9;
        p.y += p.vy;
        p.rot += p.vrot;
        p.flip += p.vflip;
        if (!p.img.complete || p.img.naturalWidth === 0) continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.flip));
        ctx.drawImage(p.img, -p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      }
      if (t < durationMs) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [count, durationMs]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 h-full w-full" style={{ zIndex: 30 }} />;
}
