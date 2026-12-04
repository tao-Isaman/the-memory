'use client';

import { useEffect, useRef } from 'react';
import { GIFT_CONFETTI } from '@/lib/gift/assets';

// Ambient paper confetti (น้องหลิว's 6 pieces, 2026-12-03) drifting down behind
// the gift game the whole time (boss 2026-12-04: "เอากระดาษโปรยไปอยู่ที่
// background แล้วให้แสดงตลอดเวลา"). The artist draws single still pieces; this
// canvas loop adds the motion: slow fall, spin, a paper "flip" (scaleY = cos)
// and a side-to-side flutter. Pieces that leave the bottom re-enter from the
// top, so the loop never ends. Sits under the UI (z-0, no pointer events).
// prefers-reduced-motion: renders nothing.

interface Piece {
  img: HTMLImageElement;
  x: number;
  y: number;
  vy: number;
  rot: number;
  vrot: number;
  flip: number;
  vflip: number;
  sway: number;
  swayAmp: number;
  size: number;
}

export default function GiftConfetti({ count = 46 }: { count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let W = 0;
    let H = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const imgs = GIFT_CONFETTI.map((a) => {
      const im = new Image();
      im.src = a.file;
      return im;
    });
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const spawn = (p: Partial<Piece>, i: number, anywhere: boolean): Piece => ({
      img: imgs[i % imgs.length],
      x: rnd(0, W),
      // first frame: spread over the whole screen; later re-entries start just above the top
      y: anywhere ? rnd(-H * 0.1, H) : rnd(-80, -20),
      vy: rnd(0.6, 1.7),
      rot: rnd(0, Math.PI * 2),
      vrot: rnd(-0.03, 0.03),
      flip: rnd(0, Math.PI * 2),
      vflip: rnd(0.03, 0.09),
      sway: rnd(0, Math.PI * 2),
      swayAmp: rnd(0.3, 1.1),
      size: rnd(16, 30),
      ...p,
    });
    const pieces: Piece[] = Array.from({ length: count }, (_, i) => spawn({}, i, true));

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // time-scaled so speed is the same at 60 Hz and 120 Hz; clamp after a hidden tab
      const k = Math.min(3, (now - last) / 16.7);
      last = now;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = 0.9;
      pieces.forEach((p, i) => {
        p.sway += 0.03 * k;
        p.x += Math.sin(p.sway) * p.swayAmp * k;
        p.y += p.vy * k;
        p.rot += p.vrot * k;
        p.flip += p.vflip * k;
        if (p.y > H + 40 || p.x < -60 || p.x > W + 60) pieces[i] = spawn({}, i, false);
        if (!p.img.complete || p.img.naturalWidth === 0) return;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.flip));
        ctx.drawImage(p.img, -p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [count]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 0 }} />;
}
