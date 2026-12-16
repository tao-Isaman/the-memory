'use client';

import { useCallback, useState } from 'react';

/**
 * Tracks whether every art <img> it is spread on loaded. A file that is missing or
 * fails flips `ok` to false so the caller can fall back to its old CSS look — also
 * when the image failed before hydration (the ref sees `complete && !naturalWidth`).
 */
export function useArtOk() {
  const [ok, setOk] = useState(true);
  const fail = useCallback(() => setOk(false), []);
  const ref = useCallback(
    (img: HTMLImageElement | null) => {
      if (img && img.complete && img.naturalWidth === 0) fail();
    },
    [fail],
  );
  return { ok, imgProps: { ref, onError: fail } } as const;
}
