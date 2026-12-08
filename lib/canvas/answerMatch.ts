/*
 * Checking a typed answer ("Type the answer" hands-on boxes) against the answer key, forgivingly:
 *   - the key can list alternatives: "3/4 | 0.75 | three quarters"
 *   - numbers by value: 3/4 = 0.75 = .75 = 6/8; "1 1/2" = 1.5; "1,000" = 1000; 75% = 0.75 (both sides the same way);
 *     a unit after the number is fine either way ("5 feet" for "5", "5" for "5 feet"), as is "x = 5" for "5"
 *   - words: capitals, punctuation, extra spaces and "a/an/the" don't matter, and one small typo in a longer word is fine
 */

/** The number a typed answer means (null: not a number) */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().toLowerCase().replace(/^[a-z]\s*=\s*/, '').replace(/[−–]/g, '-').replace(/(\d),(?=\d{3}\b)/g, '$1');
  // a unit or word after the number ("5 feet", "3/4 of a pizza"): the number
  const m = s.match(/^(-?\s*\d+\s+\d+\s*\/\s*\d+|-?\s*\d*\.?\d+\s*\/\s*\d*\.?\d+|-?\s*\d*\.?\d+\s*%?)(?:\s+[a-z].*)?$/);
  if (!m) return null;
  s = m[1].replace(/\s+/g, ' ').trim();
  const pct = s.endsWith('%');
  if (pct) s = s.slice(0, -1).trim();
  let v: number;
  const mixed = s.match(/^(-?)(\d+) (\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const d = Number(mixed[4]);
    if (!d) return null;
    v = (Number(mixed[2]) + Number(mixed[3]) / d) * (mixed[1] ? -1 : 1);
  } else if (s.includes('/')) {
    const [a, b] = s.split('/').map((x) => Number(x.replace(/\s/g, '')));
    if (!Number.isFinite(a) || !b) return null;
    v = a / b;
  } else {
    v = Number(s.replace(/\s/g, ''));
  }
  if (!Number.isFinite(v)) return null;
  return pct ? v / 100 : v;
}

// (any alphabet: letters and digits of every language are kept, accents on Latin letters dropped. Was: a-z only, so a
// Japanese, Russian or Greek answer was emptied out and could never be right)
const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFKC')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w && !['a', 'an', 'the'].includes(w)).join(' ');

/** At most one letter added, left out or changed */
function nearlySame(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** The key's accepted answers ("3/4 | 0.75": both) */
export const acceptedAnswers = (key: string): string[] => key.split('|').map((x) => x.trim()).filter(Boolean);

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** A question that asks for the simplest form ("Simplify 6/12", "in lowest terms"): 6/12 is the right amount but not the answer */
export const asksSimplest = (question: string) =>
  /simplest|lowest terms|simplif/i.test(question) || /\breduce\b/i.test(question) && /fraction|\d\s*\/\s*\d/.test(question);   // ("reduce" alone: also "How much did it reduce by?")

/** Typed in its simplest form? Fractions in lowest terms (1/2, 3/2, 1 1/2) and whole numbers; not 6/12, 4/4 or a decimal for a fraction key */
function inSimplestForm(typed: string, key: string): boolean {
  const s = typed.trim().replace(/^[a-z]\s*=\s*/i, '');
  const f = s.match(/(\d+)\s*\/\s*(\d+)/);
  if (f) {
    const [n, d] = [Number(f[1]), Number(f[2])];
    return gcd(n, d) === 1 && d !== 1;   // (3/2 and 1 1/2 both count)
  }
  // a decimal where the key is a fraction ("0.5" for "1/2"): not the form asked for
  return !(s.includes('.') && key.includes('/'));
}

/** Is the typed answer right? (question: the box's question, for "simplest form" questions) */
export function answerMatches(typed: string, key: string, question = ''): boolean {
  const t = typed.trim();
  if (!t) return false;
  const simplest = asksSimplest(question);
  for (const ok of acceptedAnswers(key)) {
    const a = parseNumber(t), b = parseNumber(ok);
    if (a !== null && b !== null) {
      if (Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b))) {
        if (simplest && !inSimplestForm(t, ok)) continue;
        return true;
      }
      continue;   // (both numbers, different: wrong, whatever the words)
    }
    const wt = words(t), wk = words(ok);
    if (!wk) continue;
    if (wt === wk) return true;
    if (wk.length >= 5 && nearlySame(wt, wk)) return true;
  }
  return false;
}
