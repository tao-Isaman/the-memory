// UTM attribution (Option B — xmas26 campaign). First-touch UTM captured client-side,
// carried through Stripe Checkout metadata, written to nullable memories.utm_* columns by
// the payment webhook. Pure helpers (no window / no `@/` imports) so they unit-test under
// `node --experimental-strip-types`. Attribution is ALWAYS best-effort: it must never
// block a page render or a payment.

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'] as const;
export type UtmKey = (typeof UTM_KEYS)[number];
export type UtmParams = Partial<Record<UtmKey, string>>;

const MAX_LEN = 200; // well under Stripe's 500-char metadata value cap
const STORAGE_KEY = 'tm_utm_first_touch';

function clean(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim().slice(0, MAX_LEN);
  return t || undefined;
}

/** Sanitize a utm object from an UNTRUSTED request body → only known keys, trimmed/capped. */
export function sanitizeUtm(input: unknown): UtmParams {
  const out: UtmParams = {};
  if (!input || typeof input !== 'object') return out;
  const src = input as Record<string, unknown>;
  for (const k of UTM_KEYS) {
    const v = clean(src[k]);
    if (v) out[k] = v;
  }
  return out;
}

/** Stripe session.metadata → the four DB column values (null when absent). */
export function utmColsFromMetadata(
  md: Record<string, string | undefined> | null | undefined
): Record<UtmKey, string | null> {
  const out = {} as Record<UtmKey, string | null>;
  for (const k of UTM_KEYS) out[k] = clean(md?.[k]) ?? null;
  return out;
}

/**
 * CLIENT ONLY. Capture first-touch UTM from a URL query string into localStorage,
 * write-once (a later visit with different UTMs does NOT overwrite the first). No-op on
 * the server and whenever localStorage is unavailable.
 */
export function captureFirstTouchUtm(search: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem(STORAGE_KEY)) return; // keep the FIRST touch
    const params = new URLSearchParams(search);
    const found: UtmParams = {};
    for (const k of UTM_KEYS) {
      const v = clean(params.get(k));
      if (v) found[k] = v;
    }
    if (Object.keys(found).length) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(found));
    }
  } catch {
    /* localStorage blocked (private mode etc.) — attribution is best-effort */
  }
}

/** CLIENT ONLY. Read the stored first-touch UTM (to send in the checkout request). */
export function readStoredUtm(): UtmParams {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? sanitizeUtm(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}
