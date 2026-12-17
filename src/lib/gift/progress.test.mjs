import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progressLayout } from './progress.ts';
import { GIFT_IMAGES, GIFT_PROGRESS } from './assets.ts';

const track = { left: 100, right: 700, width: 800 }; // px on the art canvas

test('one node per tap, spread evenly; the last node sits at the end of the track', () => {
  const l = progressLayout(track, 6, 0);
  assert.equal(l.nodes.length, 6);
  const xs = l.nodes.map((n) => n.xPct);
  const gaps = xs.slice(1).map((x, i) => +(x - xs[i]).toFixed(6));
  assert.ok(gaps.every((g) => g === gaps[0] && g > 0));
  assert.equal(xs.at(-1), 87.5); // 700 / 800
});

test('0 taps: nothing on, fill fully clipped', () => {
  const l = progressLayout(track, 6, 0);
  assert.equal(l.nodes.filter((n) => n.on).length, 0);
  assert.equal(l.fillClipRightPct, 100);
});

test('k taps: first k nodes on, fill ends at node k', () => {
  const l = progressLayout(track, 6, 3);
  assert.deepEqual(l.nodes.map((n) => n.on), [true, true, true, false, false, false]);
  assert.equal(l.fillClipRightPct, +(100 - l.nodes[2].xPct).toFixed(4));
});

test('all taps: all on, fill reaches the track end; out-of-range taps clamp', () => {
  const l = progressLayout(track, 6, 6);
  assert.ok(l.nodes.every((n) => n.on));
  assert.equal(l.fillClipRightPct, 12.5);
  assert.deepEqual(progressLayout(track, 6, 99), l);
  assert.deepEqual(progressLayout(track, 6, -2), progressLayout(track, 6, 0));
});

test('manifest: every progress layer shares one canvas, nodes share one size', () => {
  const { bg, track: t, fill, nodeOff, nodeOn } = GIFT_PROGRESS;
  for (const a of [t, fill]) assert.deepEqual([a.w, a.h], [bg.w, bg.h]);
  assert.deepEqual([nodeOff.w, nodeOff.h], [nodeOn.w, nodeOn.h]);
  assert.ok(GIFT_PROGRESS.trackLeft < GIFT_PROGRESS.trackRight && GIFT_PROGRESS.trackRight <= bg.w);
});

// Node size comes only from assets.ts (bigger node art = edit the manifest, no code).
// Guard: the nodes must not overlap each other or hang off the canvas edges.
test('manifest: nodes fit the track without overlapping (any nodeOn size)', () => {
  const { bg, nodeOn, trackLeft, trackRight } = GIFT_PROGRESS;
  const taps = Math.max(1, GIFT_IMAGES.ribbon.frames - 1); // same as GiftGame UNWRAP_TAPS
  const nodes = progressLayout({ left: trackLeft, right: trackRight, width: bg.w }, taps, 0).nodes.map((n) => (n.xPct / 100) * bg.w);
  const gap = taps > 1 ? nodes[1] - nodes[0] : Infinity;
  assert.ok(nodeOn.w <= gap, `node ${nodeOn.w}px wider than the ${gap.toFixed(1)}px between nodes`);
  assert.ok(nodes.at(-1) + nodeOn.w / 2 <= bg.w, 'last node hangs off the right edge');
  assert.ok(nodes[0] - nodeOn.w / 2 >= 0, 'first node hangs off the left edge');
  assert.ok(nodeOn.h <= bg.h, `node ${nodeOn.h}px taller than the ${bg.h}px frame`);
});
