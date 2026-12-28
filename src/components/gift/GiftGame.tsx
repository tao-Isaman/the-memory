'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import { trackEvent } from '@/lib/analytics';
import { todayCode, todayCodeHint, effectForDate } from '@/lib/gift/date';
import { GIFT_IMAGES, GIFT_AUDIO, GIFT_BACKGROUNDS, GIFT_CARD_BGS, GIFT_CONFETTI, GIFT_PROGRESS, GIFT_UI } from '@/lib/gift/assets';
import { cardBgFromParam } from '@/lib/gift/card';
import GiftGlow from './GiftGlow';
import GiftConfetti from './GiftConfetti';
import GiftCardEditor from './card/GiftCardEditor';
import { spriteFrameStyle } from '@/lib/gift/sprite';
import { setGiftCtx, giftCreateUrl } from '@/lib/gift/funnel';
import GiftCodeScene from './GiftCodeScene';
import GiftEffects from './GiftEffects';
import GiftArtButton from './GiftArtButton';
import GiftProgressBar from './GiftProgressBar';
import { useArtOk } from './useArtOk';

// intro → unwrap → code (น้องปู opens in place on the right code) → card (decorate the
// card + the CTA into The Memory). The old reveal scene is folded into the card screen.
type Scene = 'intro' | 'unwrap' | 'code' | 'card';

// One tap = one ribbon frame: frame 0 is the tied bow, the last frame is fully loosened.
const UNWRAP_TAPS = Math.max(1, GIFT_IMAGES.ribbon.frames - 1);
const DEFAULT_NAME = 'คนพิเศษ';
// intro-card.webp 9-slice: 48 art px = the candy border up to its inner ink line, drawn 18 CSS px thick
// (≈ the art's own scale at a ~340 px wide panel).
const INTRO_SLICE = 48;
const INTRO_BORDER_PX = 18;

