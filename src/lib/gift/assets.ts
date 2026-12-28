// Single manifest / contract for every /gift mini-game asset. This is the ONE
// file to edit when real artwork lands: drop the drawn files into
// `public/gift/` and, if a filename or size/frame count differs from below,
// update that entry here — no game code changes. See `public/gift/ASSETS.md`
// for the full drawing brief.
//
// FALLBACK: the game loads each image through `GiftImg`, which falls back to the
// current built-in placeholder (SVG or CSS) when the file is absent or fails to
// load. So an entry may point at a file the artist has not drawn yet — the game
// keeps working and the real art appears the moment the file exists.
//
// `frames` is for sprite-sheet animation: a horizontal strip of N frames at
// `w`×`h` each (1 = a single static image), played by `GiftSprite`
// (src/components/gift/GiftSprite.tsx) at `fps` — currently boxShake. `ribbon` is stepped by taps (GiftGame).

export interface GiftImageAsset {
  /** Public path, served from `public/`. */
  file: string;
  /** One frame's width in px. */
  w: number;
  /** One frame's height in px. */
  h: number;
  /** Horizontal frames in the file (1 = static). */
  frames: number;
  /** Frames per second for an animated sprite (ignored when `frames` is 1). */
  fps?: number;
  /** What the artist should draw. */
  desc: string;
}

// Box / unwrap / reveal visuals (sprite sheets where `frames` > 1).
export const GIFT_IMAGES = {
  // มาสคอต "น้องปู" idle — animated WebP โปร่งใสจริง (soft alpha, 8 เฟรม) ประกอบจากเฟรม PNG โปร่งของน้องหลิว (2026-11-30).
  // WebP เล่นเองใน <img> จึง frames:1. มี APNG สำรองที่ /gift/nongpu-idle.png (เฟรมแยกอยู่ใน intern drive ถ้าอยากทำ CSS sprite).
  boxClosed: { file: '/gift/nongpu-idle.webp', w: 512, h: 512, frames: 1, fps: 8, desc: 'มาสคอตน้องปู (กล่องของขวัญกระดึ๊บ) idle — animated WebP โปร่งใส ใช้ intro + ก่อนแกะ' },
  boxShake: { file: '/gift/box-shake.webp', w: 512, h: 512, frames: 10, fps: 8, desc: 'น้องปูสั่น/หน้าหยี 10 เฟรม (art น้องหลิว 2026-12-01, sprite แนวนอนโปร่งใส) — เล่นตอนใส่รหัสผิด' },
  ribbon: { file: '/gift/ribbon.webp', w: 512, h: 512, frames: 7, desc: 'น้องปูคลายโบว์ 7 เฟรม (art น้องหลิว 2026-12-02, sprite แนวนอนโปร่งใส รวมตัวกล่องแล้ว) — ฉากแกะ: แตะ 1 ครั้ง = เลื่อน 1 เฟรม' },
  wrap: { file: '/gift/wrap.svg', w: 512, h: 512, frames: 1, desc: '(เลิกใช้) ตอนนี้ "wrap" = พลุกระดาษ ดู GIFT_CONFETTI' },
  // G-05 art น้องหลิว 2026-12-11: 8 frames 786×786 → cropped to 512 wide (same box scale/position as ribbon) × 656 tall for the flying lid.
  boxOpen: { file: '/gift/box-open.webp', w: 512, h: 656, frames: 8, fps: 10, desc: 'น้องปูเปิดฝา 8 เฟรม (ยุบตัว→ฝาเด้ง→แสงออก) — เล่น 1 รอบตอนเข้าฉากเซอร์ไพรส์ แล้วค้างเฟรมสุดท้าย' },
  // G-05 sparkle art น้องหลิว 2026-12-11: 8 frames 128×128 (grow→peak→fade, last 2 empty) → one strip.
  sparkle: { file: '/gift/sparkle.webp', w: 128, h: 128, frames: 8, fps: 12, desc: 'ประกายดาว 8 เฟรม — ระยิบรอบกล่องตอนฝาเด้ง' },
} as const satisfies Record<string, GiftImageAsset>;
export type GiftImageKey = keyof typeof GIFT_IMAGES;

// "wrap" = พลุกระดาษ (paper confetti, boss 2026-12-03): single still pieces by
// น้องหลิว (128×128 transparent). GiftConfetti animates them — add/remove files here.
export const GIFT_CONFETTI: GiftImageAsset[] = Array.from({ length: 6 }, (_, i) => ({
  file: `/gift/confetti-${i + 1}.png`, w: 128, h: 128, frames: 1, desc: 'ชิ้นกระดาษพลุ (ภาพนิ่ง ชิ้นเดียว) — โค้ดทำให้ปลิว/หมุน/พลิก',
}));

