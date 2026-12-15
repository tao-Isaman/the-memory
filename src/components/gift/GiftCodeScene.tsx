'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GIFT_CODE, GIFT_DIGITS, GIFT_FRAMES, GIFT_IMAGES } from '@/lib/gift/assets';
import GiftSprite from './GiftSprite';
import GiftGlow from './GiftGlow';
import GiftSparkles from './GiftSparkles';
import GiftBurst from './GiftBurst';
import { spriteFrameStyle } from '@/lib/gift/sprite';

// Scene 2: drag digit tiles into six slots to enter today's date code.
// Drag uses Pointer Events + setPointerCapture, so one code path handles touch,
// pen and mouse. The scene sets touch-action:none so a drag never scrolls the
// page. Tapping a filled slot clears it, a wrong code shakes the box and raises the
// hint level, and the full answer is revealed after three misses so no one is ever stuck.
//
// Used digits (boss 2026-12-09): a tile dropped into a slot leaves the scene. A digit
// the code needs more than once respawns at a new random spot until it has been used
// that many times; clearing a slot brings its digit back. A wrong code makes the slot
// digits burst out, then every tile is scattered to new random spots.
//
// Hide-and-seek (boss 2026-12-07): the ten digit tiles are NOT in a tray. They are
// scattered at random over the background (a new layout every visit), placed only in
// free space — never over the hint card, the mascot or the slots — so the player has
// to look around the scene to find each number.
//
// Opening in place (น้องหลิว 2026-12-15): on the right code, everything but น้องปู fades
// out and the lid-pop strip plays in the SAME box (same spot, same size) with sparkles
// and a surprise burst; HOLD_AFTER_LID_MS after the strip ends, onOpened() moves on to
// the card screen.

interface Props {
  code: string; // 6 digits
  hint: string; // e.g. "23 / 11 / 69"
  onSolved: () => void;
  /** The lid animation has played (plus a short hold): time for the card screen. */
  onOpened: () => void;
  onWrong: (attempt: number) => void;
}

// After the lid strip ends, let the burst + sparkles play a moment before the card.
const HOLD_AFTER_LID_MS = 1400;

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

// A tile's hiding spot (px, relative to the scene), tilt, size, and `gen`, which bumps
// on every (re)spawn so the tile remounts and plays its pop-in.
type Spot = { x: number; y: number; r: number; s: number; gen: number };

