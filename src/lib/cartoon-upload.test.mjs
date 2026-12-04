// Unit tests for the H2 server-side upload validator (pure; no Supabase/Next imports).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateCartoonUpload, CARTOON_MAX_UPLOAD_BYTES } from './cartoon-upload.ts';

function pad(head) {
  // magic bytes + filler so length >= 16
  return Buffer.concat([Buffer.from(head), Buffer.alloc(32)]);
}

test('accepts a JPEG signature', () => {
  assert.deepEqual(validateCartoonUpload(pad([0xff, 0xd8, 0xff, 0xe0])), { ok: true });
});

test('accepts a PNG signature', () => {
  assert.deepEqual(
    validateCartoonUpload(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    { ok: true }
  );
});

test('accepts a WEBP (RIFF....WEBP) signature', () => {
  const b = Buffer.concat([
    Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(16),
  ]);
  assert.deepEqual(validateCartoonUpload(b), { ok: true });
});

test('accepts a HEIC (ftypheic) signature', () => {
  const b = Buffer.concat([Buffer.alloc(4), Buffer.from('ftypheic'), Buffer.alloc(16)]);
  assert.deepEqual(validateCartoonUpload(b), { ok: true });
});

test('rejects a non-image (e.g. a PDF / script) with INVALID_IMAGE', () => {
  const pdf = pad([0x25, 0x50, 0x44, 0x46]); // "%PDF"
  assert.deepEqual(validateCartoonUpload(pdf), { ok: false, error: 'INVALID_IMAGE' });
});

test('rejects an empty / truncated buffer with IMAGE_EMPTY', () => {
  assert.deepEqual(validateCartoonUpload(Buffer.alloc(4)), { ok: false, error: 'IMAGE_EMPTY' });
});

test('rejects an oversized buffer with IMAGE_TOO_LARGE (checked before magic bytes)', () => {
  const big = Buffer.alloc(CARTOON_MAX_UPLOAD_BYTES + 1);
  big[0] = 0xff; big[1] = 0xd8; big[2] = 0xff; // even a valid JPEG header is rejected when too big
  assert.deepEqual(validateCartoonUpload(big), { ok: false, error: 'IMAGE_TOO_LARGE' });
});
