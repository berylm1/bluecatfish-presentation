'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CHRISTMAS, STUDY_OPEN } from '@/lib/settings';

/*
 * The Christmas look: light snow (white dots) and a few presents in the snow at the bottom left and right.
 *   Off for everyone: CHRISTMAS = false in lib/settings.ts.
 *   Off for one person: the small snowflake button (remembered in their browser).
 * Only on the pages around a lesson, never in one: nothing should move beside what's being taught, and the study's
 * lesson stays as it was. Nothing here can be clicked but the button, a screen reader skips it, and someone whose
 * device asks for less motion gets the presents without the falling snow.
 */
const PAGES = ['/', '/start', '/unlock'];
const KEY = 'christmas';

// 48 flakes, the same every time (so the page made on the server and the one in the browser agree)
let seed = 20261224;
const next = () => { seed = (seed * 48271) % 2147483647; return (seed % 1000) / 1000; };
const FLAKES = Array.from({ length: 48 }, (_, i) => {
  const r = [next(), next(), next(), next(), next(), next(), next()];
  const size = 3 + Math.round(r[1] * 5);
  const fall = 11 + r[2] * 12;
  return {
    left: `${(((i + r[3]) / 48) * 100).toFixed(2)}%`, width: size, height: size, opacity: Number((0.45 + r[4] * 0.4).toFixed(2)),
    animationDuration: `${fall.toFixed(1)}s`, animationDelay: `-${(r[5] * fall).toFixed(1)}s`,
    '--drift': `${Math.round((r[6] - 0.5) * 120)}px`,
  } as React.CSSProperties;
});

/** One present: its box, lid, ribbon and bow, standing on y = 100 */
function Present({ x, w, h, box, lid, ribbon }: { x: number; w: number; h: number; box: string; lid: string; ribbon: string }) {
  const y = 100 - h, m = x + w / 2;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="2" fill={box} />
      <rect x={m - w * 0.09} y={y} width={w * 0.18} height={h} fill={ribbon} />
      <rect x={x - 3} y={y - 8} width={w + 6} height="11" rx="2.5" fill={lid} />
      <rect x={m - w * 0.09} y={y - 8} width={w * 0.18} height="11" fill={ribbon} />
      <path d={`M${m} ${y - 8}c-4-13-19-13-17-4 1 5 10 5 17 4c7 1 16 1 17-4c2-9-13-9-17 4z`} fill={ribbon} />
      <circle cx={m} cy={y - 9} r="3.2" fill={lid} />
    </g>
  );
}

function Presents({ side }: { side: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 220 124" className={`absolute bottom-0 w-28 md:w-44 xl:w-56 h-auto ${side === 'left' ? 'left-0' : 'right-0 -scale-x-100'}`}>
      {/* (the snow behind them, the presents, then the snow they sit in) */}
      <path d="M0 124V78c22-12 46-10 66 0s44 8 70 14 54 14 84 32z" fill="#dbeafe" opacity="0.85" />
      {side === 'left' ? (
        <>
          <Present x={14} w={52} h={50} box="#dc2626" lid="#b91c1c" ribbon="#fde68a" />
          <Present x={76} w={38} h={32} box="#0f766e" lid="#115e59" ribbon="#fecaca" />
        </>
      ) : (
        <>
          <Present x={16} w={42} h={38} box="#15803d" lid="#166534" ribbon="#fecaca" />
          <Present x={66} w={50} h={46} box="#0284c7" lid="#0369a1" ribbon="#ffffff" />
        </>
      )}
      <path d="M0 124V98c18-7 34 1 52-1s34-6 54 1 40 3 60 9 36 9 54 17z" fill="#ffffff" />
    </svg>
  );
}

export default function Christmas() {
  const path = usePathname();
  const [on, setOn] = useState(true);
  useEffect(() => { try { if (localStorage.getItem(KEY) === 'off') setOn(false); } catch { /* private mode: on */ } }, []);
  if (!CHRISTMAS || !PAGES.includes(path) || (STUDY_OPEN && path === '/start')) return null;
  const toggle = () => { try { localStorage.setItem(KEY, on ? 'off' : 'on'); } catch { /* fine */ } setOn(!on); };
  return (
    <>
      {on && (
        <>
          <div className="fixed inset-0 z-30 overflow-hidden pointer-events-none motion-reduce:hidden" aria-hidden data-christmas>
            {FLAKES.map((style, i) => <span key={i} className="snowflake" style={style} />)}
          </div>
          {/* (a phone: at the end of the page, not over what's being read; wider: always in the corners) */}
          <div className="relative md:fixed md:inset-x-0 md:bottom-0 h-0 z-20 pointer-events-none" aria-hidden data-presents>
            <Presents side="left" />
            <Presents side="right" />
          </div>
        </>
      )}
      <button onClick={toggle} aria-pressed={on} title={on ? 'Turn the snow off' : 'Turn the snow on'} aria-label={on ? 'Turn the snow off' : 'Turn the snow on'} data-christmas-toggle
        className="fixed top-3 right-3 z-40 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
          <path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M3.2 10.7l3.4-.9-.9-3.4M20.8 13.3l-3.4.9.9 3.4M20.8 10.7l-3.4-.9.9-3.4M3.2 13.3l3.4.9-.9 3.4" />
          {!on && <path d="M4 20L20 4" strokeWidth="2.4" />}
        </svg>
      </button>
    </>
  );
}
