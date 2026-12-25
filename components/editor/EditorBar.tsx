'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const PAGES = [
  { href: '/slideEditor', name: 'Slide editor' },
  { href: '/lessonReview', name: 'Lesson review' },
  { href: '/textIngest', name: 'Add to knowledge base', also: '/imageIngest' },
  { href: '/studyResults', name: 'Studies' },
];

/** The dark bar on the password-protected pages: where you are, the others, "Unlocked as Kai · Lock" */
export default function EditorBar() {
  const [name, setName] = useState<string | null>(null);
  const path = usePathname();

  useEffect(() => {
    const m = document.cookie.match(/(?:^|;\s*)editor_name=([^;]*)/);
    setName(m ? decodeURIComponent(m[1]) : null);
  }, []);

  const lock = async () => {
    await fetch('/api/editor/lock', { method: 'POST' });
    window.location.href = '/';
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 min-h-14 py-2 bg-[#0b1222] text-white text-sm print:hidden" data-editor-bar>
      <nav className="flex flex-wrap gap-1" aria-label="Editor pages">
        {PAGES.map((p) => {
          const here = path.startsWith(p.href) || (!!p.also && path.startsWith(p.also));
          return <Link key={p.href} href={p.href} aria-current={here ? 'page' : undefined} className={`h-9 px-3 rounded-md flex items-center font-semibold ${here ? 'bg-white text-slate-950' : 'hover:bg-white/15'}`}>{p.name}</Link>;
        })}
      </nav>
      <div className="flex items-center gap-3">
        {name && <span className="text-slate-200">Unlocked as <b className="text-white">{name}</b></span>}
        <button onClick={lock} className="h-9 px-3 rounded-md bg-white/10 hover:bg-white/20 font-semibold">Lock</button>
      </div>
    </div>
  );
}
