'use client';

import { createContext, memo, useContext, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Slide, SlideElement, TextElement, TextStyle } from '@/lib/canvas/types';
import { ChartView, DiagramView } from './Visuals';
import ActivityView, { type ActivityHints, type ActivityMistake, type FinnEvent, type FinnMove } from './Activity';
import { planMorph, sameBase, type MorphPlan } from '@/lib/canvas/morph';
import { contentRect, pictureStyle } from '@/lib/canvas/laser';
import LaserTrace, { DOT, Tracer, type Tracing } from './LaserTrace';
import { typeset } from '@/lib/mathText';
import type { Pointer } from '@/lib/canvas/types';

// Font sizes are % of the slide height (container query units), so text keeps
// its size relative to the slide on any screen.
const STYLE_SIZE: Record<TextStyle, number> = { title: 7.5, body: 4.6, caption: 3.2, bigNumber: 14 };
const STYLE_WEIGHT: Record<TextStyle, number> = { title: 800, body: 500, caption: 500, bigNumber: 900 };
const MIN_SCALE = 0.5;   // text that doesn't fit shrinks, but never below half (was 60%: long text was still cut off at the box's edge)

/** "Easier reading" (the lesson's Options): the slide's words with more space between them, on a soft page */
const EasyRead = createContext(false);
const EASY = { letter: '0.05em', word: '0.16em', line: 1.45 };
const EASY_PAGE = '#fbf3e0';
/** A light, plain background (the ones Easier reading softens): not a picture, not a dark colour */
const isLight = (c: string) => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return false;
  const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1];
  return [0, 2, 4].every((i) => parseInt(h.slice(i, i + 2), 16) >= 200);
};

