'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon, { type IconName } from '@/components/Icon';
import { STUDY_OPEN } from '@/lib/settings';
import SlideCanvas from '@/components/canvas/SlideCanvas';
import type { Slide } from '@/lib/canvas/types';
import { setUiText, t, type UiString } from '@/lib/uiText';

// The two versions of the lesson (STUDY_OPEN off: Start offers them; nothing is saved to the study)
const VERSIONS: { mode: '' | 'static'; name: UiString; line: UiString; has: { icon: IconName; text: UiString }[] }[] = [
  {
    mode: '', name: 'Adaptive', line: 'The lesson notices you and answers back.',
    has: [{ icon: 'microphone', text: 'Ask the professor anything' }, { icon: 'classmates', text: 'Classmates Maya, Finn and Leo' }, { icon: 'simpler', text: 'Simpler words, another way to see it' }],
  },
  {
    mode: 'static', name: 'Static', line: 'The same slides, narrated start to finish.',
    has: [{ icon: 'speaker', text: 'The professor reads each slide' }, { icon: 'hands-on-activity', text: 'The same hands-on activities' }, { icon: 'pause', text: 'Pause, back and next, like a video' }],
  },
];

// A lesson's start page (/start?lesson=<id>; no lesson: Blue Catfish): its cover (lib/canvas/cover.ts, made in the
// editor), then Start. Reached from its card on the Presentations page (app/page.tsx). (Was the home page itself,
// with the blue catfish lesson's name and picture written into it.)
export default function Start() {
  const router = useRouter();
  // (STUDY_OPEN off) Start pressed: adaptive or static; adaptive: the camera, then the microphone, then the lesson
  const [step, setStep] = useState<'start' | 'choose' | 'camera' | 'mic'>('start');
  const [camera, setCamera] = useState(false);
  const [asking, setAsking] = useState(false);   // the browser's permission prompt is up
  // The browser's prompt for the camera or the microphone (what's allowed is remembered for the lesson); no or an error: fine,
  // the lesson goes on without it. Nothing is kept: the stream stops at once
  const allow = async (kind: 'video' | 'audio'): Promise<boolean> => {
    setAsking(true);
    try {
      const s = await navigator.mediaDevices.getUserMedia(kind === 'video' ? { video: true } : { audio: true });
      s.getTracks().forEach((t) => t.stop());
      return true;
    } catch {
      return false;
    } finally {
      setAsking(false);
    }
  };
  // Another lesson than the blue catfish one: /?lesson=<its id> (its name, its line and its teacher come from its
  // profile, /api/deck/info; the blue catfish lesson's page is as it always was)
  const [lesson, setLesson] = useState<string | null>(null);
  const [info, setInfo] = useState<{ title: string; pitch: string; about: string; teacher: string; picture: string; cover?: Slide } | null>(null);
  const [missing, setMissing] = useState(false);   // (no such lesson, or one that isn't open to learners yet)
  const [failed, setFailed] = useState(false);     // (couldn't ask: the cover's place shows the lesson's name instead)
  // (this lesson's words, every time: not the last lesson's, while this one's are on their way)
  setUiText((info as { ui?: Parameters<typeof setUiText>[0] } | null)?.ui ?? null);
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('lesson');
    const id = raw && /^[a-z0-9][a-z0-9-]{0,60}$/.test(raw) ? raw : 'blue-catfish';
    if (id !== 'blue-catfish') setLesson(id);   // (Blue Catfish: the lesson's page with no ?lesson, as it always was)
    fetch(`/api/deck/info?lesson=${encodeURIComponent(id)}`).then((r) => { if (r.status === 404) setMissing(true); else if (!r.ok) setFailed(true); return r.ok ? r.json() : null; })
      .then((d) => { if (d?.title) { setInfo(d); document.title = d.title; } }).catch(() => setFailed(true));
  }, []);
  /** The lesson's page, for this lesson and these choices */
  const lessonUrl = (o: { mode?: string; camera?: boolean } = {}) => {
    const q = new URLSearchParams();
    if (lesson) q.set('lesson', lesson);
    if (o.mode) q.set('mode', o.mode);
    if (o.camera) q.set('camera', '1');
    const s = q.toString();
    return s ? `/presentation?${s}` : '/presentation';
  };
  const go = (cam: boolean) => router.push(lessonUrl({ camera: cam }));
  return (
    <main className="min-h-screen flex flex-col bg-gradient-to-br from-sky-950 via-slate-900 to-cyan-950 text-white">
      <nav className="px-5 pt-4">
        <Link href="/" className="text-sm text-slate-300 hover:text-white">← {t('All presentations')}</Link>
      </nav>
      <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="max-w-[1100px] text-center flex flex-col items-center">
          {/* The lesson's cover: what it's about, as made in the editor */}
          {missing ? (
            <div className="mb-10" data-home-title>
              <h1 className="text-4xl md:text-6xl font-bold mb-4">{t('This lesson isn’t open yet')}</h1>
              <p className="text-lg text-slate-300">{t('It may not be published yet. Check the link with your teacher.')}</p>
            </div>
          ) : info?.cover ? (
            <div className="mb-8 rounded-2xl overflow-hidden ring-1 ring-white/15 shadow-[0_24px_80px_rgba(8,47,73,0.6)] animate-[pop-in_400ms_ease-out_both]" data-cover>
              <SlideCanvas slide={info.cover} width="min(92vw, 1040px, calc(64vh * 16 / 9))" shadow={false} />
            </div>
          ) : failed ? (
            <h1 className="text-5xl md:text-7xl font-bold mb-10" data-home-title>{lesson ? 'A lesson' : 'Meet the Blue Catfish'}</h1>
          ) : (
            <div className="mb-8 rounded-2xl bg-white/5 animate-pulse aspect-video" style={{ width: 'min(92vw, 1040px, calc(64vh * 16 / 9))' }} aria-label="Loading" />
          )}
          {missing ? null : STUDY_OPEN ? (
            <>
              {/* The main study, static vs adaptive (in person: app/study, consent first) */}
              <Link
                href="/study"
                className="inline-block px-10 py-5 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-900 text-2xl font-bold shadow-[0_10px_40px_rgba(34,211,238,0.35)] transition-colors"
              >
                ▶ Start the lesson
              </Link>
              {/* The lesson on its own, outside the study (nothing saved to the study) */}
              <Link href={lessonUrl()} className="mt-6 text-sm text-slate-400 hover:text-white underline">
                Just the lesson (not the study)
              </Link>
            </>
          ) : step === 'start' ? (
            <button
              onClick={() => setStep('choose')}
              className="inline-block px-10 py-5 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-900 text-2xl font-bold shadow-[0_10px_40px_rgba(34,211,238,0.35)] transition-colors"
            >
              ▶ {t('Start the lesson')}
            </button>
          ) : step === 'camera' ? (
            // Adaptive: the camera, yes or no (was the study's camera check)
            <div className="w-full max-w-md animate-[pop-in_300ms_ease-out_both]" data-setup="camera">
              <div className="text-4xl text-cyan-300 mb-3"><Icon name="camera" /></div>
              <h2 className="text-2xl font-bold">{t('Do you want the camera on?')}</h2>
              <p className="mt-2 text-slate-300">{t('Raise your hand to ask a question, and the professor notices if you look puzzled. Nothing is recorded, and it stays on this device.')}</p>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <button disabled={asking} onClick={async () => { setCamera(await allow('video')); setStep('mic'); }}
                  className="py-4 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-900 text-xl font-bold disabled:opacity-60">{asking ? t('Allow it above…') : t('Yes')}</button>
                <button disabled={asking} onClick={() => { setCamera(false); setStep('mic'); }}
                  className="py-4 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-xl font-bold disabled:opacity-60">{t('No')}</button>
              </div>
              <p className="mt-4 text-sm text-slate-400">{t('You can always turn it off later, in Options.')}</p>
            </div>
          ) : step === 'mic' ? (
            // Adaptive: the microphone (its prompt comes now, not the first time they hold Ask)
            <div className="w-full max-w-md animate-[pop-in_300ms_ease-out_both]" data-setup="mic">
              <div className="text-4xl text-cyan-300 mb-3"><Icon name="microphone" /></div>
              <h2 className="text-2xl font-bold">{t('Turn on the microphone')}</h2>
              <p className="mt-2 text-slate-300">{t('Then you can hold Ask and say your question out loud.')}</p>
              <button disabled={asking} onClick={async () => { await allow('audio'); go(camera); }}
                className="mt-6 w-full py-4 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-900 text-xl font-bold disabled:opacity-60">
                <Icon name="microphone" /> {asking ? t('Allow it above…') : t('Activate mic')}
              </button>
              <button disabled={asking} onClick={() => go(camera)}
                className="mt-3 w-full py-4 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-xl font-bold disabled:opacity-60">{t('Skip')}</button>
              <p className="mt-4 text-sm text-slate-400">{t('That’s fine too: you can type your questions, or turn the mic on later.')}</p>
            </div>
          ) : (
            // The study's two versions, to try either (was: Start went to the study, consent first)
            <div className="w-full max-w-2xl animate-[pop-in_300ms_ease-out_both]" data-version-choice>
              <p className="text-xs uppercase tracking-[0.25em] text-cyan-300/80 mb-4">{t('Pick a version')}</p>
              <div className="grid sm:grid-cols-2 gap-4 text-left">
                {VERSIONS.map((v) => (
                  // (adaptive: the camera and microphone first)
                  <Link key={v.name} href={lessonUrl({ mode: v.mode })} onClick={(e) => { if (v.name === 'Adaptive') { e.preventDefault(); setStep('camera'); } }}
                    className="group rounded-2xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] hover:border-cyan-300/50 p-5 transition-colors flex flex-col">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-2xl font-bold">{t(v.name)}</span>
                      <span className="text-cyan-300/70 group-hover:text-cyan-200 text-sm transition-colors">{t('Start →')}</span>
                    </span>
                    <span className="mt-1 text-sm text-slate-300">{t(v.line)}</span>
                    <ul className="mt-4 flex flex-col gap-2 text-sm text-slate-400">
                      {v.has.map((h) => (
                        <li key={h.text} className="flex items-center gap-2.5"><span className="text-cyan-300/80"><Icon name={h.icon} /></span>{t(h.text)}</li>
                      ))}
                    </ul>
                  </Link>
                ))}
              </div>
              <button onClick={() => setStep('start')} className="mt-5 text-sm text-slate-400 hover:text-white underline">{t('Back')}</button>
            </div>
          )}
          {/* The classic version, hidden for now (the study's lesson is the canvas one):
          <Link href="/presentationv2" className="mt-6 text-sm text-slate-400 hover:text-white underline">
            Classic version (full AI lesson)
          </Link> */}
        </div>
      </div>
      {/* For the editors (Kai, Beryl, Dr. Cao): the editor asks for the password (lib/editorAuth.ts), and
          has Lesson review in its top bar. Was: big "Lesson Review" and "Slide Editor" buttons learners saw first */}
      <footer className="pb-5 flex items-center justify-center gap-4 text-xs">
        <Link href={`/slideEditor?lesson=${encodeURIComponent(lesson ?? 'blue-catfish')}`} className="text-slate-400 hover:text-white underline">Admin</Link>
      </footer>
    </main>
  );
}