// Full-screen portrait backgrounds, switched by date like the snow/fireworks.
export const GIFT_BACKGROUNDS = {
  christmas: { file: '/gift/bg-christmas.webp', w: 1080, h: 1920, frames: 1, desc: 'พื้นหลังคริสต์มาส แนวตั้ง (ใช้คู่กับหิมะ ถึง 26 ธ.ค.)' },
  newyear: { file: '/gift/bg-newyear.webp', w: 1080, h: 1920, frames: 1, desc: 'พื้นหลังปีใหม่ แนวตั้ง (ใช้คู่กับพลุ 27 ธ.ค.–15 ม.ค.)' },
} as const satisfies Record<string, GiftImageAsset>;

// Code scene: draggable digits, slots, hint + message cards.
export const GIFT_CODE = {
  slotEmpty: { file: '/gift/slot-empty.webp', w: 256, h: 256, frames: 1, desc: 'ช่องรหัสว่าง: กล่องของขวัญแดงมี ? (art น้องหลิว 2026-12-08)' },
  slotFilled: { file: '/gift/slot-filled.webp', w: 256, h: 256, frames: 1, desc: 'ช่องรหัสที่ใส่เลขแล้ว: กล่องเปล่า, ป้ายเลข (กรอบ+เลข) วางทับในช่องครีมด้วยโค้ด' },
  calendarIcon: { file: '/gift/icon-calendar.webp', w: 256, h: 256, frames: 1, desc: 'ไอคอนปฏิทิน ข้างคำใบ้ "วันที่วันนี้" (art น้องหลิว 2026-12-08)' },
  hintCard: { file: '/gift/hint-card.webp', w: 960, h: 300, frames: 1, desc: 'การ์ดคำใบ้: ป้ายแดงขอบหิมะ + โบว์เขียว (art น้องหลิว 2026-12-08), ข้อความสีขาวใส่ด้วยโค้ด' },
  messageFrame: { file: '/gift/message-frame.svg', w: 900, h: 600, frames: 1, desc: 'กรอบข้อความฉากเปิด ("ถึง [ชื่อ]" ใส่ด้วยโค้ด)' },
} as const satisfies Record<string, GiftImageAsset>;
// Digit tiles (G-04, art น้องหลิว 2026-12-08, style ② chosen by the boss 2026-12-07):
// each tile = one Christmas-shape FRAME (12 drawn) + one white DIGIT layered on top.
// The scene pairs frames and digits at random on every visit (GiftCodeScene), so the
// same number wears a different shape each time. Both layers are 256×256 transparent
// WebP downscaled from the 512×512 PNG originals.
export const GIFT_DIGITS = Object.fromEntries(
  Array.from({ length: 10 }, (_, d) => [
    String(d),
    { file: `/gift/digit-${d}.webp`, w: 256, h: 256, frames: 1, desc: `เลข ${d} สีขาว (โปร่งใส) — วางทับกรอบที่สุ่มได้` },
  ]),
) as Record<string, GiftImageAsset>;
export const GIFT_FRAMES: GiftImageAsset[] = Array.from({ length: 12 }, (_, i) => ({
  file: `/gift/frame-${i + 1}.webp`, w: 256, h: 256, frames: 1, desc: 'กรอบรูปทรงคริสต์มาส (ดาว ลูกบอล ลูกแก้วหิมะ หมวก ถุงมือ หัวใจ เทียน ถุงเท้า ขนมปังขิง ต้นไม้ สโนว์แมน กล่องของขวัญ)',
}));

// G05 message-card backgrounds (art: น้องหลิว 2026-12-15, "message-frame-1..6", 900×600 → 1500×1000):
// landscape 3:2 = the card's own units (lib/gift/card.ts), picked on the card screen
// or via ?card=1..6. Index 0 in the picker is the plain cream card (no file).
export const GIFT_CARD_BGS: GiftImageAsset[] = [
  'ไฟประดับด้านบน + ต้นคริสต์มาสกับกล่องของขวัญตรงกลาง',
  'ขอบริบบิ้นแดงลายทางเขียว + กล่องของขวัญมุมขวาล่าง',
  'ทุ่งหิมะ ต้นสน สโนว์แมน บ้านหลังเล็ก',
  'ลูกบอลคริสต์มาสแดงเขียวบนพื้นครีม',
  'กรอบไฟหลากสีรอบการ์ด',
  'พื้นฟ้าหิมะ + ราวแขวนขนมคริสต์มาส',
].map((desc, i) => ({ file: `/gift/card-bg-${i + 1}.webp`, w: 1500, h: 1000, frames: 1, desc: `การ์ดแบบที่ ${i + 1}: ${desc}` }));

