'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { GIFT_BACKGROUNDS, GIFT_CODE, GIFT_CONFETTI, GIFT_DIGITS, GIFT_FRAMES, GIFT_IMAGES } from '@/lib/gift/assets';
import { todayCode } from '@/lib/gift/date';
import { spriteFrameStyle } from '@/lib/gift/sprite';
import GiftGlow from '../GiftGlow';
import GiftSparkles from '../GiftSparkles';
import GiftSprite from '../GiftSprite';
import GiftConfetti from '../GiftConfetti';
import GiftCardEditor from './GiftCardEditor';

// PROTOTYPE /gift/card-test (Liu's idea): starts on the code scene already solved →
// "เปิดกล่อง" → น้องปู opens IN PLACE (same spot/size as on the code scene) with
// sparkles + a surprise burst → a landscape card to decorate (GiftCardEditor).
// Layout of the code phase mirrors GiftCodeScene so the box sits exactly where it
// sits in the real game. The live /gift flow does not use this file.

type Phase = 'code' | 'open' | 'card';

// Stable pseudo-random (render must stay pure): same seed → same value.
function rnd(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// After the lid strip ends, let the burst + sparkles play a moment, then go to the card.
const HOLD_AFTER_LID_MS = 1400;

function SolvedTile({ digit, frame }: { digit: string; frame: string }) {
  return (
    <span className="relative block h-full w-full">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={frame} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={GIFT_DIGITS[digit].file} alt="" draggable={false} className="pointer-events-none absolute inset-[18%] h-[64%] w-[64%] object-contain" />
    </span>
  );
}

// Surprise burst: a gold/white flash + Liu's paper confetti shot out of the box.
// Cheap CSS only (transforms + opacity). Reduced motion: the flash only.
function GiftBurst() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => {
        const a = (i / 30) * Math.PI * 2 + rnd(i + 1) * 0.4;
        const d = 38 + rnd(i + 31) * 46; // vmin
        return {
          src: GIFT_CONFETTI[i % GIFT_CONFETTI.length].file,
          style: {
            '--dx': `${(Math.cos(a) * d).toFixed(1)}vmin`,
            '--dy': `${(Math.sin(a) * d - 12).toFixed(1)}vmin`,
            '--rot': `${Math.round(rnd(i + 61) * 900 - 450)}deg`,
            animationDelay: `${400 + Math.round(rnd(i + 91) * 120)}ms`, // lid pops ~400 ms in
            width: `${(3.5 + rnd(i + 121) * 3).toFixed(1)}vmin`,
          } as React.CSSProperties,
        };
      }),
    [],
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-20">
      <div className="card-flash absolute left-1/2 top-[45%] aspect-square w-[160%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,1),rgba(255,231,150,0.9)_35%,rgba(255,200,90,0.35)_65%,rgba(255,200,90,0))]" />
      {pieces.map((p, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={p.src} alt="" className="card-piece absolute left-1/2 top-[45%] aspect-square" style={p.style} />
      ))}
    </div>
  );
}

