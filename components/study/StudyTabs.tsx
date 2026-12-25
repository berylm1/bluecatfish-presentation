import Link from 'next/link';
import { segment, segments } from '@/components/editor/ui';

/**
 * Which study, at the top of each one's results (and the editor's More menu lists the same two):
 *   adaptive    static vs adaptive, the main study (study 1: /study, results /studyResults)
 *   classmates  with or without the AI classmates (study 2: /study2, results /studyResults/classmates)
 */
export const STUDIES = [
  // (the main study first)
  { id: 'adaptive', name: 'Static vs adaptive', href: '/studyResults', status: 'The main study' },
  { id: 'classmates', name: 'Classmates study', href: '/studyResults/classmates', status: 'With or without the AI classmates' },
] as const;

export default function StudyTabs({ current }: { current: (typeof STUDIES)[number]['id'] }) {
  return (
    <nav aria-label="Studies" className={`${segments} print:hidden`}>
      {STUDIES.map((s) => <Link key={s.id} href={s.href} title={s.status} aria-current={s.id === current ? 'page' : undefined} className={segment(s.id === current)}>{s.name}</Link>)}
    </nav>
  );
}