// Pseudo-random but stable per slot/run, so a re-render mid-animation keeps the path.
function rnd(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
function burstVars(slot: number, run: number): React.CSSProperties {
  const a = rnd(slot * 7 + run) * Math.PI * 2;
  const d = 90 + rnd(slot * 13 + run) * 70;
  return { '--dx': `${(Math.cos(a) * d).toFixed(0)}px`, '--dy': `${(Math.sin(a) * d - 60).toFixed(0)}px`, '--rot': `${(rnd(slot + run * 3) * 540 - 270).toFixed(0)}deg` } as React.CSSProperties;
}
const SPARK_COLORS = ['#ffd34d', '#ff5a7a', '#ffffff', '#7be0a8'];
function sparkVars(slot: number, k: number, run: number): React.CSSProperties {
  const a = (k / 6) * Math.PI * 2 + rnd(slot * 5 + k + run) * 0.8;
  const d = 30 + rnd(slot * 11 + k * 3 + run) * 40;
  return {
    background: SPARK_COLORS[(slot + k) % SPARK_COLORS.length],
    '--dx': `${(Math.cos(a) * d).toFixed(0)}px`,
    '--dy': `${(Math.sin(a) * d).toFixed(0)}px`,
  } as React.CSSProperties;
}

// Scene size, tile size and the areas a tile may not cover (hint card, mascot,
// slots + their helper text).
function measure(scene: HTMLElement | null, blockEls: (HTMLElement | null)[]) {
  if (!scene) return null;
  const box = scene.getBoundingClientRect();
  const pad = 6;
  const blocks = blockEls
    .filter((el): el is HTMLElement => !!el)
    .map((el) => {
      const r = el.getBoundingClientRect();
      // data-block-inset="x,y": only the inner part blocks tiles. Used for the mascot,
      // which is as big as on the intro (boss 2026-12-09): tiles may sit over its arms
      // and edges, never over its face, so the sides stay a hiding ground.
      const [ix, iy] = (el.dataset.blockInset ?? '0,0').split(',').map(Number);
      const dx = r.width * (ix || 0);
      const dy = r.height * (iy || 0);
      const soft = el.dataset.blockSoft === 'true'; // may be covered as a last resort
      return { l: r.left + dx - box.left - pad, t: r.top + dy - box.top - pad, r: r.right - dx - box.left + pad, b: r.bottom - dy - box.top + pad, soft };
    });
  return { W: box.width, H: box.height, T: box.width < 380 ? 58 : 66, blocks }; // tile >= 56px so a finger can grab it
}

// A random spot that overlaps no block and no tile in `others` (on very short screens
// it may cover the mascot, see below). A tile tilted
// up to 12° needs ~1.19x its size, so spacing and block checks use that grown box,
// and two tiles of different sizes are compared centre to centre.
function findSpot(L: NonNullable<ReturnType<typeof measure>>, others: Spot[]) {
  const { W, H, T, blocks } = L;
  const edge = 8;
  const bottomSafe = 16;
  const TILT = 1.19;
  const hitsBlock = (x: number, y: number, size: number, withSoft: boolean) => {
    const grow = (size * (TILT - 1)) / 2;
    return blocks.some((k) => (withSoft || !k.soft) && x - grow < k.r && x + size + grow > k.l && y - grow < k.b && y + size + grow > k.t);
  };
  // How far two tiles' boxes overlap (0 = apart by at least `gap`).
  const crowd = (x: number, y: number, size: number, gap: number) => {
    const cx = x + size / 2;
    const cy = y + size / 2;
    let worst = 0;
    for (const p of others) {
      const min = ((size + p.s) / 2) * TILT + gap;
      const ox = min - Math.abs(p.x + p.s / 2 - cx);
      const oy = min - Math.abs(p.y + p.s / 2 - cy);
      if (ox > 0 && oy > 0) worst = Math.max(worst, Math.min(ox, oy));
    }
    return worst;
  };
  const rand = (size: number) => ({
    x: edge + Math.random() * Math.max(1, W - size - edge * 2),
    y: edge + Math.random() * Math.max(1, H - size - edge - bottomSafe),
  });
  let size = T * (0.9 + Math.random() * 0.2);
  // 1) Comfortable gap first; on crowded screens relax the gap, then shrink the tile.
  // 2) Short screens: allow covering the mascot (a soft block) rather than another tile.
  for (const withSoft of [true, false]) {
    for (let round = 0; round < 6; round++) {
      const gap = Math.max(0, 8 - round * 3);
      if (round >= 3) size = Math.max(46, size * 0.92);
      for (let tries = 0; tries < 400; tries++) {
        const { x, y } = rand(size);
        if (!hitsBlock(x, y, size, withSoft) && crowd(x, y, size, gap) === 0) return { x, y, s: size, r: Math.random() * 24 - 12 };
      }
    }
  }
  // 3) Last resort: the hard-block-free spot that overlaps other tiles the least.
  let best = { ...rand(size), c: Infinity };
  for (let tries = 0; tries < 1500; tries++) {
    const { x, y } = rand(size);
    if (hitsBlock(x, y, size, false)) continue;
    const c = crowd(x, y, size, 0);
    if (c < best.c) best = { x, y, c };
  }
  return { x: best.x, y: best.y, s: size, r: Math.random() * 24 - 12 };
}

function shuffled<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Pick 10 of the 12 frame shapes in random order: frames[d] dresses digit d.
function pickFrames(): string[] {
  const all = GIFT_FRAMES.map((f) => f.file);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, DIGITS.length);
}