/** Text that wraps in its box and shrinks a little if it still overflows. */
function FitText({ el }: { el: TextElement }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [overflow, setOverflow] = useState(false);
  const easy = useContext(EasyRead) && el.style !== 'bigNumber';
  const [spaced, setSpaced] = useState(false);

  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const fit = () => {
      const space = (on: boolean) => {
        box.style.letterSpacing = on ? EASY.letter : 'normal';
        box.style.wordSpacing = on ? EASY.word : 'normal';
        box.style.lineHeight = String(on ? EASY.line : el.style === 'bigNumber' ? 1 : 1.25);
      };
      const shrink = () => {
        let s = 1;
        box.style.fontSize = `${STYLE_SIZE[el.style]}cqh`;
        while (s > MIN_SCALE && (box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1)) {
          s = Math.round((s - 0.05) * 100) / 100;
          box.style.fontSize = `${STYLE_SIZE[el.style] * s}cqh`;
        }
        return s;
      };
      space(false);
      let s = shrink();
      // (spaced out only where the words stay about as big: small words with wide gaps aren't easier to read)
      let roomy = false;
      if (easy) {
        const usual = s;
        space(true);
        s = shrink();
        roomy = s >= usual * 0.85;
        if (!roomy) { space(false); s = shrink(); }
      }
      setSpaced(roomy);
      setScale(s);
      setOverflow(box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [el.text, el.style, el.w, el.h, el.bold, easy]);

  const justify = el.align === 'center' ? 'center' : el.align === 'right' ? 'flex-end' : 'flex-start';
  return (
    <div
      ref={ref}
      data-fit-scale={scale}
      data-fit-overflow={overflow || undefined}
      style={{
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: justify,
        textAlign: el.align ?? 'left',
        fontSize: `${STYLE_SIZE[el.style] * scale}cqh`,
        fontWeight: el.bold ? Math.max(700, STYLE_WEIGHT[el.style]) : STYLE_WEIGHT[el.style],
        lineHeight: spaced ? EASY.line : el.style === 'bigNumber' ? 1 : 1.25,
        letterSpacing: spaced ? EASY.letter : 'normal',
        wordSpacing: spaced ? EASY.word : 'normal',
        color: el.color ?? '#0f172a',
        overflowWrap: 'break-word',
        whiteSpace: 'pre-wrap',
      }}
    >
      {typeset(el.text)}
    </div>
  );
}

/**
 * The laser dot: a red point with a glow and a soft pulse. It glides from mark
 * to mark on the same element. For a picture, the mark is placed on the
 * picture itself (letterboxing taken into account).
 */
function LaserDot({ el, p, imgRef, follow }: { el: SlideElement; p: Pointer; imgRef: React.RefObject<HTMLImageElement | null>; follow?: 'move' | 'still' }) {
  const since = useRef(0);
  const [, rerender] = useState(0);
  const img = imgRef.current;
  const box = img?.parentElement?.getBoundingClientRect();
  const r = el.type === 'image' && img && box
    ? contentRect(box.width, box.height, img.naturalWidth, img.naturalHeight, el.fit ?? 'contain', el.focus, el.zoom)
    : { x: 0, y: 0, w: 100, h: 100 };
  useLayoutEffect(() => { if (el.type === 'image' && img && !img.complete) img.addEventListener('load', () => rerender((n) => n + 1), { once: true }); }, [el.type, img]);
  if (follow && p.path && p.path.length > 1) {
    // a line drawn in the editor: along it once, at a pace that suits its length
    const pts = p.path.map((q) => ({ x: r.x + (q.x / 100) * r.w, y: r.y + (q.y / 100) * r.h }));
    const length = pts.slice(1).reduce((n, q, i) => n + Math.hypot(q.x - pts[i].x, q.y - pts[i].y), 0);
    const seconds = Math.min(3.5, Math.max(1.2, length / 45));
    return (
      <Tracer key={p.word} word={p.word} still={follow === 'still'} legs={() => [{ t0: 0, t1: seconds, pts, draw: true }]}
        clock={() => { since.current ||= performance.now(); return { t: (performance.now() - since.current) / 1000, duration: 10 }; }} />
    );
  }
  return (
    <span
      data-laser={p.word}
      aria-hidden
      style={{
        position: 'absolute', zIndex: 5, pointerEvents: 'none',
        left: `${r.x + (p.x / 100) * r.w}%`, top: `${r.y + (p.y / 100) * r.h}%`,
        width: '3cqh', height: '3cqh', marginLeft: '-1.5cqh', marginTop: '-1.5cqh', borderRadius: '50%',
        ...DOT,
        transition: 'left 450ms cubic-bezier(0.65,0,0.35,1), top 450ms cubic-bezier(0.65,0,0.35,1)',
        animation: 'laser-pulse 1.1s ease-in-out infinite',
      }}
    />
  );
}

function ElementView({ el, active, laser, tracing, follow, dim = 1, interactive = false, onActivityDone, activityHint, solvedActivities, revealedActivities, settledActivities, activitySounds, onActivityMistake, finnMoves, onFinn, activityGuides, yourTurn, hints }: {
  el: SlideElement; active: boolean; laser?: Pointer | null; dim?: number; interactive?: boolean; onActivityDone?: (id: string, shown?: boolean) => void; activityHint?: number;
  solvedActivities?: ReadonlySet<string>; settledActivities?: ReadonlySet<string>; activitySounds?: boolean;
  /** Skipped boxes: drawn again, solved (the answers shown) */
  revealedActivities?: ReadonlySet<string>;
  onActivityMistake?: (elementId: string, m: ActivityMistake) => void;
  finnMoves?: Record<string, FinnMove>; onFinn?: (elementId: string, e: FinnEvent) => void; activityGuides?: Record<string, string>;
  /** The hands-on box whose turn it is (the professor has said what to do) */
  yourTurn?: string | null;
  hints?: ActivityHints;
  tracing?: Tracing | null;
  follow?: 'move' | 'still';
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const decorative = el.type === 'image' && el.silent && !el.alt;
  // Spotlight: the other boxes that speak step back a little while one is said. Not a silent box (a title, a
  // picture with nothing said about it): it never gets a turn, so it looked faded for no reason
  // (was: everything but the box being said, and background pictures)
  const faded = !active && !decorative && !el.silent && dim < 1;
  const style: CSSProperties = {
    position: 'absolute',
    left: `${el.x}%`,
    top: `${el.y}%`,
    width: `${el.w}%`,
    height: `${el.h}%`,
    zIndex: el.z ?? (decorative ? 0 : 1),
    borderRadius: '1.2cqh',
    padding: el.type === 'text' ? '0.8cqh 1cqw' : el.type === 'activity' ? '1cqh' : 0,
    transition: 'box-shadow 300ms ease, background-color 300ms ease, transform 300ms ease, opacity 450ms ease, filter 450ms ease',
    opacity: faded ? dim : 1,
    filter: faded ? 'saturate(0.8)' : 'none',
    // The element being spoken: a soft glow, nothing that moves the layout
    boxShadow: active ? '0 0 0 0.35cqh rgba(34, 211, 238, 0.85), 0 0 3cqh rgba(34, 211, 238, 0.45)' : 'none',
    backgroundColor: active && el.type === 'text' ? 'rgba(34, 211, 238, 0.10)' : 'transparent',
    transform: active ? 'scale(1.015)' : 'none',
  };
  return (
    <div style={style} data-element-id={el.id} data-active={active || undefined}>
      {el.type === 'text' ? (
        <FitText el={el} />
      ) : el.type === 'chart' ? (
        <ChartView el={el} />
      ) : el.type === 'diagram' ? (
        <DiagramView el={el} active={active} />
      ) : el.type === 'activity' ? (
        // a fresh start whenever the box itself changes (the editor)
        <ActivityView key={JSON.stringify([el.kind, el.items, el.groups, el.slider, el.src, !!revealedActivities?.has(el.id)])} el={el} interactive={interactive} onDone={(shown) => onActivityDone?.(el.id, shown)} hintNonce={activityHint}
          solved={solvedActivities?.has(el.id)} quiet={settledActivities?.has(el.id)} sounds={activitySounds}
          onMistake={(m) => onActivityMistake?.(el.id, m)}
          finnMove={finnMoves?.[el.id] ?? null} onFinn={(e) => onFinn?.(el.id, e)} guide={activityGuides?.[el.id]} turn={yourTurn === el.id}
          ladder={hints?.on} onNow={(now) => hints?.onNow(el.id, now)} onGot={(item) => hints?.onGot(el.id, item)} />
      ) : (
        // (its own clipping box: a picture zoomed in on a part stays inside its place)
        <span style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 'inherit', display: 'block' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={el.src}
            alt={decorative ? '' : el.alt ?? ''}
            aria-hidden={decorative || undefined}
            draggable={false}
            style={{ width: '100%', height: '100%', ...pictureStyle(el), borderRadius: 'inherit', pointerEvents: 'none' }}
          />
        </span>
      )}
      {el.type === 'image' && el.caption?.trim() && !el.captionOff && <Caption text={el.caption.trim()} />}
      {el.type === 'image' && el.credit && (
        <span data-credit title={el.credit} style={{ position: 'absolute', right: '0.6cqh', top: '0.6cqh', zIndex: 4, maxWidth: '92%', padding: '0.2cqh 0.8cqh', borderRadius: '0.7cqh',
          background: 'rgba(8, 20, 35, 0.6)', color: 'rgba(255,255,255,0.92)', fontSize: '1.5cqh', lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', pointerEvents: 'none' }}>
          {el.credit}
        </span>
      )}
      {laser && <LaserDot key={follow && laser.path ? laser.word : 'dot'} el={el} p={laser} imgRef={imgRef} follow={follow} />}
      {!laser && tracing && <LaserTrace el={el} tracing={tracing} />}
    </div>
  );
}

/** A picture's caption: a small dark strip along the bottom of its box, readable on any picture or background. */
export function Caption({ text }: { text: string }) {
  return (
    <span data-caption style={{
      position: 'absolute', left: '3%', right: '3%', bottom: '1cqh', margin: '0 auto', width: 'fit-content', zIndex: 4,
      padding: '0.5cqh 1.4cqh', borderRadius: '0.9cqh', background: 'rgba(8, 20, 35, 0.72)', color: '#fff',
      fontSize: '2.3cqh', lineHeight: 1.25, textAlign: 'center', pointerEvents: 'none',
      overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
    }}>{text}</span>
  );
}

/* ------------------------------------------------------------- morphing */

const MORPH_MS = 900;
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';

const box = (e: SlideElement): CSSProperties => ({ left: `${e.x}%`, top: `${e.y}%`, width: `${e.w}%`, height: `${e.h}%` });

/** Hands-on boxes already done, for the morph's copies of them (so a finished box doesn't flash back unfinished) */
const Solved = createContext<ReadonlySet<string> | undefined>(undefined);

/** An element's content, without its box (the morph moves the box). */
function Content({ el }: { el: SlideElement }) {
  const solved = useContext(Solved);
  if (el.type === 'text') {
    return <div style={{ position: 'absolute', inset: 0, padding: '0.8cqh 1cqw' }}><FitText el={el} /></div>;
  }
  if (el.type === 'chart') return <ChartView el={el} />;
  if (el.type === 'diagram') return <DiagramView el={el} />;
  if (el.type === 'activity') return <ActivityView el={el} interactive={false} solved={solved?.has(el.id)} />;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 'inherit', display: 'block' }}>
        <img src={el.src} alt="" draggable={false}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', ...pictureStyle(el), borderRadius: 'inherit', pointerEvents: 'none' }} />
      </span>
      {/* the caption goes along with its picture (was: gone during the morph, then back) */}
      {el.caption?.trim() && !el.captionOff && <Caption text={el.caption.trim()} />}
    </>
  );
}

/**
 * Text during a morph, laid out once at its own box's size (in slide units)
 * and pinned to the moving box's corner: the words don't re-wrap or shrink
 * every frame while the box changes size, they just fade.
 */
function FrozenText({ el }: { el: TextElement }) {
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: `${el.w}cqw`, height: `${el.h}cqh`, padding: '0.8cqh 1cqw' }}>
      <FitText el={el} />
    </div>
  );
}

