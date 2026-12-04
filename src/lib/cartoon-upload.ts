// Pure, dependency-free server-side validation for a cartoon source upload (H2).
// No Supabase / Next / `@/` imports, so it is unit-testable directly with
// `node --experimental-strip-types` (see cartoon-upload.test.mjs). Re-exported from
// src/lib/cartoon.ts.

/** Max accepted upload size for a cartoon source image (server-side cap, H2). */
export const CARTOON_MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

export type CartoonUploadError = 'INVALID_IMAGE' | 'IMAGE_TOO_LARGE' | 'IMAGE_EMPTY';

/**
 * Validate a cartoon source upload SERVER-SIDE before any credit is spent or any
 * OpenAI call is made. Checks the real file signature (magic bytes), not the
 * client-supplied MIME, plus a size band. Returns a stable error code on rejection:
 *   'INVALID_IMAGE'   — not a recognised image (jpeg/png/webp/heic/heif/gif)
 *   'IMAGE_TOO_LARGE' — over the size cap
 *   'IMAGE_EMPTY'     — empty / truncated
 */
export function validateCartoonUpload(
  buffer: Buffer
): { ok: true } | { ok: false; error: CartoonUploadError } {
  if (!buffer || buffer.length < 16) {
    return { ok: false, error: 'IMAGE_EMPTY' };
  }
  if (buffer.length > CARTOON_MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'IMAGE_TOO_LARGE' };
  }

  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isGif = buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46; // "GIF"
  const isWebp =
    buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  // HEIC/HEIF (iOS photos): "....ftyp<brand>" with brand in a known set.
  const ftyp = buffer.toString('ascii', 4, 8) === 'ftyp';
  const brand = buffer.toString('ascii', 8, 12);
  const isHeif =
    ftyp && ['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1'].includes(brand);

  if (isJpeg || isPng || isGif || isWebp || isHeif) {
    return { ok: true };
  }
  return { ok: false, error: 'INVALID_IMAGE' };
}
