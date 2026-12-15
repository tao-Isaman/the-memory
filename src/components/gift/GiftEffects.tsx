'use client';

import { useEffect, useRef, useState } from 'react';
import type { GiftEffect } from '@/lib/gift/date';
import { GIFT_PARTICLES, GIFT_SNOWFLAKES } from '@/lib/gift/assets';

// Lightweight celebratory overlay for the gift reveal. Snow is pure CSS
// (cheap, no canvas); fireworks is a small self-contained canvas loop. Both are
// decorative only — pointer-events: none — so they never block the CTA.

function Snow() {
  // A fixed set of flakes with randomised fall timing, created once (render
  // data, so lazy state rather than a ref).
  const [flakes] = useState(() =>
    Array.from({ length: 40 }, (_, i) => ({
      left: Math.random() * 100,
      size: 14 + Math.random() * 20,
      art: (Math.random() * GIFT_SNOWFLAKES.length) | 0,
      delay: Math.random() * 6,
      dur: 6 + Math.random() * 6,
      drift: (Math.random() * 2 - 1) * 40,
      key: i,
    })),
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden" style={{ zIndex: 5 }}>
      {flakes.map((f) => (
        // eslint-disable-next-line @next/next/no-img-element -- tiny decorative sprite, many instances
        <img
          key={f.key}
          src={GIFT_SNOWFLAKES[f.art].file}
          alt=""
          width={f.size}
          height={f.size}
          className="absolute top-[-10%]"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            // CSS custom props consumed by the keyframes below.
            ['--drift' as string]: `${f.drift}px`,
            animation: `giftSnowFall ${f.dur}s linear ${f.delay}s infinite`,
            opacity: 0.9,
          }}
        />
      ))}
      <style>{`@keyframes giftSnowFall{0%{transform:translate(0,0) rotate(0);opacity:0}10%{opacity:.9}100%{transform:translate(var(--drift),110vh) rotate(360deg);opacity:.9}}`}</style>
    </div>
  );
}

const FIREWORK_COLORS = ['#ffd369', '#ff6b6b', '#4ecdc4', '#c084fc', '#ffffff', '#ff9ecf'];

// Dark outline round each burst so it still reads on the light, snowy backgrounds
// (boss + Liu 2026-12-15: "พลุบนฉากขาวไม่ชัด" → "ลองใส่ขอบสีเข้มรอบพลุ").
const FIREWORK_OUTLINE = '#6b4530'; // warm dark brown (Liu: brown, lighter than the purple)
const FIREWORK_OUTLINE_PX = 3; // in the 256px art; scales with the burst

/** Outline colour for a burst. Default: the brown above. `?outline=tint` (Liu's second option to
 *  compare): a darker shade of the burst's own colour (white bursts keep the brown). */
function outlineFor(color: string): string {
  const mode = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('outline') : null;
  if (mode !== 'tint' || color === '#ffffff') return FIREWORK_OUTLINE;
  const n = parseInt(color.slice(1), 16);
  const k = 0.55; // keep 55% of each channel = clearly darker, same hue
  const ch = (v: number) => Math.round(v * k).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

/** The white firework strip recoloured once per colour (canvas `source-atop`), keeping a little
 *  of the white so the burst core still glows, then laid over a dark outline. */
function tintStrip(img: HTMLImageElement, color: string): HTMLCanvasElement {
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const tinted = document.createElement('canvas');
  tinted.width = W;
  tinted.height = H;
  const t = tinted.getContext('2d');
  if (!t) return tinted;
  t.drawImage(img, 0, 0);
  t.globalCompositeOperation = 'source-atop';
  t.globalAlpha = color === '#ffffff' ? 0 : 0.82;
  t.fillStyle = color;
  t.fillRect(0, 0, W, H);

  // Outline: the burst's silhouette in the dark colour, stamped around it in 8 directions.
  const shape = document.createElement('canvas');
  shape.width = W;
  shape.height = H;
  const s = shape.getContext('2d');
  if (!s) return tinted;
  s.drawImage(img, 0, 0);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = outlineFor(color);
  s.fillRect(0, 0, W, H);

  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const o = out.getContext('2d');
  if (!o) return tinted;
  const r = FIREWORK_OUTLINE_PX;
  const fw = H; // frames are square (H×H) side by side; stamp per frame so outlines never bleed into a neighbour
  for (let fx = 0; fx < W; fx += fw) {
    o.save();
    o.beginPath();
    o.rect(fx, 0, fw, H);
    o.clip();
    for (let a = 0; a < 8; a++) {
      const dx = Math.round(Math.cos((a * Math.PI) / 4) * r);
      const dy = Math.round(Math.sin((a * Math.PI) / 4) * r);
      o.drawImage(shape, fx, 0, fw, H, fx + dx, dy, fw, H);
    }
    o.restore();
  }
  o.drawImage(tinted, 0, 0);
  return out;
}

function Fireworks() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    const onResize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    // Sprite bursts (art: น้องหลิว). Until the strip loads — or if it fails — the drawn-dot
    // bursts below are used, so the reveal never looks empty.
    const art = GIFT_PARTICLES.firework;
    let strips: HTMLCanvasElement[] = [];
    const img = new Image();
    img.onload = () => {
      strips = FIREWORK_COLORS.map((c) => tintStrip(img, c));
    };
    img.src = art.file;
    const frameMs = 1000 / (art.fps ?? 14);

    type S = { x: number; y: number; size: number; strip: number; born: number };
    type P = { x: number; y: number; vx: number; vy: number; life: number; color: string };
    let sprites: S[] = [];
    let particles: P[] = [];
    const burst = (now: number) => {
      // Liu's layout (2026-12-14 mockup): small bursts up in the sky band above the box.
      const cx = w * (0.08 + Math.random() * 0.84);
      const cy = h * (0.04 + Math.random() * 0.2);
      const ci = (Math.random() * FIREWORK_COLORS.length) | 0;
      if (strips.length) {
        const size = Math.min(w, h) * (0.16 + Math.random() * 0.14);
        sprites.push({ x: cx, y: cy, size, strip: ci, born: now });
        return;
      }
      const n = 28;
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n;
        const sp = 1.5 + Math.random() * 2.5;
        particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color: FIREWORK_COLORS[ci] });
      }
    };

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      acc += dt;
      if (acc > (strips.length ? 320 : 700)) {
        acc = 0;
        burst(now);
      }
      ctx.clearRect(0, 0, w, h);
      sprites = sprites.filter((s) => (now - s.born) / frameMs < art.frames);
      for (const s of sprites) {
        const f = Math.floor((now - s.born) / frameMs);
        ctx.drawImage(strips[s.strip], f * art.w, 0, art.w, art.h, s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
      }
      particles = particles.filter((p) => p.life > 0);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.03; // gravity
        p.vx *= 0.99;
        p.life -= 0.012;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(loop);
    };
    burst(performance.now());
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      img.onload = null;
    };
  }, []);
  // In front of the box/UI (z-10), like the sparkles (Liu 2026-12-14); pointer-events none so taps pass through.
  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0" style={{ zIndex: 15 }} />;
}

export default function GiftEffects({ kind }: { kind: GiftEffect }) {
  return kind === 'fireworks' ? <Fireworks /> : <Snow />;
}
