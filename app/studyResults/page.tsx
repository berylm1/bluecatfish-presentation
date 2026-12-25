/**
 * /studyResults: static vs adaptive, the main study (study 1; editors only: lib/editorAuth.ts): its
 * results (components/study/StudyResultsView), then how the two groups differ, then its pilot report. People take it at /study.
 */

import { GROUP_COLORS } from '@/components/study/groupColors';
import StudyResultsView from '@/components/study/StudyResultsView';

/** What each group gets ('Same': as in the other group) */
const FEATURES: { what: string; static: string; adaptive: string }[] = [
  { what: 'Slides, the professor’s narration, pictures, laser marks', static: 'Same', adaptive: 'Same' },
  { what: 'Pause, Repeat, previous and next slide', static: '✓', adaptive: '✓' },
  { what: 'Hands-on activities', static: 'Their own right and wrong; no hints, help or praise', adaptive: 'As in the lesson: hints, the professor steps in, Finn has a go' },
  { what: '“How did that section go?”', static: 'Asked, nothing follows (for the results)', adaptive: 'Asked, the lesson responds' },
  { what: 'Confusion meter', static: 'Records only (for the results)', adaptive: 'Records and responds' },
  { what: 'Asking the professor (Talk, typing, said commands)', static: '–', adaptive: '✓ answered from the lesson’s own words' },
  { what: '“I’m lost”, “simpler please”, helper slides, plain words', static: '–', adaptive: '✓' },
  { what: 'The classmates (Maya, Finn, Leo)', static: '–', adaptive: '✓' },
  { what: 'Camera (raise a hand, a puzzled look)', static: '–', adaptive: '✓ (if they allowed it)' },
  { what: 'The ending', static: 'What was covered', adaptive: 'Personal: their name, what they did, the hardest part' },
  { what: '“Here’s what you can do” page', static: 'Its own, shorter list', adaptive: 'The full list' },
];

/** Keeping it fair: the extras re-explain the same lesson, and are counted */
const FAIR: { title: string; text: string }[] = [
  { title: 'The extras only re-explain', text: 'In this study the professor answers from the lesson’s own words (not the whole knowledge base), so the adaptive group isn’t taught anything the static group wasn’t.' },
  { title: 'Quiz 2 tests the base lesson', text: '“Check the quizzes” under Get ready reads it against the base slides only. “Check the extras”, beside it, does the classmates’ answers and the helper slides.' },
  { title: 'Each person’s extras are counted', text: 'Questions asked, classmate turns, helper slides and minutes in the lesson are in the spreadsheet.' },
];

const card = 'rounded-xl bg-white border border-slate-300 p-5';

/** What isn't there is quiet; what's the same says so once */
const cell = (t: string) => (t === '–' ? <span className="text-slate-600">Not there</span> : t === '✓' ? 'Yes' : t.replace(/^✓ /, 'Yes: ').replace(/^Yes: \((.*)\)$/, 'Yes, $1'));

export default function StudyResults() {
  return (
    <StudyResultsView which={1}>
      <section className={card}>
        <h2 className="text-lg font-bold">How the two groups differ</h2>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left border-b border-slate-300">
              <th className="font-semibold pb-2 pr-6 w-[36%]">Part of the lesson</th>
              {[['Static', GROUP_COLORS[0]], ['Adaptive', GROUP_COLORS[1]]].map(([n, c]) => <th key={n} className="font-bold pb-2 pr-6 text-base"><span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ background: c }} />{n}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {FEATURES.map((f) => (
              <tr key={f.what} className="border-b border-slate-200 align-top">
                <td className="py-2.5 pr-6 font-semibold">{f.what}</td>
                {f.static === f.adaptive ? <td colSpan={2} className="py-2.5 text-slate-700">The same in both</td> : <><td className="py-2.5 pr-6">{cell(f.static)}</td><td className="py-2.5">{cell(f.adaptive)}</td></>}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold">Keeping it fair</h2>
        <ol className="mt-3 grid md:grid-cols-3 gap-5">
          {FAIR.map((f) => <li key={f.title} className="text-sm leading-relaxed"><h3 className="font-bold">{f.title}</h3><p className="mt-1 text-slate-700">{f.text}</p></li>)}
        </ol>
      </section>
    </StudyResultsView>
  );
}