export default function GiftCardTest() {
  const [phase, setPhase] = useState<Phase>('code');
  const [lidDone, setLidDone] = useState(false);
  const code = useMemo(() => todayCode(), []);
  // frame shape per digit, shuffled after mount (like the code scene)
  const [frames, setFrames] = useState<string[]>(() => GIFT_FRAMES.map((f) => f.file));
  useEffect(() => {
    const all = GIFT_FRAMES.map((f) => f.file);
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    setFrames(all);
  }, []);
  const onLidDone = useCallback(() => setLidDone(true), []);

  useEffect(() => {
    if (!lidDone) return;
    const t = setTimeout(() => setPhase('card'), HOLD_AFTER_LID_MS);
    return () => clearTimeout(t);
  }, [lidDone]);

  if (phase === 'card') return <GiftCardEditor onRestart={() => { setLidDone(false); setPhase('code'); }} />;

  const opening = phase === 'open';
  return (
    <div
      className="fixed inset-0 overflow-hidden bg-cover bg-center text-white select-none [text-shadow:0_1px_2px_rgba(74,25,66,0.95),0_0_12px_rgba(74,25,66,0.8)]"
      style={{ backgroundImage: `url(${GIFT_BACKGROUNDS.christmas.file}), linear-gradient(to bottom, #1a1140, #2a1a4a, #0b1230)` }}
    >
      <GiftConfetti />
      <link rel="preload" as="image" href={GIFT_IMAGES.boxOpen.file} />
      <link rel="preload" as="image" href={GIFT_IMAGES.sparkle.file} />
      <div className="relative z-10 mx-auto flex h-full max-w-md flex-col">
        {/* Same structure/classes as GiftCodeScene so น้องปู sits at the same spot and size. */}
        <div
          className="relative flex h-full w-full flex-col items-center justify-between px-5 pt-6"
          style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
        >
          <div
            className={`relative z-10 w-full max-w-[24rem] bg-[length:100%_100%] bg-no-repeat px-[16%] pb-[19%] pt-[7%] text-center transition-opacity duration-500 [text-shadow:0_1px_2px_rgba(90,0,10,0.6)] ${opening ? 'opacity-0' : ''}`}
            style={{ backgroundImage: `url(${GIFT_CODE.hintCard.file})` }}
          >
            <h2 className="text-xl font-semibold text-white">ปลดล็อกแล้ว! 🎉</h2>
            <p className="mt-0.5 text-sm text-white">รหัสวันนี้ถูกต้อง</p>
            <p className="mt-0.5 text-xs text-white/95">(หน้าทดลอง: เริ่มที่รหัสที่ใส่ครบแล้ว)</p>
          </div>

          <div className="relative aspect-square w-[min(88vw,46vh)] max-w-full">
            <GiftGlow />
            {!opening ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={GIFT_IMAGES.boxClosed.file} alt="น้องปู" className="relative h-full w-full object-contain drop-shadow-2xl" />
            ) : (
              // The lid strip is 512×656: same box scale as the 512×512 idle art plus room
              // for the flying lid above, so it is bottom-aligned and grows upwards.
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
                <GiftSparkles startMs={400} />
              </div>
            )}
            {opening && <GiftBurst />}
          </div>

          <div className={`flex flex-col items-center gap-2 transition-opacity duration-500 ${opening ? 'opacity-0' : ''}`}>
            <div className="relative z-10 flex gap-2 rounded-2xl bg-white/60 p-2 shadow-[0_0_36px_18px_rgba(255,255,255,0.85)]">
              {code.split('').map((d, i) => (
                <div key={i} className="relative h-12 w-12">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={GIFT_CODE.slotFilled.file} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
                  <span className="absolute left-[20%] top-[31%] h-[56%] w-[62%]">
                    <SolvedTile digit={d} frame={frames[Number(d)]} />
                  </span>
                </div>
              ))}
            </div>
            <p className="relative z-10 rounded-full bg-[#2a1140]/55 px-3 py-0.5 text-xs text-white/90">ใส่รหัสครบแล้ว</p>
          </div>

          {/* Free space below the slots (as in the code scene) — holds the open button here. */}
          <div className="flex h-[22vh] min-h-28 w-full shrink-0 items-center justify-center">
            {!opening && (
              <button
                type="button"
                onClick={() => setPhase('open')}
                className="rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-8 py-4 text-lg font-bold text-[#2a1140] shadow-lg [text-shadow:none] active:scale-95"
              >
                เปิดกล่องเลย ✨
              </button>
            )}
          </div>
        </div>
      </div>

      <style>{`@keyframes cardFlash{0%{opacity:0;transform:translate(-50%,-50%) scale(.25)}30%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}}.card-flash{opacity:0;animation:cardFlash 1.1s ease-out .35s forwards}@keyframes cardPiece{0%{opacity:1;transform:translate(-50%,-50%) rotate(0) scale(.4)}80%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) rotate(var(--rot)) scale(1)}}.card-piece{opacity:0;animation:cardPiece 1.4s cubic-bezier(.15,.75,.35,1) .4s forwards}@media (prefers-reduced-motion: reduce){.card-piece{display:none}}`}</style>
    </div>
  );
}
