// Unit tests for the payment-report pure helpers (src/lib/payment-report.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  stripeCheckSummary,
  discordReportMessage,
  slipObjectPath,
  sniffImageType,
  parseReportStatus,
} from './payment-report.ts';

const s = (id, created, payment_status = 'unpaid', status = 'complete') => ({
  id, created, payment_status, status, url: null, expires_at: created + 3600,
  metadata: { memory_id: 'm', user_id: 'u' },
});

test('stripeCheckSummary: newest first, capped at 10, counts all', () => {
  const many = Array.from({ length: 12 }, (_, i) => s(`cs_${i}`, 1000 + i));
  const sum = stripeCheckSummary(many, null, new Date('2026-12-17T03:00:00Z'));
  assert.equal(sum.sessions_seen, 12);
  assert.equal(sum.sessions.length, 10);
  assert.equal(sum.sessions[0].id, 'cs_11');
  assert.equal(sum.paid_session_id, null);
  assert.equal(sum.checked_at, '2026-12-17T03:00:00.000Z');
  assert.deepEqual(Object.keys(sum.sessions[0]).sort(), ['created', 'id', 'payment_status', 'status']);
});

test('discordReportMessage carries ids and admin link only', () => {
  const msg = discordReportMessage({ reportId: 'r1', memoryId: 'm1', sessionsSeen: 3, adminUrl: 'https://x/admin/payment-reports' });
  assert.match(msg, /m1/);
  assert.match(msg, /r1/);
  assert.match(msg, /ตรวจ 3 session/);
  assert.match(msg, /https:\/\/x\/admin\/payment-reports/);
  assert.doesNotMatch(msg, /@/); // no emails / mentions
});

test('slipObjectPath is user/memory/report.ext', () => {
  assert.equal(slipObjectPath('u', 'm', 'r', 'png'), 'u/m/r.png');
});

test('sniffImageType trusts bytes, not the declared type', () => {
  assert.equal(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), 'image/png');
  const webp = new Uint8Array([...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WEBP'].map((c) => c.charCodeAt(0))));
  assert.equal(sniffImageType(webp), 'image/webp');
  assert.equal(sniffImageType(new TextEncoder().encode('<svg onload=alert(1)>')), null);
  assert.equal(sniffImageType(new Uint8Array([0x25, 0x50, 0x44, 0x46])), null); // PDF
  assert.equal(sniffImageType(new Uint8Array([])), null);
});

test('parseReportStatus accepts only the three statuses', () => {
  assert.equal(parseReportStatus('open'), 'open');
  assert.equal(parseReportStatus('unlocked'), 'unlocked');
  assert.equal(parseReportStatus('not_found'), 'not_found');
  assert.equal(parseReportStatus('resolved'), null);
  assert.equal(parseReportStatus(1), null);
});
