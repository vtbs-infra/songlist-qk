import { expect, it } from 'vitest';
import { batches, groupSize, summarize } from './bench';

it('keeps the insert statements within the D1 parameter budget', () => {
  expect(groupSize * 2).toBeLessThanOrEqual(100);
  for (const size of batches) {
    expect(size % groupSize).toBe(0);
    expect(3000 % size).toBe(0);
    expect(2000 % size).toBe(0);
  }
});

it('uses nearest-rank percentiles without rearranging the individual samples', () => {
  const samples = Array.from({length: 20}, (_, i) => 20 - i);
  expect(summarize(samples)).toEqual({n:20, median:10, p95:19, max:20});
  expect(samples[0]).toBe(20);
  expect(summarize([]).n).toBe(0);
});