// Particle sprites (optional — the effect falls back to ❄ / drawn dots).
// G-05 snowflakes (art: น้องหลิว 2026-12-11): 3 designs, 128×128, picked at random per flake.
export const GIFT_SNOWFLAKES: GiftImageAsset[] = [1, 2, 3].map((n) => ({
  file: `/gift/snowflake-${n}.webp`, w: 128, h: 128, frames: 1, desc: `เกล็ดหิมะแบบที่ ${n} (น้องหลิว)`,
}));

// G-05 firework art น้องหลิว 2026-12-14: one round burst, 9 frames 256×256 (her frame 9 was not in
// the folder; 1–8 + 10 flow fine), white art → GiftEffects tints each burst a random colour.
export const GIFT_PARTICLES = {
  firework: { file: '/gift/firework.webp', w: 256, h: 256, frames: 9, fps: 14, desc: 'พลุแตกวงกลม 9 เฟรม สีขาว (โค้ดย้อมสี/สุ่มตำแหน่ง/ขนาด) — ไม่มีไฟล์ = ใช้จุดวาด' },
} as const satisfies Record<string, GiftImageAsset>;

// UI chrome (G06 art น้องหลิว 2026-12-16). btnPrimary is ONE frame (not the 3-frame
// 9-slice first briefed): pressed/disabled are CSS (GiftArtButton) and the button keeps
// the art's aspect ratio so the snow caps never stretch. Each piece falls back to the
// old CSS look if its file fails to load.
export const GIFT_UI = {
  btnPrimary: { file: '/gift/btn-primary.webp', w: 899, h: 150, frames: 1, desc: 'ปุ่มหลักสีเขียวมีหิมะด้านบน 1 เฟรม (กด/ปิด ทำด้วย CSS) — ใช้ปุ่มเปิดกล่อง + ปุ่ม CTA หน้าการ์ด' },
  // G06 batch 2 (น้องหลิว 2026-12-16): CTA stripes, share brush, intro panel, sound baubles.
  btnCta: { file: '/gift/btn-cta.webp', w: 901, h: 149, frames: 1, desc: 'ปุ่ม CTA ลายลูกกวาดแดง/เขียว — "สร้างของขวัญให้ [ชื่อ] จริง" หน้าการ์ด' },
  // Cut from the 968×130 stroke: both brush ends kept, the middle cross-faded out, so the
  // small button shows a short stroke instead of a squashed long one.
  btnShare: { file: '/gift/btn-share.webp', w: 364, h: 130, frames: 1, desc: 'พู่กันเขียวอ่อนหลังปุ่ม "แชร์" (ตัดกลางพู่กันออกให้สั้นลง ไม่บีบภาพ)' },
  // 9-slice via CSS border-image: corners + candy border stay as drawn, the peach middle stretches.
  introCard: { file: '/gift/intro-card.webp', w: 910, h: 444, frames: 1, desc: 'แผงพีชขอบลูกกวาด หลังข้อความ intro + ช่องใส่ชื่อ (9-slice ขอบ 48px)' },
  // The peach middle of intro-card, cropped (no border) and stretched behind the text:
  // a tiled border-image middle would show a seam.
  introCardFill: { file: '/gift/intro-card-fill.webp', w: 360, h: 138, frames: 1, desc: 'เนื้อสีพีชตรงกลางของ intro-card (ตัดมาจากภาพเดียวกัน) ยืดเต็มแผง' },
  btnSecondary: { file: '/gift/btn-secondary.png', w: 600, h: 112, frames: 3, desc: 'ปุ่มรอง 9-slice 3 สถานะ (ยังไม่มี art)' },
  inputName: { file: '/gift/input-name.webp', w: 726, h: 98, frames: 1, desc: 'พู่กันสีส้มอ่อนหลังช่องใส่ชื่อ (ฉาก intro)' },
  // Baubles (น้องหลิว 2026-12-17, 160×160 → all cut with one box to 128×151 so the hangers line up).
  iconSoundOn: { file: '/gift/icon-sound-on.webp', w: 128, h: 151, frames: 1, desc: 'ลูกบอลคริสต์มาสสีส้ม ลำโพง (ไม่มี = 🔊)' },
  iconSoundOff: { file: '/gift/icon-sound-off.webp', w: 128, h: 151, frames: 1, desc: 'ลูกบอลสีส้ม ลำโพงมีกากบาทแดง (ไม่มี = 🔇)' },
  // Card-editor tools (same bauble set). Only the normal state is drawn: selected = gold
  // glow (CSS), disabled = faded. Any file failing → that button's old white circle + emoji.
  iconArrange: { file: '/gift/icon-arrange.webp', w: 128, h: 151, frames: 1, desc: 'ลูกบอลแดง รูปมือ — โหมดจัดวาง (ไม่มี = ✋)' },
  iconDraw: { file: '/gift/icon-draw.webp', w: 128, h: 151, frames: 1, desc: 'ลูกบอลเขียว ดินสอ — โหมดวาดเขียน (ไม่มี = ✏️)' },
  iconEraser: { file: '/gift/icon-eraser.webp', w: 128, h: 151, frames: 1, desc: 'ลูกบอลเขียว ยางลบ (ไม่มี = 🧽)' },
  iconUndo: { file: '/gift/icon-undo.webp', w: 128, h: 151, frames: 1, desc: 'ลูกบอลฟ้า ลูกศรย้อนกลับ (ไม่มี = ↶)' },
  iconText: { file: '/gift/icon-text.webp', w: 128, h: 151, frames: 1, desc: 'ลูกบอลฟ้า ตัว T — เพิ่มข้อความ (ไม่มี = T)' },
  iconSticker: { file: '/gift/icon-sticker.webp', w: 128, h: 151, frames: 1, desc: 'ลูกบอลแดง หน้ายิ้ม — สติกเกอร์ (ไม่มี = ⭐)' },
  iconCardBg: { file: '/gift/icon-cardbg.webp', w: 128, h: 151, frames: 1, desc: 'ลูกบอลชมพู รูปภาพ — เลือกลายการ์ด (ไม่มี = 🖼️)' },
  iconSave: { file: '/gift/icon-save.webp', w: 128, h: 151, frames: 1, desc: 'ลูกบอลเขียว ลูกศรดาวน์โหลด — บันทึกเป็นรูป (ไม่มี = 💾)' },
  iconShare: { file: '/gift/icon-share.svg', w: 96, h: 96, frames: 1, desc: 'ไอคอนแชร์ (ไม่มี = 🔗)' },
} as const satisfies Record<string, GiftImageAsset>;

