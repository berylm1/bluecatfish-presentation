import type { ReactNode } from 'react';
import Icon, { type IconName } from '@/components/Icon';

// A card in the side panel. Its heading's colour says what it's about: teal is what's on the slide, sand is what the
// professor says. (Was: everything in the panel white on white, with nothing to tell one part from the next.)
const TONE = {
  shows: 'bg-[#d5e6ef] text-[#134e5e]',
  says: 'bg-[#f5e6cc] text-[#6b3f0b]',
};

export default function Card({ tone, icon, title, children, ...rest }: { tone: keyof typeof TONE; icon: IconName; title: ReactNode; children: ReactNode; 'data-card'?: string; 'data-help'?: string }) {
  return (
    <section className="rounded-xl bg-white border border-slate-300 overflow-hidden shadow-sm" {...rest}>
      <h3 className={`flex items-center gap-2 px-3.5 h-10 text-sm font-bold ${TONE[tone]}`}><Icon name={icon} size={16} /> {title}</h3>
      <div className="p-3.5 flex flex-col gap-3.5">{children}</div>
    </section>
  );
}