const sameBox = (a: SlideElement, b: SlideElement) => Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5;

const sameContent = (a: SlideElement, b: SlideElement) =>
  a.type === 'text' && b.type === 'text' ? a.text === b.text && a.style === b.style
    : a.type === 'image' && b.type === 'image' ? a.src === b.src : false;

/**
 * The slide turning into another: paired elements glide and resize from
 * their old place to their new one while the old content dissolves into the
 * new (pictures through a soft blur, text by cross-fading); unpaired ones
 * fade out (old) or in (new, a moment later). `on` flips false → true one
 * frame after mounting, which starts the CSS transitions.
 */
function MorphLayer({ plan, on }: { plan: MorphPlan; on: boolean }) {
  const move = `left ${MORPH_MS}ms ${EASE}, top ${MORPH_MS}ms ${EASE}, width ${MORPH_MS}ms ${EASE}, height ${MORPH_MS}ms ${EASE}`;
  const fade = (ms: number, delay = 0) => `opacity ${ms}ms ease ${delay}ms, filter ${ms}ms ease ${delay}ms, transform ${ms}ms ${EASE} ${delay}ms`;
  return (
    <>
      {plan.leaving.map((a) => (
        <div key={`out-${a.id}`} style={{ position: 'absolute', ...box(a), zIndex: a.z ?? 1, borderRadius: '1.2cqh',
          opacity: on ? 0 : 1, transform: on ? 'scale(0.92)' : 'none', filter: on ? 'blur(4px)' : 'none', transition: fade(MORPH_MS * 0.5) }}>
          <Content el={a} />
        </div>
      ))}
      {plan.pairs.map(([a, b]) => {
        const isImage = a.type === 'image';
        if (a.type === 'text' && b.type === 'text' && !(sameContent(a, b) && sameBox(a, b))) {
          // was: both texts cross-faded across the whole move, re-wrapping as the box grew.
          // Now the old words fade out in the first part of the move and the new ones fade in as it lands, with no blank between.
          return (
            <div key={`pair-${a.id}-${b.id}`} data-morph-pair={`${a.id}>${b.id}`}
              style={{ position: 'absolute', ...box(on ? b : a), zIndex: (on ? b.z : a.z) ?? 1, borderRadius: '1.2cqh', transition: move }}>
              <div style={{ position: 'absolute', inset: 0, opacity: on ? 0 : 1, transition: `opacity ${MORPH_MS * 0.4}ms ease` }}>
                <FrozenText el={a} />
              </div>
              <div style={{ position: 'absolute', inset: 0, opacity: on ? 1 : 0,
                transition: `opacity ${MORPH_MS * 0.5}ms ease ${MORPH_MS * 0.35}ms` }}>
                <FrozenText el={b} />
              </div>
            </div>
          );
        }
        const same = sameContent(a, b);
        return (
          <div key={`pair-${a.id}-${b.id}`} data-morph-pair={`${a.id}>${b.id}`}
            style={{ position: 'absolute', ...box(on ? b : a), zIndex: (on ? b.z : a.z) ?? 1, borderRadius: '1.2cqh', transition: move }}>
            {same ? <Content el={b} /> : (
              <>
                <div style={{ position: 'absolute', inset: 0, transition: fade(MORPH_MS * 0.7),
                  opacity: on ? 0 : 1, filter: on && isImage ? 'blur(10px)' : 'none', transform: on && isImage ? 'scale(1.06)' : 'none' }}>
                  <Content el={a} />
                </div>
                <div style={{ position: 'absolute', inset: 0, transition: fade(MORPH_MS * 0.7, MORPH_MS * 0.3),
                  opacity: on ? 1 : 0, filter: !on && isImage ? 'blur(10px)' : 'none', transform: !on && isImage ? 'scale(0.94)' : 'none' }}>
                  <Content el={b} />
                </div>
              </>
            )}
          </div>
        );
      })}
      {plan.entering.map((b, i) => (
        <div key={`in-${b.id}`} style={{ position: 'absolute', ...box(b), zIndex: b.z ?? 1, borderRadius: '1.2cqh',
          opacity: on ? 1 : 0, transform: on ? 'none' : 'scale(0.92)', filter: on ? 'none' : 'blur(4px)',
          // one after another, as if drawn
          transition: fade(MORPH_MS * 0.6, MORPH_MS * 0.4 + Math.min(i, 4) * 120) }}>
          <Content el={b} />
        </div>
      ))}
    </>
  );
}

