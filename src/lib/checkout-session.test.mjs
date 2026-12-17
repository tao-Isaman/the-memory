// Unit tests for the "pressed pay again" rules (src/lib/checkout-session.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decideExistingSession,
  sessionBelongsTo,
  promptPayNotice,
  bangkokTime,
  paidSessionsByMemory,
  SESSION_TTL_SECONDS,
} from './checkout-session.ts';

const NOW = 1_797_000_000;
const MEM = 'mem-1';
const USER = 'user-1';

function session(over = {}) {
  return {
    id: 'cs_1',
    status: 'open',
    payment_status: 'unpaid',
    url: 'https://checkout.stripe.com/c/pay/cs_1',
    created: NOW - 60,
    expires_at: NOW + SESSION_TTL_SECONDS - 60,
    metadata: { memory_id: MEM, user_id: USER },
    ...over,
  };
}

test('no stored session -> create', () => {
  assert.deepEqual(decideExistingSession(null, MEM, USER, NOW), { kind: 'create' });
});

test('open session (QR may be on screen) -> reuse the same url, never a 2nd session', () => {
  assert.deepEqual(decideExistingSession(session(), MEM, USER, NOW), {
    kind: 'reuse',
    url: 'https://checkout.stripe.com/c/pay/cs_1',
  });
});

test('paid session -> activate, not charge again', () => {
  const s = session({ status: 'complete', payment_status: 'paid', url: null });
  assert.deepEqual(decideExistingSession(s, MEM, USER, NOW), { kind: 'activate' });
});

test('expired session -> create', () => {
  const s = session({ status: 'expired', url: null });
  assert.deepEqual(decideExistingSession(s, MEM, USER, NOW), { kind: 'create' });
});

test('open but about to expire (<5 min) -> create a fresh one', () => {
  const s = session({ expires_at: NOW + 120 });
  assert.deepEqual(decideExistingSession(s, MEM, USER, NOW), { kind: 'create' });
});

test('submitted, async payment settling (recent) -> processing', () => {
  const s = session({ status: 'complete', url: null, created: NOW - 300 });
  assert.deepEqual(decideExistingSession(s, MEM, USER, NOW), { kind: 'processing' });
});

test('submitted long ago and never paid -> create (not stuck forever)', () => {
  const s = session({ status: 'complete', url: null, created: NOW - 3 * 3600 });
  assert.deepEqual(decideExistingSession(s, MEM, USER, NOW), { kind: 'create' });
});

test('session made for another memory or user is never reused or activated', () => {
  const other = session({ payment_status: 'paid', metadata: { memory_id: 'x', user_id: USER } });
  assert.deepEqual(decideExistingSession(other, MEM, USER, NOW), { kind: 'create' });
  const otherUser = session({ payment_status: 'paid', metadata: { memory_id: MEM, user_id: 'u2' } });
  assert.deepEqual(decideExistingSession(otherUser, MEM, USER, NOW), { kind: 'create' });
  assert.equal(sessionBelongsTo({ metadata: null }, MEM, USER), false);
  assert.equal(sessionBelongsTo({ metadata: { memory_id: MEM } }, MEM, null), true);
});

test('bangkokTime is UTC+7', () => {
  // 2026-12-17T01:50:00Z -> 08:50 Bangkok
  assert.equal(bangkokTime(Date.UTC(2026, 11, 17, 1, 50) / 1000), '08:50');
});

test('promptPayNotice names the expiry time and warns about old QRs, within Stripe limit', () => {
  const msg = promptPayNotice(Date.UTC(2026, 11, 17, 2, 50) / 1000);
  assert.match(msg, /09:50 น\./);
  assert.match(msg, /QR เก่า/);
  assert.ok(msg.length <= 1200);
});

test('paidSessionsByMemory keeps only paid sessions, grouped by memory', () => {
  const map = paidSessionsByMemory([
    session({ id: 'a', payment_status: 'paid' }),
    session({ id: 'b' }),
    session({ id: 'c', payment_status: 'paid', metadata: { memory_id: 'm2', user_id: USER } }),
    session({ id: 'd', payment_status: 'paid', metadata: null }),
    session({ id: 'e', payment_status: 'paid' }),
  ]);
  assert.deepEqual([...map.keys()].sort(), ['m2', MEM]);
  assert.deepEqual(map.get(MEM).map((s) => s.id), ['a', 'e']);
});
