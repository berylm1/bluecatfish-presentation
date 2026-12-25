/*
 * Two groups compared, for the studies' Results page: the difference between their averages, the range it's likely to be
 * in (95%, Welch's: the groups may differ in size and spread), and its size in standard deviations (Hedges' g, which
 * corrects for few people). A first look while the study runs: the thesis's own analysis is done on the spreadsheet.
 */

export type Comparison = { a: number; b: number; diff: number; low: number; high: number; g: number };

const mean = (x: number[]) => x.reduce((n, v) => n + v, 0) / x.length;
const variance = (x: number[]) => { const m = mean(x); return x.reduce((n, v) => n + (v - m) ** 2, 0) / (x.length - 1); };

/** t's 97.5% point for df degrees of freedom (Cornish-Fisher: right to about 0.01 from 4 up) */
export function t975(df: number): number {
  const z = 1.959964, v = Math.max(df, 1);
  return z + (z ** 3 + z) / (4 * v) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * v ** 2) + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * v ** 3);
}

/** People needed in each group to have an 80% chance of seeing a difference of g standard deviations (two-sided, 5%) */
export const peopleNeeded = (g: number): number => Math.ceil((2 * (1.959964 + 0.841621) ** 2) / g ** 2 + 1.959964 ** 2 / 4);

export const FEWEST = 5;   // people in each group, before a range is worth showing

/** b minus a; null while either group has fewer than FEWEST people, or when nobody in either differs (no spread, no range) */
export function compare(a: number[], b: number[]): Comparison | null {
  if (a.length < FEWEST || b.length < FEWEST) return null;
  const va = variance(a), vb = variance(b), sa = va / a.length, sb = vb / b.length, se = Math.sqrt(sa + sb);
  if (!se) return null;
  const diff = mean(b) - mean(a);
  const df = (sa + sb) ** 2 / (sa ** 2 / (a.length - 1) + sb ** 2 / (b.length - 1));
  const n = a.length + b.length - 2, sd = Math.sqrt(((a.length - 1) * va + (b.length - 1) * vb) / n);
  return { a: mean(a), b: mean(b), diff, low: diff - t975(df) * se, high: diff + t975(df) * se, g: (diff / sd) * (1 - 3 / (4 * n - 1)) };
}
