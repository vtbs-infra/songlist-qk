import { it, expect } from 'vitest';
import { fixture } from './fixture';

it.each([3000, 5000])('measures the UTF-8 payload for %d synthetic songs', (n) => {
  const body = JSON.stringify(fixture(n));
  const bytes = new TextEncoder().encode(body).byteLength;
  console.log({ n, bytes });
  expect(bytes).toBeLessThan(1_500_000);
  expect(JSON.parse(body)).toHaveLength(n);
});
