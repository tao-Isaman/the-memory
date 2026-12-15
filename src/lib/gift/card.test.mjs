import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CARD_H, CARD_W, MAX_ITEM_W, cardBgFromParam, MIN_ITEM_W, handleTransform, itemHeight, paintStroke, pinch, scaledFont, toCard, wrapText,
} from './card.ts';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('screen → card units', () => {
  const rect = { left: 100, top: 50, width: 800, height: 500 };
  assert.deepEqual(toCard(100, 50, rect), { x: 0, y: 0 });
  assert.deepEqual(toCard(900, 550, rect), { x: CARD_W, y: CARD_H });
  assert.deepEqual(toCard(500, 300, rect), { x: CARD_W / 2, y: CARD_H / 2 });
});

test('pinch: spread doubles the size, turn rotates, midpoint moves the item', () => {
  const start = { x: 500, y: 400, w: 200, rot: 10 };
  const r = pinch(start, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 10, y: 20 }, { x: 10, y: 220 });
  near(r.w, 400);
  near(r.rot, 100); // the finger line turned 90°
  near(r.x, 500 + (10 - 50));
  near(r.y, 400 + (120 - 0));
});

test('pinch and handle clamp the size', () => {
  const start = { x: 0, y: 0, w: 200, rot: 0 };
  assert.equal(pinch(start, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }).w, MIN_ITEM_W);
  assert.equal(handleTransform(start, { x: 100, y: 0 }, { x: 100000, y: 0 }).w, MAX_ITEM_W);
});

test('corner handle: scale by distance, rotate by angle around the centre', () => {
  const r = handleTransform({ x: 0, y: 0, w: 100, rot: 0 }, { x: 50, y: 0 }, { x: 0, y: 100 });
  near(r.w, 200);
  near(r.rot, 90);
});

test('text font follows the box width', () => {
  const t = { kind: 'text', id: 'a', x: 0, y: 0, w: 200, rot: 0, text: 'x', color: '#000', fs: 40 };
  near(scaledFont(t, 400), 80);
  assert.equal(scaledFont(t, 10), 14); // floor
});

test('wrapText keeps newlines and breaks long lines to fit', () => {
  const m = (s) => s.length * 10; // 10 units per char
  assert.deepEqual(wrapText('ab\ncd', 100, m), ['ab', 'cd']);
  const lines = wrapText('hello world again', 60, m);
  for (const l of lines) assert.ok(m(l) <= 60, l);
  assert.equal(lines.join(' ').replace(/\s+/g, ' '), 'hello world again');
});

test('wrapText splits Thai (no spaces) into fitting lines without losing characters', () => {
  const m = (s) => [...s].length * 10;
  const text = 'สุขสันต์วันคริสต์มาสนะคิดถึงเสมอ';
  const lines = wrapText(text, 80, m);
  assert.ok(lines.length > 1);
  for (const l of lines) assert.ok(m(l) <= 80, l);
  assert.equal(lines.join(''), text);
});

test('item height: stickers square, text grows with lines', () => {
  assert.equal(itemHeight({ kind: 'sticker', id: 's', x: 0, y: 0, w: 120, rot: 0, src: '' }), 120);
  const t = { kind: 'text', id: 't', x: 0, y: 0, w: 300, rot: 0, text: '', color: '#000', fs: 50 };
  assert.ok(itemHeight(t, ['a', 'b']) > itemHeight(t, ['a']));
});

test('paintStroke: pen paints, eraser cuts (destination-out), a tap draws a dot', () => {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : (...a) => calls.push([k, ...a])),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  paintStroke(ctx, { color: '#f00', width: 8, erase: false, points: [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 10, y: 0 }] });
  assert.equal(ctx.globalCompositeOperation, 'source-over');
  assert.equal(ctx.strokeStyle, '#f00');
  assert.ok(calls.some((c) => c[0] === 'stroke'));
  paintStroke(ctx, { color: '#f00', width: 40, erase: true, points: [{ x: 1, y: 1 }] });
  assert.equal(ctx.globalCompositeOperation, 'destination-out');
  assert.ok(calls.some((c) => c[0] === 'arc'));
});

test('?card= picks a G05 background 1..4; anything else is the plain card (0)', () => {
  assert.equal(cardBgFromParam('1', 4), 1);
  assert.equal(cardBgFromParam('4', 4), 4);
  for (const bad of [null, '', '0', '5', '-1', '2.5', 'abc', ' 3']) assert.equal(cardBgFromParam(bad, 4), 0, String(bad));
});
