import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { GIFT_PROGRESS, GIFT_UI } from './assets.ts';

// Real pixel size from a WebP header (VP8X / VP8L / VP8 chunks).
function webpSize(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF'); assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) }; }
  if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  throw new Error(`unknown webp chunk ${kind}`);
}

// Every webp the manifest names exists and is exactly the w×h it claims (art pipeline guard:
// a wrong number here stretches the art or misplaces the progress nodes).
const entries = Object.entries({ ...GIFT_UI, ...GIFT_PROGRESS }).filter(([, a]) => typeof a === 'object' && a.file.endsWith('.webp'));
for (const [name, a] of entries) {
  test(`asset ${name}: ${a.file} matches its manifest size`, () => {
    const path = new URL(`../../../public${a.file}`, import.meta.url);
    assert.ok(existsSync(path), `${a.file} missing`);
    assert.deepEqual(webpSize(readFileSync(path)), { w: a.w * a.frames, h: a.h });
  });
}

test('every bauble icon is cut to one size, so the hangers line up', () => {
  const icons = Object.entries(GIFT_UI).filter(([k]) => k.startsWith('icon') && GIFT_UI[k].file.endsWith('.webp'));
  assert.ok(icons.length >= 10, `only ${icons.length} bauble icons`);
  for (const [k, a] of icons) assert.deepEqual([a.w, a.h], [128, 151], k);
});
