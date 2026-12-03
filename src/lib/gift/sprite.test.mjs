import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spriteDurationMs, spriteFrameStyle } from './sprite.ts';
import { GIFT_IMAGES } from './assets.ts';

test('duration = frames / fps (box-shake 10f @ 8fps = 1250ms); bad fps falls back to 8', () => {
  assert.equal(spriteDurationMs(GIFT_IMAGES.boxShake), 1250);
  assert.equal(spriteDurationMs({ frames: 4, fps: 0 }), 500);
  assert.equal(spriteDurationMs({ frames: 6 }), 750);
});

test('frame style: first/last/middle frame positions, clamped', () => {
  const s = { frames: 10 };
  assert.deepEqual(spriteFrameStyle(s, 0), { backgroundSize: '1000% 100%', backgroundPosition: '0% 0%' });
  assert.equal(spriteFrameStyle(s, 9).backgroundPosition, '100% 0%');
  assert.equal(spriteFrameStyle(s, 99).backgroundPosition, '100% 0%');
  assert.equal(spriteFrameStyle(s, -3).backgroundPosition, '0% 0%');
  assert.equal(spriteFrameStyle({ frames: 1 }, 5).backgroundPosition, '0% 0%');
});
