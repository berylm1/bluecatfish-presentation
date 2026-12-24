'use client';

import { useState, useEffect } from 'react';

// The slide as big as fits with the header and the controls under it (was 80% of the screen height,
// so on a 1366×768 laptop the controls pushed the top of the slide off the screen)
/** Whether a CSS media query matches, kept up to date (false until mounted). */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(query);
    const update = () => setOn(m.matches);
    update();
    m.addEventListener('change', update);
    return () => m.removeEventListener('change', update);
  }, [query]);
  return on;
}