// Ribbon-step progress bar (G06, น้องหลิว 2026-12-16; taller frame 2026-12-17): bg / track /
// fill are one 910×226 canvas (frame trimmed from 1000×300), stacked. The 12-16 track/fill
// were re-fitted into the new frame's brown interior (3-slice: round ends scaled evenly,
// middle stretched). Nodes = UNWRAP_TAPS, spread along the track (trackLeft..trackRight,
// px on that canvas) by lib/gift/progress.ts; node size = nodeOn.w on that canvas (the
// manifest test fails if they would overlap). Any file missing → the old dot bar.
export const GIFT_PROGRESS = {
  bg: { file: '/gift/progress-bg.webp', w: 910, h: 226, frames: 1, desc: 'กรอบน้ำตาลมีไฟประดับ' },
  track: { file: '/gift/progress-track.webp', w: 910, h: 226, frames: 1, desc: 'รางสีชมพูอ่อน (ยังไม่ถึง)' },
  fill: { file: '/gift/progress-fill.webp', w: 910, h: 226, frames: 1, desc: 'รางสีแดง (แกะแล้ว) — โค้ด clip ตามจำนวนแตะ' },
  nodeOff: { file: '/gift/progress-node-off.webp', w: 110, h: 110, frames: 1, desc: 'วงกลมโบว์ชมพูอ่อน (ยังไม่แตะ)' },
  nodeOn: { file: '/gift/progress-node-on.webp', w: 110, h: 110, frames: 1, desc: 'วงกลมโบว์แดง (แตะแล้ว)' },
  trackLeft: 60,
  trackRight: 805,
  /** Track centre line, px from the canvas top. */
  trackY: 108,
} as const;

export interface GiftAudioAsset {
  /** null = no music (the sound button is hidden). */
  file: string | null;
  desc: string;
}
export const GIFT_AUDIO = {
  // Boss 2026-12-28: the borrowed Loy Krathong track is removed. No music until a
  // Christmas / New-Year piece is supplied — set `file` to it and the sound button returns.
  open: { file: null, desc: 'เพลงตอนเปิดกล่อง — ยังไม่มี (เอาเพลงลอยกระทงออกแล้ว) ใส่ไฟล์เพลงคริสต์มาส/ปีใหม่ที่นี่' },
} as Record<'open', GiftAudioAsset>;
export type GiftAudioKey = keyof typeof GIFT_AUDIO;