/**
 * When the slide changes to another version of itself (the helper, the
 * focused version, back again), runs the morph between them. Changes to a
 * different slide aren't morphed.
 */
function useMorph(slide: Slide, enabled: boolean) {
  const shown = useRef(slide);   // the slide last drawn (its latest content)
  const [morph, setMorph] = useState<{ plan: MorphPlan; on: boolean } | null>(null);
  // Just after a morph the slide's boxes are drawn again: no entrance animations then
  // (was: charts grew and boxes popped in again, as if the slide restarted)
  const [settling, setSettling] = useState(false);
  useLayoutEffect(() => {
    if (!settling) return;
    const t = setTimeout(() => setSettling(false), 800);
    return () => clearTimeout(t);
  }, [settling]);
  // Only a change of slide (id) starts a morph: the page re-renders all the
  // time, and restarting on every render would freeze the animation halfway
  useLayoutEffect(() => {
    const from = shown.current;
    if (!enabled || from.id === slide.id || !sameBase(from.id, slide.id)) { setMorph(null); return; }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setMorph(null); return; }
    setMorph({ plan: planMorph(from, slide), on: false });
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => { raf2 = requestAnimationFrame(() => setMorph((m) => m && { ...m, on: true })); });
    const done = setTimeout(() => { setMorph(null); setSettling(true); }, MORPH_MS + 150);
    return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); clearTimeout(done); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slide.id, enabled]);
  // After the effect above, so it still sees the previous slide when the id changes
  useLayoutEffect(() => { shown.current = slide; });
  return { morph, settling };
}

