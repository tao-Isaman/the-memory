'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GIFT_CARD_BGS, GIFT_FRAMES, GIFT_SNOWFLAKES, GIFT_UI } from '@/lib/gift/assets';
import {
  CARD_H, CARD_W, ERASER_WIDTH, PEN_COLORS, PEN_WIDTH, TEXT_LINE_HEIGHT,
  clamp, handleTransform, itemHeight, newId, paintStroke, pinch, scaledFont, toCard, wrapText,
  type CardItem, type Pt, type Stroke, type TextItem,
} from '@/lib/gift/card';
import { CARD_BG, CARD_BORDER, CARD_BORDER_W, CARD_INSET, CARD_RADIUS, TEXT_PAD_TOP, exportCard } from './exportCard';
import GiftArtButton from '../GiftArtButton';
import GiftSoundButton from '../GiftSoundButton';
import GiftIconButton from '../GiftIconButton';

// /gift card screen (น้องหลิว's idea, boss 2026-12-15): after น้องปู opens, a landscape
// card the viewer decorates — text boxes, finger/mouse drawing, Liu's frame-shape and
// snowflake stickers, and one of her G05 card designs as the background (or the plain
// card) — then saves as a PNG (composed on a canvas, never uploaded). The game's CTA
// ("สร้างของขวัญให้ … จริง") and share sit under the card.
//
// Gestures (Pointer Events only, so touch + mouse + pen share one path):
//  - arrange mode: drag an item to move it; two fingers on the card pinch-scale and
//    rotate the selected item; the corner ↻ handle scales+rotates with one finger
//    (or the mouse); ✕ deletes; tapping a selected text box edits it.
//  - draw mode: one finger/mouse draws; 3 colours, eraser, undo.
// Everything is kept in card units (1600×1000) and scaled to fit the screen.

type Mode = 'arrange' | 'draw';

type Gesture =
  | { kind: 'item'; id: string; start: { x: number; y: number; w: number; rot: number }; pts: Map<number, { s: Pt; c: Pt }>; moved: boolean; wasSelected: boolean }
  | { kind: 'handle'; id: string; start: { x: number; y: number; w: number; rot: number }; pid: number; p0: Pt }
  | { kind: 'draw'; pid: number; stroke: Stroke };

// One shared offscreen 2D context for measuring text (created on first use, client only).
let measureCtx: CanvasRenderingContext2D | null | undefined;
function measurer(): CanvasRenderingContext2D | null {
  if (measureCtx === undefined) measureCtx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  return measureCtx;
}

const TEXT_COLORS = ['#3a2240', '#d62f3a', '#1f8a4c', '#c98a12', '#ffffff'] as const;

// Stickers: Liu's 12 frame shapes + her 3 snowflakes (no digit tiles — her call).
const STICKERS = [...GIFT_FRAMES, ...GIFT_SNOWFLAKES].map((f) => f.file);

// Width kept free on each side of the card for the tool columns (landscape).
const SIDE_TOOLS_PX = 60;

interface Props {
  name: string;
  /** 0 = plain card, 1..6 = G05 design (from ?card=). */
  initialBg: number;
  soundOn: boolean;
  /** Undefined = no music track, so no sound button. */
  onToggleSound?: () => void;
  onCta: () => void;
  onShare: () => void;
  /** A PNG was made (for analytics). `bg` = background index. */
  onSaved: (bg: number) => void;
}