// Hidden tiles twinkle with a slow white/gold outline glow (boss 2026-12-09) so they
// stand out from busy backgrounds. One tile = random Christmas frame + white digit on top (G-04). The digit is drawn
// at ~64% so the frame shape stays visible around it (น้องหลิว 2026-12-08).
function DigitTile({ digit, frame, className, style }: { digit: string; frame?: string; className?: string; style?: React.CSSProperties }) {
  return (
    <span className={`relative block ${className ?? ''}`} style={style}>
      {frame && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={frame} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={GIFT_DIGITS[digit].file} alt="" draggable={false} className="pointer-events-none absolute inset-[18%] h-[64%] w-[64%] object-contain" />
    </span>
  );
}

export default function GiftCodeScene({ code, hint, onSolved, onOpened, onWrong }: Props) {
  const [opening, setOpening] = useState(false);
  const [lidDone, setLidDone] = useState(false);
  const onLidDone = useCallback(() => setLidDone(true), []);
  useEffect(() => {
    if (!lidDone) return;
    const t = setTimeout(onOpened, HOLD_AFTER_LID_MS);
    return () => clearTimeout(t);
  }, [lidDone, onOpened]);
  const [slots, setSlots] = useState<(string | null)[]>(() => Array(6).fill(null));
  const [drag, setDrag] = useState<{ digit: string; x: number; y: number } | null>(null);
  // Random frame per digit, chosen once per visit on the client (not during SSR,
  // so hydration stays stable). Kept across resizes, unlike the hiding spots.
  const [frames, setFrames] = useState<string[] | null>(null);
  useLayoutEffect(() => setFrames(pickFrames()), []);
  const [shake, setShake] = useState(false);
  // น้องปู box-shake sprite: >0 = playing run #n (new key replays it), 0 = idle.
  const [boxShakeRun, setBoxShakeRun] = useState(0);
  const backToIdle = useCallback(() => setBoxShakeRun(0), []);
  const [hintLevel, setHintLevel] = useState(0); // 0 base, 1 after a miss, 2 full
  const attemptsRef = useRef(0);
  const solvedRef = useRef(false);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  // Random hiding spots (px, relative to the scene) + a slight tilt per tile.
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const blockRefs = useRef<(HTMLElement | null)[]>([]);
  const [spots, setSpots] = useState<Record<string, Spot> | null>(null);
  const spotsRef = useRef<Record<string, Spot> | null>(null);
  // Every slot change goes through applySlots or the wrong-code reset, which keep
  // this ref in step (placement code runs outside render and reads it).
  const slotsRef = useRef<(string | null)[]>(Array(6).fill(null));
  const [bursting, setBursting] = useState(0); // >0 = wrong-code burst run #n

  // How many times the code uses each digit; a digit not in the code counts as 1, so
  // it hides once used (wrong guess) and comes back when its slot is cleared.
  const needed = (d: string) => Math.max(1, code.split('').filter((c) => c === d).length);
  const isVisible = (d: string, filled: (string | null)[]) => filled.filter((c) => c === d).length < needed(d);

  const commitSpots = (next: Record<string, Spot>) => {
    spotsRef.current = next;
    setSpots(next);
  };

  // Scatter every tile that is still in play to new random spots. Digits are placed
  // in shuffled order, so the layout is never 0..9 top-down.
  const placeAll = (filled: (string | null)[]) => {
    const L = measure(sceneRef.current, blockRefs.current);
    if (!L) return;
    const order = shuffled(DIGITS);
    const prev = spotsRef.current;
    const next: Record<string, Spot> = {};
    const placed: Spot[] = [];
    order.forEach((d) => {
      const spot = { ...findSpot(L, placed), gen: (prev?.[d]?.gen ?? 0) + 1 };
      next[d] = spot;
      if (isVisible(d, filled)) placed.push(spot);
    });
    commitSpots(next);
  };

  // Move one digit to a fresh spot (it pops in again).
  const respawn = (d: string, filled: (string | null)[]) => {
    const L = measure(sceneRef.current, blockRefs.current);
    const cur = spotsRef.current;
    if (!L || !cur) return;
    const others = DIGITS.filter((o) => o !== d && isVisible(o, filled)).map((o) => cur[o]);
    commitSpots({ ...cur, [d]: { ...findSpot(L, others), gen: cur[d].gen + 1 } });
  };

  // New slot contents: digits whose count changed and are still in play respawn.
  const applySlots = (next: (string | null)[]) => {
    const prev = slotsRef.current;
    slotsRef.current = next;
    setSlots(next);
    for (const d of DIGITS) {
      const before = prev.filter((c) => c === d).length;
      const after = next.filter((c) => c === d).length;
      if (before !== after && isVisible(d, next)) respawn(d, next);
    }
  };

  useLayoutEffect(() => {
    placeAll(slotsRef.current);
    let t: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(() => placeAll(slotsRef.current), 150);
    };
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', onResize);
    };
    // Placement reads refs only; run once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fillSlotAt = (clientX: number, clientY: number, digit: string) => {
    const idx = slotRefs.current.findIndex((el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    });
    if (idx === -1 || bursting) return;
    const next = [...slotsRef.current];
    next[idx] = digit;
    applySlots(next);
  };

  const startDrag = (digit: string) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDrag({ digit, x: e.clientX, y: e.clientY });
  };
  const moveDrag = (e: React.PointerEvent) => {
    if (!drag) return;
    setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
  };
  const endDrag = (digit: string) => (e: React.PointerEvent) => {
    if (drag) fillSlotAt(e.clientX, e.clientY, digit);
    setDrag(null);
  };

  const clearSlot = (i: number) => {
    if (bursting) return;
    const next = [...slotsRef.current];
    next[i] = null;
    applySlots(next);
  };

  // Check whenever all six are filled.
  useEffect(() => {
    if (solvedRef.current) return;
    if (slots.some((s) => s === null)) return;
    const entered = slots.join('');
    if (entered === code) {
      solvedRef.current = true;
      setDrag(null);
      setOpening(true);
      onSolved();
      return;
    }
    const attempt = (attemptsRef.current += 1);
    onWrong(attempt);
    setShake(true);
    setBoxShakeRun(attempt);
    setHintLevel(attempt >= 3 ? 2 : 1);
    setBursting(attempt);
    const t1 = setTimeout(() => setShake(false), 500);
    const t2 = setTimeout(() => {
      const empty: (string | null)[] = Array(6).fill(null);
      slotsRef.current = empty;
      setSlots(empty);
      setBursting(0);
      placeAll(empty); // every tile scatters to a new random spot
    }, 700);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // placeAll reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots, code, onSolved, onWrong]);

  return (
    <div
      ref={sceneRef}
      className="relative flex h-full w-full flex-col items-center justify-between px-5 pt-6"
      style={{ touchAction: 'none', paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
    >
      <div
        ref={(el) => {
          blockRefs.current[0] = el;
        }}
        // Hint card art (น้องหลิว 2026-12-08): red snow-edged sign with a green bow.
        // Stretched to fit the text; padding keeps the text inside the red area.
        className={`relative z-10 w-full max-w-[24rem] bg-[length:100%_100%] bg-no-repeat px-[16%] pb-[19%] pt-[7%] text-center transition-opacity duration-500 [text-shadow:0_1px_2px_rgba(90,0,10,0.6)] ${opening ? 'pointer-events-none opacity-0' : ''}`}
        style={{ backgroundImage: `url(${GIFT_CODE.hintCard.file})` }}
      >
        {/* Calendar sticker tilted on the card's top-right corner (น้องหลิว's layout 2026-12-08). */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={GIFT_CODE.calendarIcon.file}
          alt=""
          draggable={false}
          className="pointer-events-none absolute right-[10%] top-[3%] w-[14%] rotate-[14deg] drop-shadow-md"
        />
        <h2 className="text-xl font-semibold text-white">ใส่รหัสปลดล็อกกล่อง</h2>
        <p className="mt-0.5 text-sm text-white">
          คำใบ้: <b>วันที่วันนี้</b>
        </p>
        <p className="mt-0.5 text-xs text-white/95">ตัวเลขซ่อนอยู่รอบๆ ฉาก หาให้เจอแล้วลากมาใส่ช่อง</p>
        {hintLevel >= 1 && <p className="mt-1 text-sm font-semibold text-yellow-200">รูปแบบ วว/ดด/ปป (ปี พ.ศ. 2 หลัก)</p>}
        {hintLevel >= 2 && <p className="mt-1 text-base font-bold text-yellow-200">เฉลย: {hint}</p>}
      </div>

      {/* น้องปู: idle (animated WebP) → box-shake sprite once on a wrong code → idle.
          Same size on every scene, set by the intro box (boss 2026-12-09). */}
      <div
        ref={(el) => {
          blockRefs.current[1] = el;
        }}
        className="relative aspect-square w-[min(88vw,46vh)] max-w-full"
        data-block-inset="0.25,0.12"
        data-block-soft="true"
        data-testid="gift-code-mascot" data-state={opening ? (lidDone ? 'open' : 'opening') : boxShakeRun ? 'shake' : 'idle'}>
        <GiftGlow />
        {opening ? (
          // The lid strip is 512×656: same box scale as the 512×512 idle art plus room for
          // the flying lid above, so it is bottom-aligned and grows upwards.
          <div className="absolute inset-x-0 bottom-0" style={{ height: `${(GIFT_IMAGES.boxOpen.h / GIFT_IMAGES.boxOpen.w) * 100}%` }}>
            {lidDone ? (
              <div
                role="img"
                aria-label="กล่องของขวัญเปิดแล้ว"
                className="relative h-full w-full bg-no-repeat drop-shadow-2xl"
                style={{ backgroundImage: `url(${GIFT_IMAGES.boxOpen.file})`, ...spriteFrameStyle(GIFT_IMAGES.boxOpen, GIFT_IMAGES.boxOpen.frames - 1) }}
              />
            ) : (
              <GiftSprite asset={GIFT_IMAGES.boxOpen} onDone={onLidDone} label="กล่องของขวัญกำลังเปิด" className="relative h-full w-full drop-shadow-2xl" />
            )}
            {/* G-05 sparkles: start as the lid pops (~frame 4 of the 10fps lid strip). */}
            <GiftSparkles startMs={400} />
          </div>
        ) : boxShakeRun ? (
          <GiftSprite
            key={boxShakeRun}
            asset={GIFT_IMAGES.boxShake}
            onDone={backToIdle}
            label="น้องปูสั่น รหัสไม่ถูก"
            className="relative h-full w-full drop-shadow-2xl"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={GIFT_IMAGES.boxClosed.file} alt="น้องปู" className="relative h-full w-full object-contain drop-shadow-2xl" />
        )}
        {opening && <GiftBurst />}
        {/* Preload the sheets so the first miss / the opening has no blank frame. */}
        <link rel="preload" as="image" href={GIFT_IMAGES.boxShake.file} />
        <link rel="preload" as="image" href={GIFT_IMAGES.boxOpen.file} />
      </div>

      {/* Slots + their helper note stay together */}
      <div className={`flex flex-col items-center gap-2 transition-opacity duration-500 ${opening ? 'pointer-events-none opacity-0' : ''}`}>
      <div
        ref={(el) => {
          blockRefs.current[2] = el;
        }}
        className={`relative z-10 flex gap-2 rounded-2xl bg-white/60 p-2 shadow-[0_0_36px_18px_rgba(255,255,255,0.85)] ${shake ? 'gift-shake' : ''}`}
      >
        {slots.map((s, i) => (
          <div
            key={i}
            ref={(el) => {
              slotRefs.current[i] = el;
            }}
            onClick={() => s && clearSlot(i)}
            className="relative h-12 w-12"
          >
            {/* Slot art = red gift box (น้องหลิว 2026-12-08): "?" when empty; when
                filled, the digit tile sits in the box's cream window. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={s ? GIFT_CODE.slotFilled.file : GIFT_CODE.slotEmpty.file}
              alt=""
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />
            {s && (
              <span
                key={bursting ? `b${bursting}` : 'in'}
                className={`absolute left-[20%] top-[31%] h-[56%] w-[62%] ${bursting ? 'gift-burst' : ''}`}
                style={bursting ? burstVars(i, bursting) : undefined}
              >
                <DigitTile digit={s} frame={frames?.[Number(s)]} className="h-full w-full" />
              </span>
            )}
            {/* Sparks flying out of the slot on a wrong code. */}
            {s && bursting > 0 &&
              Array.from({ length: 6 }).map((_, k) => (
                <span
                  key={`spark-${bursting}-${k}`}
                  aria-hidden
                  className="gift-spark pointer-events-none absolute left-1/2 top-1/2 h-2 w-2 rounded-full"
                  style={sparkVars(i, k, bursting)}
                />
              ))}
          </div>
        ))}
      </div>
      <p
        ref={(el) => {
          blockRefs.current[3] = el;
        }}
        className="relative z-10 rounded-full bg-[#2a1140]/55 px-3 py-0.5 text-xs text-white/90"
      >
        แตะช่องที่ใส่แล้วเพื่อลบ
      </p>
      </div>

      {/* Free space below the slots — part of the hiding ground. */}
      <div aria-hidden className="h-[22vh] min-h-28 w-full shrink-0" />

      {/* Digits hidden around the scene (random spots, see useLayoutEffect). */}
      {spots &&
        DIGITS.map((d, i) => {
          const p = spots[d];
          if (!p || opening || !isVisible(d, slots)) return null;
          return (
            <button
              key={`${d}-${p.gen}`}
              type="button"
              onPointerDown={startDrag(d)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag(d)}
              aria-label={`ลากเลข ${d}`}
              data-testid={`gift-digit-${d}`}
              className="gift-pop absolute z-0 touch-none select-none active:scale-95"
              style={{
                left: p.x,
                top: p.y,
                width: p.s,
                height: p.s,
                transform: `rotate(${p.r.toFixed(1)}deg)`,
                touchAction: 'none',
              }}
            >
              <DigitTile
                digit={d}
                frame={frames?.[i]}
                className="gift-digit h-full w-full"
                style={{ animationDelay: `${(i * 0.37).toFixed(2)}s` }}
              />
            </button>
          );
        })}

      {/* Drag ghost */}
      {drag && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 h-16 w-16 -translate-x-1/2 -translate-y-1/2 scale-110 drop-shadow-xl"
          style={{ left: drag.x, top: drag.y }}
        >
          <DigitTile digit={drag.digit} frame={frames?.[Number(drag.digit)]} className="h-full w-full" />
        </div>
      )}

      <style>{`@keyframes giftShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-10px)}40%{transform:translateX(10px)}60%{transform:translateX(-7px)}80%{transform:translateX(7px)}}.gift-shake{animation:giftShake .5s}@keyframes giftTwinkle{0%,100%{filter:brightness(1) drop-shadow(0 0 1px #fff) drop-shadow(0 0 2px rgba(255,236,150,.35)) drop-shadow(0 2px 3px rgba(0,0,0,.25))}50%{filter:brightness(1.15) drop-shadow(0 0 2px #fff) drop-shadow(0 0 9px rgba(255,226,120,.95)) drop-shadow(0 2px 3px rgba(0,0,0,.25))}}.gift-digit{animation:giftTwinkle 2.8s ease-in-out infinite}@media (prefers-reduced-motion: reduce){.gift-digit{filter:drop-shadow(0 0 2px #fff) drop-shadow(0 0 6px rgba(255,226,120,.8))}}@keyframes giftPop{0%{opacity:0;scale:.2}70%{opacity:1;scale:1.15}100%{opacity:1;scale:1}}.gift-pop{animation:giftPop .35s ease-out both}@keyframes giftBurst{0%{transform:translate(0,0) rotate(0) scale(1);opacity:1}25%{transform:translate(0,0) rotate(0) scale(1.35);opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--rot)) scale(.6);opacity:0}}.gift-burst{animation:giftBurst .65s cubic-bezier(.2,.7,.4,1) forwards;z-index:30}@keyframes giftSpark{0%{transform:translate(-50%,-50%) scale(1);opacity:1}100%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(.3);opacity:0}}.gift-spark{animation:giftSpark .55s ease-out forwards;z-index:31}@media (prefers-reduced-motion: reduce){.gift-shake,.gift-digit,.gift-pop,.gift-burst,.gift-spark{animation:none}}`}</style>
    </div>
  );
}
