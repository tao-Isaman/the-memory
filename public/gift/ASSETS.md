# 🎁 Gift mini-game — asset brief (`/gift`)

น้องหลิววาดจริงแล้ว **วางไฟล์ใน `public/gift/`** (ชื่อตามตาราง) — เกมจะหยิบไปใช้เอง **ไม่ต้องแตะโค้ด**
ถ้าชื่อ/ขนาด/จำนวนเฟรมต่างจากนี้ แก้ที่ **manifest ไฟล์เดียว** = `src/lib/gift/assets.ts`

## วิธีทำงาน (สำคัญ)
- เกมโหลดรูปผ่าน `GiftImg` ซึ่ง **fallback เป็น placeholder ปัจจุบัน (SVG/CSS) อัตโนมัติ** ถ้าไฟล์ยังไม่มีหรือโหลดไม่ขึ้น → ใส่ทีละไฟล์ได้ เกมไม่พัง
- รองรับ `.png` / `.webp` / `.svg` (โปร่งใสได้)
- `frames > 1` = **sprite sheet แนวนอน** N เฟรม เฟรมละ `w`×`h` (เรียงซ้าย→ขวา) · `fps` = ความเร็วเล่น
- รวมทุกภาพควร **< 1.5 MB** (หน้าเกมตั้งเป้า < 2MB ไม่รวมเพลง) — ใช้ webp/บีบอัด

## กล่อง / แกะ / เปิด  (`GIFT_IMAGES`)
| key | ไฟล์ | ขนาด/เฟรม | วาดอะไร |
|---|---|---|---|
| boxClosed | box-closed.* | 512×512, idle 4–6 เฟรม ~8fps | กล่องปิด (intro + ก่อนแกะ) ขยับเบาๆ ได้ |
| boxShake | box-shake.webp ✅ | 512×512, **10 เฟรม** @8fps (5120×512) | น้องปูสั่น/หน้าหยี (ตอนใส่รหัสผิด) — art น้องหลิว |
| ribbon | ribbon.* | 512×512, **4–6 เฟรม** | โบว์/ริบบิ้น — แตะ 1 ครั้ง = เลื่อน 1 เฟรม (คลายโบว์) |
| wrap | wrap.* | 512×512 | กระดาษห่อ (ลายเทศกาล) ปลิวออกตอนแกะเสร็จ |
| boxOpen | box-open.webp ✅ | 512×656, **8 เฟรม** @10fps (4096×656) | น้องปูเปิดฝา — art น้องหลิว 2026-12-11 (ต้นฉบับ 786×786 ตัดกลางกว้าง 512) |
| sparkle | sparkle.webp | 128×128, 8 เฟรม (น้องหลิว 11 ธ.ค.) | ประกายดาวรอบกล่องตอนฝาเด้ง (GiftSparkles) |

## พื้นหลัง  (`GIFT_BACKGROUNDS`) — สลับตามวันเดียวกับหิมะ/พลุ
| key | ไฟล์ | ขนาด | |
|---|---|---|---|
| christmas | bg-christmas.webp | 1080×1920 | ใช้ถึง 26 ธ.ค. (คู่กับหิมะ) |
| newyear | bg-newyear.webp | 1080×1920 | 27 ธ.ค.–15 ม.ค. (คู่กับพลุ) |

## ฉากใส่รหัส  (`GIFT_CODE`, `GIFT_DIGITS`)
| key | ไฟล์ | ขนาด | |
|---|---|---|---|
| digit 0–9 | digit-0.png … digit-9.png | 128×128 | เลขตัวลาก (มี digit-N-drag.png ขณะลากได้) |
| slotEmpty | slot-empty.png | 112×136 | ช่องรหัสว่าง |
| slotFilled | slot-filled.png | 112×136 | ช่องที่ใส่แล้ว (เลขวางทับด้วยโค้ด) |
| hintCard | hint-card.* | 640×200 | การ์ดคำใบ้ (ข้อความใส่ด้วยโค้ด) |
> รหัส = **วันที่วันนี้เวลาไทย** `วว/ดด/ปป` (ปี พ.ศ. 2 หลัก) เช่น 23/11/69 → `231169` (`src/lib/gift/date.ts`)

## ข้อความ / อนุภาค  (`GIFT_CODE.messageFrame`, `GIFT_PARTICLES`)
| key | ไฟล์ | ขนาด | |
|---|---|---|---|
| messageFrame | message-frame.* | 900×600 | กรอบข้อความฉากเปิด ("ถึง [ชื่อ]" ใส่ด้วยโค้ด) |
| snowflake | snowflake.png | 64×64 | เกล็ดหิมะ (ไม่มี = ใช้ ❄) |
| firework | firework.png | 64×64 | พลุ/ประกาย (ไม่มี = ใช้จุดวาด) |

## UI  (`GIFT_UI`)
| key | ไฟล์ | ขนาด/เฟรม | |
|---|---|---|---|
| btnPrimary | btn-primary.png | 600×112, **3 เฟรม** (ปกติ/กด/ปิด), **9-slice** | ปุ่มหลัก |
| btnSecondary | btn-secondary.png | 600×112, 3 เฟรม, 9-slice | ปุ่มรอง |
| inputName | input-name.png | 900×140 | พื้นหลังช่องใส่ชื่อ |
| progress | progress.png | 360×48, **3 เฟรม** (3 ขั้น) | แถบความคืบหน้า |
| iconSoundOn/Off | icon-sound-on.* / icon-sound-off.* | 96×96 | ไอคอนเสียง (ไม่มี = 🔊/🔇) |
| iconShare | icon-share.* | 96×96 | ไอคอนแชร์ (ไม่มี = 🔗) |

## เสียง  (`GIFT_AUDIO`)
| key | ไฟล์ | |
|---|---|---|
| open | /audio/loykrathong-bgm.mp3 | **placeholder** (ยืมเพลงลอยกระทง) — เปลี่ยนเป็นเพลงคริสต์มาส/ปีใหม่ แล้วแก้ `file` ใน manifest |

---
**สถานะ wiring (เดโม):** box/box-open/พื้นหลัง/ไอคอน ต่อผ่าน `GiftImg` (วางไฟล์ขึ้นทันที) แล้ว · **box-shake ต่อแล้ว** (`GiftSprite` อ่าน frames/fps จาก manifest, เล่น 1 รอบตอนใส่รหัสผิดแล้วกลับ idle, prefers-reduced-motion = ภาพนิ่ง 1 เฟรม) · ส่วน ribbon เฟรม, digit/slot/ปุ่ม 9-slice เป็นภาพ จะต่อรอบถัดไปเมื่อได้ art จริง (ตอนนี้ fallback เป็น CSS/SVG ปัจจุบัน)