export default function GiftCardEditor({ name, initialBg, soundOn, onToggleSound, onCta, onShare, onSaved }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const [cardPx, setCardPx] = useState(0); // on-screen card width
  // Starts with a greeting the viewer can edit, move or delete.
  const [items, setItems] = useState<CardItem[]>(() => [
    { kind: 'text', id: 'greeting', x: CARD_W / 2, y: CARD_H * 0.46, w: 900, rot: 0, text: `ถึง ${name} 💛`, color: TEXT_COLORS[1], fs: 96 },
  ]);
  const [bg, setBg] = useState(initialBg);
  const [bgPicker, setBgPicker] = useState(true); // shown on arrival so the designs are discovered
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('arrange');
  const [pen, setPen] = useState<string>(PEN_COLORS[0]);
  const [eraser, setEraser] = useState(false);
  const [picker, setPicker] = useState(false);
  const [editing, setEditing] = useState<{ id: string; text: string; color: string } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [portraitOk, setPortraitOk] = useState(false);
  const [lockMsg, setLockMsg] = useState('');
  const [fontFamily, setFontFamily] = useState('sans-serif');
  const [fontsTick, setFontsTick] = useState(0);
  const gesture = useRef<Gesture | null>(null);

  // ---- fit the card into the area above the CTA bar, 16:10 ----
  // Landscape: leave room for the tool columns on both sides. Portrait (rotate hint
  // dismissed): use the full width, the tools overlap the card's edges.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      const side = width > height ? SIDE_TOOLS_PX * 2 : 0;
      setCardPx(Math.max(0, Math.floor(Math.min(width * 0.96 - side, height * 0.96 * (CARD_W / CARD_H)))));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = cardPx / CARD_W;

  // ---- text measurement shared by the page and the PNG export ----
  useEffect(() => {
    if (stageRef.current) setFontFamily(getComputedStyle(stageRef.current).fontFamily || 'sans-serif');
    document.fonts?.ready.then(() => setFontsTick((t) => t + 1));
  }, []);
  const linesFor = useCallback(
    (t: TextItem) => {
      void fontsTick; // re-measure once web fonts are ready
      const ctx = measurer();
      if (!ctx) return [t.text];
      ctx.font = `${t.fs}px ${fontFamily}`;
      return wrapText(t.text || ' ', t.w - t.fs * 0.4, (str) => ctx.measureText(str).width);
    },
    [fontFamily, fontsTick],
  );

  // ---- drawing layer ----
  const repaint = useCallback((list: Stroke[]) => {
    const ctx = inkRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, CARD_W, CARD_H);
    for (const s of list) paintStroke(ctx, s);
  }, []);
  useEffect(() => repaint(strokes), [strokes, repaint]);

  const cardPoint = (e: React.PointerEvent | PointerEvent): Pt => {
    const r = stageRef.current!.getBoundingClientRect();
    return toCard(e.clientX, e.clientY, r);
  };
  const update = (id: string, patch: Partial<CardItem>) =>
    setItems((list) => list.map((it) => (it.id === id ? ({ ...it, ...patch } as CardItem) : it)));
  const itemById = (id: string) => items.find((i) => i.id === id);

  // ---- pointer handling (one handler set on the stage) ----
  const onDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-ui]')) return; // ✕ button etc.
    const p = cardPoint(e);

    if (mode === 'draw') {
      if (gesture.current) return; // one finger draws; ignore extra fingers
      stageRef.current!.setPointerCapture(e.pointerId);
      const stroke: Stroke = { color: pen, width: eraser ? ERASER_WIDTH : PEN_WIDTH, erase: eraser, points: [p] };
      gesture.current = { kind: 'draw', pid: e.pointerId, stroke };
      const ctx = inkRef.current?.getContext('2d');
      if (ctx) paintStroke(ctx, stroke);
      return;
    }

    const g = gesture.current;
    // a second finger joins a gesture on an item → pinch (wherever it lands)
    if (g?.kind === 'item' && g.pts.size === 1) {
      stageRef.current!.setPointerCapture(e.pointerId);
      const it = itemById(g.id);
      if (!it) return;
      g.start = { x: it.x, y: it.y, w: it.w, rot: it.rot };
      for (const v of g.pts.values()) v.s = v.c;
      g.pts.set(e.pointerId, { s: p, c: p });
      g.moved = true;
      return;
    }
    if (g) return;

    const handle = target.closest<HTMLElement>('[data-handle]');
    const itemEl = target.closest<HTMLElement>('[data-item]');
    const id = handle?.dataset.handle ?? itemEl?.dataset.item;
    if (!id) {
      setSelected(null);
      return;
    }
    const it = itemById(id);
    if (!it) return;
    stageRef.current!.setPointerCapture(e.pointerId);
    const start = { x: it.x, y: it.y, w: it.w, rot: it.rot };
    if (handle) {
      gesture.current = { kind: 'handle', id, start, pid: e.pointerId, p0: p };
    } else {
      gesture.current = { kind: 'item', id, start, pts: new Map([[e.pointerId, { s: p, c: p }]]), moved: false, wasSelected: selected === id };
      // bring to front
      setItems((list) => [...list.filter((x) => x.id !== id), it]);
    }
    setSelected(id);
  };

  const onMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    const p = cardPoint(e);
    if (g.kind === 'draw') {
      if (e.pointerId !== g.pid) return;
      const pts = g.stroke.points;
      const prev = pts[pts.length - 1];
      if (Math.hypot(p.x - prev.x, p.y - prev.y) < 2) return;
      pts.push(p);
      const ctx = inkRef.current?.getContext('2d');
      if (ctx) paintStroke(ctx, { ...g.stroke, points: [prev, p] });
      return;
    }
    if (g.kind === 'handle') {
      if (e.pointerId !== g.pid) return;
      const it = itemById(g.id);
      const t = handleTransform(g.start, g.p0, p);
      if (it?.kind === 'text') update(g.id, { ...t, fs: scaledFont(it, t.w) }); // font follows the box
      else update(g.id, t);
      return;
    }
    const v = g.pts.get(e.pointerId);
    if (!v) return;
    v.c = p;
    const [a, b] = [...g.pts.values()];
    if (b) {
      const t = pinch(g.start, a.s, b.s, a.c, b.c);
      const it = itemById(g.id);
      if (it?.kind === 'text') update(g.id, { ...t, fs: scaledFont(it, t.w) });
      else update(g.id, t);
    } else {
      const dx = a.c.x - a.s.x;
      const dy = a.c.y - a.s.y;
      if (Math.hypot(dx, dy) * scale > 10) g.moved = true; // ~10 screen px: a finger jitters, a drag doesn't
      update(g.id, { x: clamp(g.start.x + dx, 0, CARD_W), y: clamp(g.start.y + dy, 0, CARD_H) });
    }
  };

  const onUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'draw') {
      if (e.pointerId !== g.pid) return;
      const stroke = g.stroke;
      gesture.current = null;
      setStrokes((s) => [...s, stroke]);
      return;
    }
    if (g.kind === 'handle') {
      if (e.pointerId === g.pid) gesture.current = null;
      return;
    }
    g.pts.delete(e.pointerId);
    if (g.pts.size === 1) {
      // back to one finger: continue dragging from here
      const it = itemById(g.id);
      if (it) g.start = { x: it.x, y: it.y, w: it.w, rot: it.rot };
      for (const v of g.pts.values()) v.s = v.c;
      return;
    }
    if (g.pts.size === 0) {
      gesture.current = null;
      const it = itemById(g.id);
      // tap on an already-selected text box → edit it
      if (!g.moved && g.wasSelected && it?.kind === 'text') setEditing({ id: it.id, text: it.text, color: it.color });
    }
  };

  // ---- actions ----
  const addText = () => {
    const id = newId();
    const t: TextItem = { kind: 'text', id, x: CARD_W / 2, y: CARD_H / 2, w: 760, rot: 0, text: '', color: TEXT_COLORS[0], fs: 72 };
    setItems((l) => [...l, t]);
    setSelected(id);
    setMode('arrange');
    setEditing({ id, text: '', color: t.color });
  };
  const addSticker = (src: string) => {
    const id = newId();
    const j = () => (Math.random() - 0.5) * 240;
    setItems((l) => [...l, { kind: 'sticker', id, src, x: CARD_W / 2 + j(), y: CARD_H / 2 + j() * 0.6, w: 240, rot: Math.round((Math.random() - 0.5) * 24) }]);
    setSelected(id);
    setMode('arrange');
    setPicker(false);
  };
  const pickBg = (i: number) => {
    setBg(i);
    setBgPicker(false);
  };
  const remove = (id: string) => {
    setItems((l) => l.filter((i) => i.id !== id));
    setSelected(null);
  };
  const finishEdit = () => {
    if (!editing) return;
    const text = editing.text.replace(/\s+$/, '');
    if (!text) remove(editing.id);
    else update(editing.id, { text, color: editing.color });
    setEditing(null);
  };
  const save = async () => {
    setSaving(true);
    setSelected(null);
    try {
      const blob = await exportCard(items, strokes, fontFamily, linesFor, 1.5, bg ? GIFT_CARD_BGS[bg - 1].file : null);
      setSaved((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
      onSaved(bg);
    } catch (err) {
      alert(`บันทึกรูปไม่สำเร็จ: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };
  const tryLandscape = async () => {
    setLockMsg('');
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
      const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      if (!o?.lock) throw new Error('no lock');
      await o.lock('landscape');
    } catch {
      setLockMsg('เครื่องนี้หมุนให้อัตโนมัติไม่ได้ (เช่น iPhone) หมุนมือถือเองได้เลยนะ');
    }
  };

  const btn = 'flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-xl text-[#3a2240] shadow-md active:scale-95';
  const on = 'ring-4 ring-amber-400';

  return (
    <div
      className="absolute inset-0 z-20 flex select-none flex-col overflow-hidden bg-[#1a1140]/35 text-white [text-shadow:none]"
      style={{ height: '100dvh', touchAction: 'none' }}
      data-testid="gift-card-screen"
      data-bg={bg}
    >
      {/* ---- card area (the card is centred in it; tools overlay its sides) ---- */}
      <div ref={wrapRef} className="relative min-h-0 flex-1">
      <div
        className="card-enter absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 shadow-[0_10px_40px_rgba(0,0,0,.45)]"
        style={{ width: cardPx, height: (cardPx * CARD_H) / CARD_W, borderRadius: CARD_RADIUS * scale }}
      >
        <div
          ref={stageRef}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="absolute left-0 top-0 origin-top-left overflow-hidden"
          style={{ width: CARD_W, height: CARD_H, transform: `scale(${scale})`, background: CARD_BG, borderRadius: CARD_RADIUS, touchAction: 'none', cursor: mode === 'draw' ? 'crosshair' : 'default' }}
        >
          {bg ? (
            // G05 design (same image the export draws)
            // eslint-disable-next-line @next/next/no-img-element
            <img src={GIFT_CARD_BGS[bg - 1].file} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />
          ) : (
            // plain card: gold inner border (same as the export)
            <div
              aria-hidden
              className="pointer-events-none absolute"
              style={{ inset: CARD_INSET - CARD_BORDER_W / 2, border: `${CARD_BORDER_W}px solid ${CARD_BORDER}`, borderRadius: CARD_RADIUS - 14 }}
            />
          )}
          <canvas ref={inkRef} width={CARD_W} height={CARD_H} className="pointer-events-none absolute inset-0 h-full w-full" />

          {items.map((it) => {
            const lines = it.kind === 'text' ? linesFor(it) : [];
            const h = itemHeight(it, lines);
            const sel = selected === it.id && mode === 'arrange';
            return (
              <div
                key={it.id}
                data-item={it.id}
                className="absolute"
                style={{
                  left: it.x - it.w / 2,
                  top: it.y - h / 2,
                  width: it.w,
                  height: h,
                  transform: `rotate(${it.rot}deg)`,
                  pointerEvents: mode === 'draw' ? 'none' : 'auto',
                  outline: sel ? `${4 / scale}px dashed #e7b347` : 'none',
                  outlineOffset: 6 / scale,
                }}
              >
                {it.kind === 'sticker' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.src} alt="" draggable={false} className="pointer-events-none h-full w-full object-contain" />
                ) : (
                  <div
                    className="pointer-events-none whitespace-pre text-center"
                    style={{ color: it.color, fontSize: it.fs, lineHeight: TEXT_LINE_HEIGHT, paddingTop: it.fs * TEXT_PAD_TOP }}
                  >
                    {it.text ? lines.join('\n') : <span className="opacity-40">แตะเพื่อพิมพ์</span>}
                  </div>
                )}
                {sel && (
                  <>
                    <button
                      type="button"
                      data-ui
                      aria-label="ลบ"
                      onClick={() => remove(it.id)}
                      className="absolute flex items-center justify-center rounded-full bg-rose-500 font-bold text-white shadow"
                      style={{ left: -22 / scale, top: -22 / scale, width: 44 / scale, height: 44 / scale, fontSize: 22 / scale }}
                    >
                      ✕
                    </button>
                    {it.kind === 'text' && (
                      <button
                        type="button"
                        data-ui
                        aria-label="แก้ข้อความ"
                        onClick={() => setEditing({ id: it.id, text: it.text, color: it.color })}
                        className="absolute flex items-center justify-center rounded-full bg-white font-bold text-[#3a2240] shadow"
                        style={{ right: -22 / scale, top: -22 / scale, width: 44 / scale, height: 44 / scale, fontSize: 22 / scale }}
                      >
                        ✎
                      </button>
                    )}
                    <div
                      data-handle={it.id}
                      aria-label="ย่อขยาย/หมุน"
                      className="absolute flex items-center justify-center rounded-full bg-amber-400 font-bold text-[#3a2240] shadow"
                      style={{ right: -22 / scale, bottom: -22 / scale, width: 44 / scale, height: 44 / scale, fontSize: 22 / scale, touchAction: 'none' }}
                    >
                      ↻
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      </div>

      {/* ---- tools (left: draw, right: add/background/save/sound) ---- */}
      <div className="absolute left-2 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-2 [@media(max-height:440px)]:gap-1" style={{ left: 'max(0.5rem, env(safe-area-inset-left))' }}>
        <GiftIconButton art={GIFT_UI.iconArrange} emoji="✋" label="จัดวาง" testId="gift-tool-arrange" selected={mode === 'arrange'} fallbackClassName={`${btn} ${mode === 'arrange' ? on : ''}`} onClick={() => setMode('arrange')} />
        <GiftIconButton art={GIFT_UI.iconDraw} emoji="✏️" label="วาดเขียน" testId="gift-tool-draw" selected={mode === 'draw'} fallbackClassName={`${btn} ${mode === 'draw' ? on : ''}`} onClick={() => { setMode('draw'); setSelected(null); }} />
        {mode === 'draw' && (
          <>
            {PEN_COLORS.map((c) => (
              <button key={c} type="button" aria-label={`สี ${c}`} className={`${btn} ${!eraser && pen === c ? on : ''}`} onClick={() => { setPen(c); setEraser(false); }}>
                <span className="h-6 w-6 rounded-full" style={{ background: c }} />
              </button>
            ))}
            <GiftIconButton art={GIFT_UI.iconEraser} emoji="🧽" label="ยางลบ" testId="gift-tool-eraser" selected={eraser} fallbackClassName={`${btn} ${eraser ? on : ''}`} onClick={() => setEraser(true)} />
            <GiftIconButton art={GIFT_UI.iconUndo} emoji="↶" label="ย้อนกลับ" testId="gift-tool-undo" fallbackClassName={`${btn} disabled:opacity-40`} disabled={!strokes.length} onClick={() => setStrokes((s) => s.slice(0, -1))} />
          </>
        )}
      </div>
      <div className="absolute top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-2 [@media(max-height:440px)]:gap-1" style={{ right: 'max(0.5rem, env(safe-area-inset-right))' }}>
        <GiftIconButton art={GIFT_UI.iconText} emoji="T" label="เพิ่มข้อความ" testId="gift-tool-text" fallbackClassName={btn} onClick={addText} />
        <GiftIconButton art={GIFT_UI.iconSticker} emoji="⭐" label="สติกเกอร์" testId="gift-tool-sticker" selected={picker} fallbackClassName={`${btn} ${picker ? on : ''}`} onClick={() => { setPicker((p) => !p); setBgPicker(false); }} />
        <GiftIconButton art={GIFT_UI.iconCardBg} emoji="🖼️" label="เลือกลายการ์ด" testId="gift-tool-cardbg" selected={bgPicker} fallbackClassName={`${btn} ${bgPicker ? on : ''}`} onClick={() => { setBgPicker((p) => !p); setPicker(false); }} />
        <GiftIconButton art={GIFT_UI.iconSave} emoji="💾" label="บันทึกเป็นรูป" testId="gift-tool-save" busy={saving ? '…' : undefined} fallbackClassName={`${btn} bg-amber-400`} disabled={saving} onClick={save} />
        {onToggleSound && <GiftSoundButton on={soundOn} onToggle={onToggleSound} fallbackClassName={btn} />}
      </div>

      {/* ---- pickers (top of the screen, over the card's top edge) ---- */}
      {picker && (
        <div className="absolute inset-x-0 top-0 z-30 flex justify-center p-2" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
          <div className="flex max-w-full gap-2 overflow-x-auto rounded-2xl bg-white/95 p-2 shadow-xl" style={{ touchAction: 'pan-x' }}>
            {STICKERS.map((src) => (
              <button key={src} type="button" aria-label="เพิ่มสติกเกอร์" onClick={() => addSticker(src)} className="h-14 w-14 shrink-0 rounded-xl bg-[#fffaf0] p-1 active:scale-95">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" draggable={false} className="h-full w-full object-contain" />
              </button>
            ))}
          </div>
        </div>
      )}
      {bgPicker && (
        <div className="absolute inset-x-0 top-0 z-30 flex justify-center p-2" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
          <div className="flex max-w-full items-center gap-2 overflow-x-auto rounded-2xl bg-white/95 p-2 text-[#3a2240] shadow-xl" style={{ touchAction: 'pan-x' }}>
            <span className="shrink-0 px-1 text-xs font-semibold">ลายการ์ด</span>
            {[null, ...GIFT_CARD_BGS].map((b, i) => (
              <button
                key={i}
                type="button"
                aria-label={i ? `ลายการ์ดแบบที่ ${i}` : 'การ์ดเรียบ'}
                data-testid={`gift-card-bg-${i}`}
                onClick={() => pickBg(i)}
                className={`relative h-12 w-[4.8rem] shrink-0 overflow-hidden rounded-lg border border-black/10 active:scale-95 ${bg === i ? 'ring-4 ring-amber-400' : ''}`}
                style={{ background: CARD_BG }}
              >
                {b ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={b.file} alt="" draggable={false} className="h-full w-full object-cover" />
                ) : (
                  <span className="absolute inset-[5px] rounded border-2" style={{ borderColor: CARD_BORDER }} />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ---- the game's CTA under the card ---- */}
      <div className="relative z-20 flex shrink-0 items-center justify-center gap-2 px-3 pt-1" style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}>
        <GiftArtButton
          onClick={onCta}
          testId="gift-cta"
          variant="cta"
          fallbackVariant="primary"
          className="min-w-0 max-w-[22rem] flex-1 text-sm"
          fallbackClassName="truncate rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-5 py-2.5 font-bold text-[#2a1140] shadow-lg active:scale-95"
        >
          สร้างของขวัญให้ {name} จริง ✨
        </GiftArtButton>
        <GiftArtButton
          onClick={onShare}
          variant="share"
          testId="gift-share"
          ariaLabel="แชร์เกมนี้ให้เพื่อน"
          className="shrink-0 text-sm"
          artClassName="h-11"
          fallbackClassName="rounded-full border border-white/50 bg-[#2a1140]/60 px-4 py-2.5 font-normal text-white active:scale-95"
        >
          แชร์ 🔗
        </GiftArtButton>
      </div>

      {/* ---- text editor ---- */}
      {editing && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-4 text-[#3a2240] shadow-2xl">
            <textarea
              autoFocus
              value={editing.text}
              onChange={(e) => setEditing({ ...editing, text: e.target.value.slice(0, 200) })}
              placeholder="พิมพ์ข้อความบนการ์ด…"
              rows={3}
              className="w-full resize-none rounded-xl border border-[#e7b347] p-3 text-lg focus:outline-none"
              style={{ color: editing.color === '#ffffff' ? '#3a2240' : editing.color }}
            />
            <div className="mt-3 flex items-center gap-2">
              {TEXT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`สีข้อความ ${c}`}
                  onClick={() => setEditing({ ...editing, color: c })}
                  className={`h-8 w-8 rounded-full border border-black/20 ${editing.color === c ? 'ring-4 ring-amber-400' : ''}`}
                  style={{ background: c }}
                />
              ))}
              <button type="button" onClick={finishEdit} className="ml-auto rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-5 py-2 font-bold text-[#2a1140]">
                เสร็จ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---- saved image ---- */}
      {saved && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/80 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={saved} alt="การ์ดของคุณ" className="max-h-[70dvh] max-w-full rounded-xl shadow-2xl" />
          <p className="text-center text-sm text-white/90">บน iPhone: กดค้างที่รูป แล้วเลือก “บันทึกรูปภาพ”</p>
          <div className="flex flex-wrap justify-center gap-2">
            <a href={saved} download="the-memory-card.png" className="rounded-full bg-white px-5 py-2 font-bold text-[#2a1140]">
              ดาวน์โหลด PNG
            </a>
            <button type="button" onClick={() => setSaved(null)} className="rounded-full border border-white/50 px-5 py-2 text-white">
              กลับไปแก้
            </button>
          </div>
          <button type="button" onClick={onCta} className="rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-6 py-3 font-bold text-[#2a1140] shadow-lg active:scale-95">
            สร้างของขวัญให้ {name} จริง ✨
          </button>
          <p className="text-xs text-white/80">สร้างและดูตัวอย่างฟรี</p>
        </div>
      )}

      {/* ---- rotate hint on portrait phones ---- */}
      {!portraitOk && (
        <div className="card-rotate absolute inset-0 z-[60] flex-col items-center justify-center gap-4 bg-[#1a1140]/95 p-6 text-center text-white">
          <div className="card-rotate-icon text-6xl">📱</div>
          <p className="text-2xl font-bold">หมุนมือถือเป็นแนวนอนนะ 📱↻</p>
          <p className="text-white/80">การ์ดเป็นแนวนอน ตกแต่งได้เต็มจอ</p>
          <button type="button" onClick={tryLandscape} className="rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-6 py-3 font-bold text-[#2a1140]">
            หมุนให้อัตโนมัติ (ถ้าเครื่องรองรับ)
          </button>
          {lockMsg && <p className="text-sm text-amber-200">{lockMsg}</p>}
          <button type="button" onClick={() => setPortraitOk(true)} className="text-sm text-white/70 underline">
            ใช้แนวตั้งไปก่อน
          </button>
        </div>
      )}

      <style>{`.card-rotate{display:none}@media (orientation: portrait){.card-rotate{display:flex}}@keyframes cardRot{0%,20%{transform:rotate(0)}50%,80%{transform:rotate(-90deg)}100%{transform:rotate(0)}}.card-rotate-icon{animation:cardRot 2.4s ease-in-out infinite}@keyframes cardEnter{0%{opacity:0;transform:scale(.6)}100%{opacity:1;transform:scale(1)}}.card-enter{animation:cardEnter .6s cubic-bezier(.2,.8,.3,1.1)}@media (prefers-reduced-motion: reduce){.card-rotate-icon,.card-enter{animation:none}}`}</style>
    </div>
  );
}
