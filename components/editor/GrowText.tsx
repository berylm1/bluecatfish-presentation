'use client';

import { useLayoutEffect, useRef } from 'react';
import { input } from './ui';

/**
 * A text box as tall as what's in it, and a line or two more, so nothing typed is hidden behind a scrollbar. In a panel
 * part (a flex column) it also takes its share of the room that's left; the panel scrolls once there's none.
 */
export default function GrowText({ value, minRows = 3, fill = true, className = '', ...rest }: {
  value: string;
  /** Never shorter than this many lines */
  minRows?: number;
  /** Takes a share of the panel's leftover room */
  fill?: boolean;
} & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'rows'>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = 0;
    const fit = () => {
      width = el.clientWidth;
      const line = parseFloat(getComputedStyle(el).lineHeight) || 20;
      // (measured with no height of its own: scrollHeight is then the words')
      el.style.minHeight = '0'; el.style.height = '0'; el.style.flex = 'none';
      const words = el.scrollHeight;
      el.style.height = ''; el.style.flex = '';
      el.style.minHeight = `${Math.ceil(Math.max(words + line, line * minRows + 14))}px`;
    };
    fit();
    // (a wider or narrower panel wraps the words differently)
    const ro = new ResizeObserver(() => { if (el.clientWidth !== width) fit(); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, minRows]);
  return <textarea ref={ref} value={value} className={`${input} resize-none leading-relaxed ${fill ? 'flex-1' : ''} ${className}`} {...rest} />;
}
