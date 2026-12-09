'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import { trackEvent } from '@/lib/analytics';
import { todayCode, todayCodeHint, effectForDate } from '@/lib/gift/date';
import { GIFT_IMAGES, GIFT_AUDIO, GIFT_BACKGROUNDS, GIFT_CONFETTI } from '@/lib/gift/assets';
import GiftGlow from './GiftGlow';
import GiftSparkles from './GiftSparkles';
import GiftConfetti from './GiftConfetti';
import { spriteFrameStyle } from '@/lib/gift/sprite';
import { setGiftCtx, giftCreateUrl } from '@/lib/gift/funnel';
import GiftCodeScene from './GiftCodeScene';
import GiftEffects from './GiftEffects';
import GiftSprite from './GiftSprite';

type Scene = 'intro' | 'unwrap' | 'code' | 'reveal';

// One tap = one ribbon frame: frame 0 is the tied bow, the last frame is fully loosened.
const UNWRAP_TAPS = Math.max(1, GIFT_IMAGES.ribbon.frames - 1);
const DEFAULT_NAME = 'คนพิเศษ';

export default function GiftGame() {
  const params = useSearchParams();
  const router = useRouter();
  const src = params.get('src') || '';

  const [scene, setScene] = useState<Scene>('intro');
  const [nameInput, setNameInput] = useState('');
  const name = nameInput.trim() || DEFAULT_NAME;
  const [taps, setTaps] = useState(0);
  const [lidOpen, setLidOpen] = useState(false);
  const onLidDone = useCallback(() => setLidOpen(true), []);
  const [soundOn, setSoundOn] = useState(true);

  const code = useMemo(() => todayCode(), []);
  const hint = useMemo(() => todayCodeHint(), []);
  // `?theme=newyear|christmas` previews a season's look before its dates.
  const themeParam = params.get('theme');
  const effect = useMemo(
    () => (themeParam === 'newyear' ? 'fireworks' : themeParam === 'christmas' ? 'snow' : effectForDate()),
    [themeParam],
  );
  const audioRef = useRef<HTMLAudioElement>(null);

  const go = useCallback((s: Scene) => setScene(s), []);

  // Intro → start the game.
  const startGame = () => {
    trackEvent('gift_start', { src });
    go('unwrap');
  };

  // Unwrap taps.
  const tapUnwrap = () => {
    setTaps((t) => {
      const n = t + 1;
      if (n >= UNWRAP_TAPS) {
        trackEvent('gift_unwrap_done', { src });
        setTimeout(() => go('code'), 1400);
      }
      return n;
    });
  };

  // Reveal → play music + track.
  useEffect(() => {
    if (scene !== 'reveal') return;
    trackEvent('gift_open_done', { src });
    const a = audioRef.current;
    if (a && soundOn) {
      a.volume = 0.6;
      a.play().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  const toggleSound = () => {
    const a = audioRef.current;
    const next = !soundOn;
    setSoundOn(next);
    if (!a) return;
    if (next) {
      a.volume = 0.6;
      a.play().catch(() => {});
    } else {
      a.pause();
    }
  };

  const goCreate = () => {
    trackEvent('gift_cta_click', { src });
    // Stash the recipient + source so they survive the login round-trip even on
    // the new-user onboarding path, where `?next` is dropped (see lib/gift/funnel).
    setGiftCtx({ name, src });
    router.push(giftCreateUrl({ name, src }));
  };

  const shareGame = async () => {
    trackEvent('gift_share_click', { src });
    const url = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (navigator.share) await navigator.share({ title: 'กล่องของขวัญ The Memory 🎁', url });
      else {
        await navigator.clipboard.writeText(url);
        alert('คัดลอกลิงก์เกมแล้ว ส่งให้เพื่อนได้เลย ✨');
      }
    } catch {
      /* user cancelled share */
    }
  };

  return (
    <div
      className="fixed inset-0 overflow-hidden bg-cover bg-center text-white select-none [text-shadow:0_1px_2px_rgba(74,25,66,0.95),0_0_12px_rgba(74,25,66,0.8)]"
      style={{
        touchAction: scene === 'code' ? 'none' : 'auto',
        // Festive background by date; the gradient stays underneath as the fallback while/if the image is missing.
        backgroundImage: `url(${(effect === 'fireworks' ? GIFT_BACKGROUNDS.newyear : GIFT_BACKGROUNDS.christmas).file}), linear-gradient(to bottom, #1a1140, #2a1a4a, #0b1230)`,
      }}
    >
      {/* Paper confetti drifting in the background on every scene (behind the UI, z-0). */}
      <GiftConfetti />

      {/* Reveal background effect */}
      {scene === 'reveal' && <GiftEffects kind={effect} />}

      <div className="relative z-10 mx-auto flex h-full max-w-md flex-col">
        {/* ---------- INTRO ----------
            The intro box size w-[min(88vw,46vh)] is the mascot size on every scene
            (boss 2026-12-09); keep unwrap, code and reveal in step with it. */}
        {scene === 'intro' && (
          <div className="flex h-full flex-col items-center justify-center gap-5 px-6 text-center">
            <div className="relative aspect-square w-[min(88vw,46vh)] max-w-full">
              <GiftGlow />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={GIFT_IMAGES.boxClosed.file} alt="กล่องของขวัญ" width={512} height={512} className="relative h-full w-full object-contain drop-shadow-2xl" />
            </div>
            {/* Dark glass card keeps white text readable on the light, snowy backgrounds. */}
            <div className="flex w-full flex-col items-center gap-3 rounded-3xl bg-[#2a1140]/55 px-5 py-4 backdrop-blur-sm">
            <h1 className="text-2xl font-bold">ข้างในมีของขวัญ<br />ถึงคนที่คุณคิดถึง… 🎁</h1>
            <p className="text-white/90">ใส่ชื่อคนคนนั้น แล้วเปิดกล่องไปด้วยกัน</p>
            <input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value.slice(0, 20))}
              maxLength={20}
              placeholder="ชื่อคนที่คุณคิดถึง (ข้ามได้)"
              className="w-full rounded-full border border-white/30 bg-[#2a1140]/60 px-5 py-3 text-center text-lg text-white placeholder:text-white/60 focus:border-amber-300 focus:outline-none"
            />
            </div>
            <button
              type="button"
              onClick={startGame}
              className="w-full rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-600 px-6 py-4 text-lg font-bold shadow-lg active:scale-95"
            >
              เปิดกล่องของขวัญ ✨
            </button>
          </div>
        )}

        {/* ---------- UNWRAP ---------- */}
        {scene === 'unwrap' && (
          <div className="flex h-full flex-col items-center justify-center gap-6 px-6 text-center">
            <h2 className="rounded-3xl bg-[#2a1140]/55 px-5 py-2 text-xl font-semibold backdrop-blur-sm">แกะกล่องกันเถอะ! แตะที่กล่อง {UNWRAP_TAPS} ครั้ง</h2>
            <button
              type="button"
              onClick={tapUnwrap}
              aria-label="แตะเพื่อแกะกล่อง"
              className="relative aspect-square w-[min(88vw,46vh)] max-w-full active:scale-95"
            >
              <GiftGlow />
              {GIFT_CONFETTI.map((c) => <link key={c.file} rel="preload" as="image" href={c.file} />)}
              <link rel="preload" as="image" href={GIFT_IMAGES.boxOpen.file} />
              {/* น้องปูคลายโบว์: ribbon sprite strip, frame = number of taps so far */}
              <div
                role="img"
                aria-label="กล่องของขวัญผูกโบว์"
                className="absolute inset-0 h-full w-full bg-no-repeat"
                style={{ backgroundImage: `url(${GIFT_IMAGES.ribbon.file})`, ...spriteFrameStyle(GIFT_IMAGES.ribbon, taps) }}
              />
            </button>
            <div className="flex gap-2">
              {Array.from({ length: UNWRAP_TAPS }).map((_, i) => (
                <span key={i} className={`h-2 w-8 rounded-full ${i < taps ? 'bg-amber-300' : 'bg-white/20'}`} />
              ))}
            </div>
          </div>
        )}

        {/* ---------- CODE ---------- */}
        {scene === 'code' && (
          <GiftCodeScene code={code} hint={hint} onSolved={() => { trackEvent('gift_code_done', { src }); go('reveal'); }} onWrong={() => {}} />
        )}

        {/* ---------- REVEAL + CTA ---------- */}
        {scene === 'reveal' && (
          <div className="flex h-full flex-col items-center justify-center gap-5 px-6 text-center">
            <button type="button" onClick={toggleSound} aria-label={soundOn ? 'ปิดเสียงเพลง' : 'เปิดเสียงเพลง'} className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-lg backdrop-blur">
              {soundOn ? '🔊' : '🔇'}
            </button>
            {/* น้องปูเปิดฝา (G-05): play the lid-pop strip once, then hold the last (open, glowing) frame.
                Frames are 512 wide like the ribbon strip but taller (656) so the flying lid isn't clipped.
                Width ≈ the mascot size used on every scene (42vh, not 46vh, so the taller frame + card fit). */}
            <div className="relative w-[min(88vw,42vh)] max-w-full" style={{ aspectRatio: `${GIFT_IMAGES.boxOpen.w} / ${GIFT_IMAGES.boxOpen.h}` }}>
              <GiftGlow />
              {lidOpen ? (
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
            <div className="w-full rounded-3xl bg-[#2a1140]/55 px-5 py-4 backdrop-blur-sm">
              <p className="text-sm text-white/90">ของขวัญนี้ถึง</p>
              <h1 className="text-3xl font-extrabold text-amber-300">ถึง {name} 💛</h1>
              <p className="text-white/95">มีคนคิดถึงคุณอยู่นะ… {effect === 'fireworks' ? 'สวัสดีปีใหม่ 🎆' : 'สุขสันต์เทศกาลแห่งความสุข 🎄'}</p>
            </div>
            <div className="mt-2 w-full">
              <button type="button" onClick={goCreate} className="w-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-6 py-4 text-lg font-bold text-[#2a1140] shadow-lg active:scale-95">
                สร้างของขวัญให้ {name} จริง ✨
              </button>
              <p className="mt-2 inline-block rounded-full bg-[#2a1140]/55 px-3 py-0.5 text-xs text-white/95">สร้างและดูตัวอย่างฟรี</p>
              <button type="button" onClick={shareGame} className="mt-3 w-full rounded-full border border-white/40 bg-[#2a1140]/45 px-6 py-3 text-sm text-white backdrop-blur-sm active:scale-95">
                แชร์เกมนี้ให้เพื่อน 🔗
              </button>
            </div>
          </div>
        )}
      </div>

      <audio ref={audioRef} src={GIFT_AUDIO.open.file} loop preload="none" className="hidden" aria-hidden="true" />
    </div>
  );
}
