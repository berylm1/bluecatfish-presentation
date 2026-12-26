import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { patiently } from '@/lib/lesson/patience';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('waits that long, then goes on; not at all once it’s called off', () => {
  const done = vi.fn();
  patiently(() => false, 3000, done);
  vi.advanceTimersByTime(2900); expect(done).not.toHaveBeenCalled();
  vi.advanceTimersByTime(200); expect(done).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(9000); expect(done).toHaveBeenCalledTimes(1);
  const never = vi.fn();
  patiently(() => false, 3000, never)();
  vi.advanceTimersByTime(9000); expect(never).not.toHaveBeenCalled();
});
it('doesn’t count while it’s held, and gives them the whole wait again after', () => {
  let held = false;
  const done = vi.fn();
  patiently(() => held, 3000, done);
  vi.advanceTimersByTime(2000); held = true;
  vi.advanceTimersByTime(60000); expect(done).not.toHaveBeenCalled();
  held = false;
  vi.advanceTimersByTime(2400); expect(done).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1200); expect(done).toHaveBeenCalledTimes(1);
});
