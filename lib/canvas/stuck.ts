/*
 * Was a learner really stuck on a hands-on box (a worked example after it: WORKED_EXAMPLES, lib/settings.ts)? Never for
 * one slip: wrong on 2 or more of its items with 3 or more mistakes in all, or the same item wrong 3 times.
 */
export type Mistake = { item: string; chosen: string; correct: string };

/**
 * The mistake to walk through (the item got wrong most, with what they chose for it last), or null: not stuck.
 * sameMax: the same item wrong this often is stuck (4 with the hint ladder: the 3rd was explained already)
 */
export function stuckMistake<M extends Mistake>(list: M[], sameMax = 3): M | null {
  const times = new Map<string, number>();
  for (const m of list) times.set(m.item, (times.get(m.item) ?? 0) + 1);
  const most = Math.max(0, ...times.values());
  if (!((times.size >= 2 && list.length >= 3) || most >= sameMax)) return null;
  const item = [...times].sort((a, b) => b[1] - a[1])[0][0];
  return [...list].reverse().find((m) => m.item === item) ?? null;
}
