'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GIFT_CODE, GIFT_DIGITS, GIFT_FRAMES, GIFT_IMAGES } from '@/lib/gift/assets';
import GiftSprite from './GiftSprite';
import GiftGlow from './GiftGlow';

// Scene 2: drag digit tiles into six slots to enter today's date code.
// Drag uses Pointer Events + setPointerCapture, so one code path handles touch,
// pen and mouse. The scene sets touch-action:none so a drag never scrolls the
// page. Digits repeat freely (each tile is a reusable source), tapping a filled
// slot clears it, a wrong code shakes the box and raises the hint level, and the
// full answer is revealed after three misses so no one is ever stuck.
//
// Hide-and-seek (boss 2026-12-07): the ten digit tiles are NOT in a tray. They are
// scattered at random over the background (a new layout every visit), placed only in
// free space — never over the hint card, the mascot or the slots — so the player has
// to look around the scene to find each number.

interface Props {
  code: string; // 6 digits
  hint: string; // e.g. "23 / 11 / 69"
  onSolved: () => void;
  onWrong: (attempt: number) => void;
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

// Pick 10 of the 12 frame shapes in random order: frames[d] dresses digit d.
function pickFrames(): string[] {
  const all = GIFT_FRAMES.map((f) => f.file);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, DIGITS.length);
}

