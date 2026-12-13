// Bounds are shared by the UI and the Worker. One insert has at most 100 parameters.
export const batches = [100, 250, 500];
export const counts = [3000, 5000];
export const groupSize = 50;
export const partSize = 1000;
export const splitAt = 1_500_000;
export type Stats = { sqlMs: number; read: number; written: number; statements: number };
export function summarize(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.ceil(p * sorted.length) - 1] ?? 0;
  return { n: samples.length, median: q(0.5), p95: q(0.95), max: q(1) };
}
