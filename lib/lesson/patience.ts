/**
 * Waiting for the learner, but not for ever: after `ms`, `done`. While `held` (they're looking at the lesson's map, say)
 * the time doesn't count; it starts again once they're back. Returns how to call it off.
 */
export function patiently(held: () => boolean, ms: number, done: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  let was = held();
  let left = ms;
  const step = () => {
    const is = held();
    if (was && !is) left = ms;
    was = is;
    if (!is) left -= TICK;
    if (left <= 0) { done(); return; }
    timer = setTimeout(step, TICK);
  };
  timer = setTimeout(step, TICK);
  return () => clearTimeout(timer);
}
const TICK = 500;