export default function GiftGame() {
  const params = useSearchParams();
  const router = useRouter();
  const src = params.get('src') || '';

  const [scene, setScene] = useState<Scene>('intro');
  const [nameInput, setNameInput] = useState('');
  const name = nameInput.trim() || DEFAULT_NAME;
  const [taps, setTaps] = useState(0);
  // The right code was entered: the lid is opening (snow/fireworks start with the surprise).
  const [opening, setOpening] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const code = useMemo(() => todayCode(), []);
  const hint = useMemo(() => todayCodeHint(), []);
  // `?theme=newyear|christmas` previews a season's look before its dates.
  const themeParam = params.get('theme');
  const effect = useMemo(
    () => (themeParam === 'newyear' ? 'fireworks' : themeParam === 'christmas' ? 'snow' : effectForDate()),
    [themeParam],
  );
  // `?card=1..6` opens the card on that G05 design (the picker can still change it).
  const initialCardBg = useMemo(() => cardBgFromParam(params.get('card'), GIFT_CARD_BGS.length), [params]);
  const audioRef = useRef<HTMLAudioElement>(null);
  // G06 orange brush behind the name input (old dark pill if the art fails).
  const nameArt = useArtOk();
  // G06 peach intro panel with the candy-cane border (old dark glass card if it fails).
  const introArt = useArtOk();

  const go = useCallback((s: Scene) => setScene(s), []);

  // Intro → start the game.
  const startGame = () => {
    trackEvent('gift_start', { src });
    go('unwrap');
  };

  // Unwrap taps.
  // Counted in a ref so the side effects run once: taps after the bow is fully
  // loosened (while the scene waits to switch) do nothing, and nothing runs inside a
  // state updater (React may call updaters twice).
  const tapsRef = useRef(0);
  const tapUnwrap = () => {
    if (tapsRef.current >= UNWRAP_TAPS) return;
    const n = (tapsRef.current += 1);
    setTaps(n);
    if (n === UNWRAP_TAPS) {
      trackEvent('gift_unwrap_done', { src });
      setTimeout(() => go('code'), 1400);
    }
  };

  const onSolved = useCallback(() => {
    trackEvent('gift_code_done', { src });
    setOpening(true);
  }, [src]);
  const onOpened = useCallback(() => go('card'), [go]);

  // Card screen (box opened) → play music + track.
  useEffect(() => {
    if (scene !== 'card') return;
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

  const onCardSaved = useCallback((bg: number) => trackEvent('gift_card_saved', { src, card: bg }), [src]);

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
        touchAction: scene === 'code' || scene === 'card' ? 'none' : 'auto',
        // Festive background by date; the gradient stays underneath as the fallback while/if the image is missing.
        backgroundImage: `url(${(effect === 'fireworks' ? GIFT_BACKGROUNDS.newyear : GIFT_BACKGROUNDS.christmas).file}), linear-gradient(to bottom, #1a1140, #2a1a4a, #0b1230)`,
      }}
    >
      {/* Paper confetti drifting in the background on every scene (behind the UI, z-0). */}
      <GiftConfetti />

      {/* Snow / fireworks from the moment the box opens, behind the card. */}
      {(opening || scene === 'card') && <GiftEffects kind={effect} />}

      <div className="relative z-10 mx-auto flex h-full max-w-md flex-col">
        {/* ---------- INTRO ---------- (scrolls on a short landscape phone so the start button stays reachable)
            The intro box size w-[min(88vw,46vh)] is the mascot size on every scene
            (boss 2026-12-09); keep unwrap, code and reveal in step with it. */}
        {scene === 'intro' && (
          <div className="flex h-full flex-col items-center justify-center-safe gap-5 overflow-y-auto px-6 py-4 text-center">
            <div className="relative aspect-square w-[min(88vw,46vh)] max-w-full">
              <GiftGlow />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={GIFT_IMAGES.boxClosed.file} alt="กล่องของขวัญ" width={512} height={512} className="relative h-full w-full object-contain drop-shadow-2xl" />
            </div>
            {/* Peach panel (น้องหลิว G06) as a 9-slice border-image: the candy-cane border and corners
                stay as drawn, only the plain peach middle stretches. Dark warm text on peach. Falls back
                to the dark glass card (white text) if the art fails. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...introArt.imgProps} src={GIFT_UI.introCard.file} alt="" aria-hidden="true" className="hidden" />
            <div
              data-testid="gift-intro-panel"
              data-art={introArt.ok ? 'intro-card' : undefined}
              className={
                introArt.ok
                  ? 'flex w-full flex-col items-center gap-3 px-4 py-3 text-[#5a2d1a] drop-shadow-lg [text-shadow:none]'
                  : 'flex w-full flex-col items-center gap-3 rounded-3xl bg-[#2a1140]/55 px-5 py-4 backdrop-blur-sm'
              }
              style={
                introArt.ok
                  ? {
                      borderStyle: 'solid',
                      borderWidth: INTRO_BORDER_PX,
                      // edges + corners only: `round` on the middle would tile it and show a seam
                      borderImage: `url(${GIFT_UI.introCard.file}) ${INTRO_SLICE} / ${INTRO_BORDER_PX}px / 0 round`,
                      // the peach middle: a plain crop of the same watercolour, stretched (no seam)
                      background: `url(${GIFT_UI.introCardFill.file}) center / 100% 100% no-repeat padding-box, #ffddc9`,
                      backgroundClip: 'padding-box',
                    }
                  : undefined
              }
            >
            <h1 className="text-2xl font-bold">ข้างในมีของขวัญ<br />ถึงคนที่คุณคิดถึง… 🎁</h1>
            <p className={introArt.ok ? 'font-medium text-[#6b3a22]' : 'text-white/90'}>ใส่ชื่อคนคนนั้น แล้วเปิดกล่องไปด้วยกัน</p>
            <div className="relative isolate w-full" data-art={nameArt.ok ? 'input-name' : undefined}>
              <input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value.slice(0, 20))}
                maxLength={20}
                placeholder="ชื่อคนที่คุณคิดถึง (ข้ามได้)"
                data-testid="gift-name-input"
                className={
                  nameArt.ok
                    ? 'peer relative z-10 w-full rounded-full bg-transparent px-5 py-3.5 text-center text-lg font-semibold text-[#4a1942] [text-shadow:none] placeholder:font-normal placeholder:text-[#4a1942]/65 focus-visible:outline-none! focus:placeholder:text-transparent'
                    : 'w-full rounded-full border border-white/30 bg-[#2a1140]/60 px-5 py-3 text-center text-lg text-white placeholder:text-white/60 focus:border-amber-300 focus:outline-none'
                }
              />
              {nameArt.ok && (
                // The brush glows while the input has focus (the focus cue, instead of a ring).
                // eslint-disable-next-line @next/next/no-img-element
                <img {...nameArt.imgProps} src={GIFT_UI.inputName.file} alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute -inset-x-3 inset-y-0 z-0 h-full w-[calc(100%+1.5rem)] max-w-none transition-[filter] duration-200 peer-focus:brightness-110 peer-focus:saturate-150 peer-focus:drop-shadow-[0_0_10px_rgba(255,200,120,0.9)] motion-reduce:transition-none" />
              )}
            </div>
            </div>
            <GiftArtButton
              onClick={startGame}
              testId="gift-start"
              className="w-full text-lg"
              fallbackClassName="rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-600 px-6 py-4 font-bold shadow-lg active:scale-95"
            >
              เปิดกล่องของขวัญ ✨
            </GiftArtButton>
            {/* Warm the ribbon-step progress art so the bar is ready on the next scene. */}
            {[GIFT_PROGRESS.bg, GIFT_PROGRESS.track, GIFT_PROGRESS.fill, GIFT_PROGRESS.nodeOff, GIFT_PROGRESS.nodeOn].map((a) => (
              <link key={a.file} rel="preload" as="image" href={a.file} />
            ))}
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
            {/* G06 progress bar: one bow node per tap (old dots if the art is missing). */}
            <GiftProgressBar
              taps={taps}
              total={UNWRAP_TAPS}
              fallback={
                <div className="flex gap-2">
                  {Array.from({ length: UNWRAP_TAPS }).map((_, i) => (
                    <span key={i} className={`h-2 w-8 rounded-full ${i < taps ? 'bg-amber-300' : 'bg-white/20'}`} />
                  ))}
                </div>
              }
            />
          </div>
        )}

        {/* ---------- CODE ---------- */}
        {scene === 'code' && (
          <GiftCodeScene code={code} hint={hint} onSolved={onSolved} onOpened={onOpened} onWrong={() => {}} />
        )}

      </div>

      {/* ---------- CARD + CTA (full width, outside the phone-width column) ---------- */}
      {scene === 'card' && (
        <GiftCardEditor
          name={name}
          initialBg={initialCardBg}
          soundOn={soundOn}
          onToggleSound={GIFT_AUDIO.open.file ? toggleSound : undefined}
          onCta={goCreate}
          onShare={shareGame}
          onSaved={onCardSaved}
        />
      )}

      {GIFT_AUDIO.open.file && (
        <audio ref={audioRef} src={GIFT_AUDIO.open.file} loop preload="none" className="hidden" aria-hidden="true" />
      )}
    </div>
  );
}
