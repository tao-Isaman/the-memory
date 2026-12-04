// Unit tests for the UTM attribution pure helpers (no window / no Supabase imports).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  UTM_KEYS,
  sanitizeUtm,
  utmColsFromMetadata,
  readStoredUtm,
} from './utm.ts';

test('sanitizeUtm keeps only known keys, trims, drops empties', () => {
  const out = sanitizeUtm({
    utm_source: '  instagram ',
    utm_medium: 'paid',
    utm_campaign: 'xmas26',
    utm_content: '',
    evil: 'drop-me',
    note: 123,
  });
  assert.deepEqual(out, { utm_source: 'instagram', utm_medium: 'paid', utm_campaign: 'xmas26' });
});

test('sanitizeUtm handles non-object input', () => {
  assert.deepEqual(sanitizeUtm(null), {});
  assert.deepEqual(sanitizeUtm('x'), {});
  assert.deepEqual(sanitizeUtm(undefined), {});
});

test('sanitizeUtm caps length at 200', () => {
  const out = sanitizeUtm({ utm_source: 'a'.repeat(500) });
  assert.equal(out.utm_source.length, 200);
});

test('utmColsFromMetadata returns all four cols, null when absent', () => {
  const cols = utmColsFromMetadata({ utm_source: 'tiktok', utm_campaign: 'xmas26', memory_id: 'x' });
  assert.deepEqual(cols, {
    utm_source: 'tiktok',
    utm_medium: null,
    utm_campaign: 'xmas26',
    utm_content: null,
  });
  assert.deepEqual(Object.keys(cols).sort(), [...UTM_KEYS].sort());
});

test('utmColsFromMetadata tolerates null/undefined metadata', () => {
  assert.deepEqual(utmColsFromMetadata(null),
    { utm_source: null, utm_medium: null, utm_campaign: null, utm_content: null });
  assert.deepEqual(utmColsFromMetadata(undefined),
    { utm_source: null, utm_medium: null, utm_campaign: null, utm_content: null });
});

test('readStoredUtm is a safe no-op without window (server)', () => {
  assert.deepEqual(readStoredUtm(), {});
});
