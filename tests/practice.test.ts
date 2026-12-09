import { describe, expect, it } from 'vitest';
import { evaluate } from '@/lib/canvas/practice';

// The checker for "Practise with new numbers": the AI's sums are worked out here, exactly, before they're used
describe('evaluate', () => {
  it.each([
    ['3/4 + 1/8', 0.875], ['(3/4 + 1/8) * 2', 1.75], ['1/5 + 3/5 = 4/5', 0.8], ['1 1/2 + 1/2', 2], ['6 × 7', 42], ['84 ÷ 4', 21],
    ['10 − 4', 6], ['-3 + 5', 2], ['0.1 + 0.2', 0.3], ['2 * (3 + 4)', 14],
  ])('%s = %s', (expr, want) => expect(evaluate(expr)).toBeCloseTo(want, 10));
  it.each(['1/0', '2 + abc', 'alert(1)', '', '(1 + 2', '1 +', 'process.exit()'])('%s is not worked out', (expr) => expect(evaluate(expr)).toBeNull());
});
