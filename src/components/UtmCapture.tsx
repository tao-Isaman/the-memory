'use client';

import { useEffect } from 'react';
import { captureFirstTouchUtm } from '@/lib/utm';

/**
 * Records the first-touch UTM tags from the landing URL into localStorage, once, so they
 * can ride along when the user later creates + pays for a memory (campaign attribution,
 * Option B). Renders nothing; a no-op when there are no UTM params or localStorage is
 * unavailable. Mounted once in the locale layout.
 */
export default function UtmCapture() {
  useEffect(() => {
    captureFirstTouchUtm(window.location.search);
  }, []);
  return null;
}