// One tile = random Christmas frame + white digit on top (G-04). The digit is drawn
// at ~64% so the frame shape stays visible around it (น้องหลิว 2026-12-08).
function DigitTile({ digit, frame, className }: { digit: string; frame?: string; className?: string }) {
  return (
    <span className={`relative block ${className ?? ''}`}>
      {frame && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={frame} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={GIFT_DIGITS[digit].file} alt="" draggable={false} className="pointer-events-none absolute inset-[18%] h-[64%] w-[64%] object-contain" />
    </span>
  );
}

export default function GiftCodeScene({ code, hint, onSolved, onWrong }: Props) {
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
  const [spots, setSpots] = useState<{ x: number; y: number; r: number; s: number }[] | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const scene = sceneRef.current;
      if (!scene) return;
      const box = scene.getBoundingClientRect();
      const W = box.width;
      const H = box.height;
      const T = W < 380 ? 58 : 66; // tile size, >= 56px so a finger can grab it
      const pad = 6;
      // Areas a tile may not cover: hint card, mascot, slots (+ their helper text).
      const blocks = blockRefs.current
        .filter((el): el is HTMLElement => !!el)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { l: r.left - box.left - pad, t: r.top - box.top - pad, r: r.right - box.left + pad, b: r.bottom - box.top + pad };
        });
      const edge = 8;
      const bottomSafe = 16;
      const placed: { x: number; y: number; r: number; s: number }[] = [];
      // A tile tilted up to 12° needs ~1.19x its size, so spacing and block checks use
      // that grown box, and two tiles of different sizes are compared centre to centre.
      const TILT = 1.19;
      const free = (x: number, y: number, size: number, gap: number) => {
        const grow = (size * (TILT - 1)) / 2;
        if (blocks.some((k) => x - grow < k.r && x + size + grow > k.l && y - grow < k.b && y + size + grow > k.t)) return false;
        const cx = x + size / 2;
        const cy = y + size / 2;
        return !placed.some((p) => {
          const min = ((size + p.s) / 2) * TILT + gap;
          return Math.abs(p.x + p.s / 2 - cx) < min && Math.abs(p.y + p.s / 2 - cy) < min;
        });
      };
      for (let i = 0; i < DIGITS.length; i++) {
        let size = T * (0.9 + Math.random() * 0.2);
        let spot: { x: number; y: number } | null = null;
        // Try with a comfortable gap first; on crowded screens relax the gap, then shrink
        // the tile a little. Tiles never overlap each other or the card/mascot/slots.
        for (let round = 0; round < 6 && !spot; round++) {
          const gap = Math.max(0, 8 - round * 3);
          if (round >= 3) size = Math.max(48, size * 0.92);
          for (let tries = 0; tries < 500 && !spot; tries++) {
            const x = edge + Math.random() * Math.max(1, W - size - edge * 2);
            const y = edge + Math.random() * Math.max(1, H - size - edge - bottomSafe);
            if (free(x, y, size, gap)) spot = { x, y };
          }
        }
        // Last resort on tiny screens: a row along the bottom edge (still shuffled).
        if (!spot) spot = { x: edge + ((i * (W - size - edge * 2)) / 9), y: H - size - bottomSafe };
        placed.push({ ...spot, r: Math.random() * 24 - 12, s: size });
      }
      // Shuffle which digit sits in which spot, so the order is never 0..9 top-down.
      for (let i = placed.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [placed[i], placed[j]] = [placed[j], placed[i]];
      }
      setSpots(placed);
    };
    place();
    let t: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(place, 150);
    };
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const fillSlotAt = (clientX: number, clientY: number, digit: string) => {
    const idx = slotRefs.current.findIndex((el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    });
    if (idx === -1) return;
    setSlots((prev) => {
      const next = [...prev];
      next[idx] = digit;
      return next;
    });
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

  const clearSlot = (i: number) =>
    setSlots((prev) => {
      const next = [...prev];
      next[i] = null;
      return next;
    });

  // Check whenever all six are filled.
  useEffect(() => {
    if (solvedRef.current) return;
    if (slots.some((s) => s === null)) return;
    const entered = slots.join('');
    if (entered === code) {
      solvedRef.current = true;
      onSolved();
      return;
    }
    const attempt = (attemptsRef.current += 1);
    onWrong(attempt);
    setShake(true);
    setBoxShakeRun(attempt);
    setHintLevel(attempt >= 3 ? 2 : 1);
    const t1 = setTimeout(() => setShake(false), 500);
    const t2 = setTimeout(() => setSlots(Array(6).fill(null)), 650);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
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
        className="relative z-10 w-full max-w-[24rem] bg-[length:100%_100%] bg-no-repeat px-[16%] pb-[19%] pt-[7%] text-center [text-shadow:0_1px_2px_rgba(90,0,10,0.6)]"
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

      {/* น้องปู: idle (animated WebP) → box-shake sprite once on a wrong code → idle */}
      <div
        ref={(el) => {
          blockRefs.current[1] = el;
        }}
        className="relative aspect-square w-[min(56%,32vh)] max-w-full"
        data-testid="gift-code-mascot" data-state={boxShakeRun ? 'shake' : 'idle'}>
        <GiftGlow />
        {boxShakeRun ? (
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
        {/* Preload the sheet so the first miss has no blank frame. */}
        <link rel="preload" as="image" href={GIFT_IMAGES.boxShake.file} />
      </div>

      {/* Slots + their helper note stay together */}
      <div className="flex flex-col items-center gap-2">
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
              <span className="absolute left-[20%] top-[31%] h-[56%] w-[62%]">
                <DigitTile digit={s} frame={frames?.[Number(s)]} className="h-full w-full" />
              </span>
            )}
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
          const p = spots[i];
          return (
            <button
              key={d}
              type="button"
              onPointerDown={startDrag(d)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag(d)}
              aria-label={`ลากเลข ${d}`}
              data-testid={`gift-digit-${d}`}
              className="gift-digit absolute z-0 touch-none select-none active:scale-95"
              style={{
                left: p.x,
                top: p.y,
                width: p.s,
                height: p.s,
                transform: `rotate(${p.r.toFixed(1)}deg)`,
                touchAction: 'none',
                animationDelay: `${(i * 0.37).toFixed(2)}s`,
              }}
            >
              <DigitTile digit={d} frame={frames?.[i]} className="h-full w-full drop-shadow-md" />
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

      <style>{`@keyframes giftShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-10px)}40%{transform:translateX(10px)}60%{transform:translateX(-7px)}80%{transform:translateX(7px)}}.gift-shake{animation:giftShake .5s}@keyframes giftTwinkle{0%,100%{filter:brightness(1)}50%{filter:brightness(1.18)}}.gift-digit{animation:giftTwinkle 3.2s ease-in-out infinite}@media (prefers-reduced-motion: reduce){.gift-shake,.gift-digit{animation:none}}`}</style>
    </div>
  );
}