/**
 * One 16:9 slide, as big as fits in 80% of the screen. Elements are placed by
 * percent, so the layout is identical at any size.
 */
/**
 * The lesson page re-renders a lot (each chunk of a streamed answer, the
 * camera, the captions): memo keeps the slide from re-rendering when nothing
 * it shows has changed.
 */
export default memo(SlideCanvas);

function SlideCanvas({
  slide,
  activeId,
  width = 'min(80vw, calc(80vh * 16 / 9))',
  shadow = true,
  morph = false,
  laser,
  tracing,
  follow,
  spotlight = 1,
  interactive = false,
  onActivityDone,
  activityHint,
  solvedActivities,
  revealedActivities,
  settledActivities,
  settledTick: _settledTick,
  activitySounds = false,
  onActivityMistake,
  finnMoves,
  onFinn,
  activityGuides,
  yourTurn,
  hints,
  easyRead = false,
  children,
}: {
  slide: Slide;
  activeId?: string | null;
  /** CSS width; the height follows at 16:9. Thumbnails and the editor pass their own. */
  width?: string;
  shadow?: boolean;
  /** Morph (instead of switching) when the slide changes to another version of itself, e.g. its helper */
  morph?: boolean;
  /** The laser pointer: which element it's on and which mark */
  laser?: { elementId: string; pointer: Pointer } | null;
  /** Laser tracing: the drawing being said and its parts (lib/canvas/trace.ts), and whether a mark's own line is followed */
  tracing?: Tracing | null;
  follow?: 'move' | 'still';
  /** While an element is being said, the others' opacity (1 = no spotlight) */
  spotlight?: number;
  /** Hands-on boxes can be used (the lesson); elsewhere they're drawn as they start */
  interactive?: boolean;
  /** A hands-on box was finished */
  onActivityDone?: (elementId: string, shown?: boolean) => void;
  /** Bump to show hands-on boxes' example hand again (the learner seems stuck) */
  activityHint?: number;
  /** Hands-on boxes already done (read when a box is drawn: one drawn again comes back finished) */
  solvedActivities?: ReadonlySet<string>;
  /** Hands-on boxes the learner skipped: shown solved */
  revealedActivities?: ReadonlySet<string>;
  /** Hands-on boxes done or skipped: no example hand */
  settledActivities?: ReadonlySet<string>;
  /** Bump when the sets above change (they're the same objects, so the memo wouldn't see it) */
  settledTick?: number;
  /** Hands-on boxes make little sounds */
  activitySounds?: boolean;
  /** A wrong move in a hands-on box (for the learner stats, and stepping in when it repeats) */
  onActivityMistake?: (elementId: string, m: ActivityMistake) => void;
  /** Finn's turn per hands-on box (by element id), and what came of it */
  finnMoves?: Record<string, FinnMove>;
  onFinn?: (elementId: string, e: FinnEvent) => void;
  /** Per hands-on box: the item the professor just explained (the hand shows it) */
  activityGuides?: Record<string, string>;
  /** The hands-on box whose turn it is (cards wait a moment for a guess) */
  yourTurn?: string | null;
  /** The hint ladder (components/lesson/hooks/useHintLadder.ts) */
  hints?: ActivityHints;
  /** "Easier reading" is on: more space in the words, a soft page */
  easyRead?: boolean;
  /** Drawn on top of the slide (the editor's selection boxes) */
  children?: React.ReactNode;
}) {
  const bg = slide.background ?? {};
  const { morph: morphing, settling } = useMorph(slide, morph);
  return (
    <EasyRead.Provider value={easyRead}>
    <div
      data-slide-id={slide.id}
      data-no-intro={settling || undefined}
      style={{
        position: 'relative',
        width,
        aspectRatio: '16 / 9',
        containerType: 'size',
        // Own stacking context: element (and editor box) z-indexes stay inside
        // the slide and can't rise above popups on the page
        isolation: 'isolate',
        overflow: 'hidden',
        borderRadius: '1.5cqh',
        boxShadow: shadow ? '0 20px 60px rgba(2, 6, 23, 0.35)' : undefined,
        backgroundColor: easyRead && isLight(bg.color ?? '#ffffff') ? EASY_PAGE : bg.color ?? '#ffffff',
        backgroundImage: bg.image ? `url("${bg.image.replace(/["\\\n\r]/g, '')}")` : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {morphing ? <Solved.Provider value={solvedActivities}><MorphLayer plan={morphing.plan} on={morphing.on} /></Solved.Provider> : slide.elements.map((el) => (
        <ElementView key={el.id} el={el} active={el.id === activeId} laser={laser?.elementId === el.id ? laser.pointer : null} follow={follow} tracing={tracing?.elementId === el.id ? tracing : null}
          dim={activeId && slide.elements.some((e) => e.id === activeId) ? spotlight : 1}
          interactive={interactive} onActivityDone={onActivityDone} activityHint={activityHint} solvedActivities={solvedActivities} revealedActivities={revealedActivities} settledActivities={settledActivities} activitySounds={activitySounds} onActivityMistake={onActivityMistake}
          finnMoves={finnMoves} onFinn={onFinn} activityGuides={activityGuides} yourTurn={yourTurn} hints={hints} />
      ))}
      {children}
    </div>
    </EasyRead.Provider>
  );
}
