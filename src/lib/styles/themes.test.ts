import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { themes } from '../domain/options';
const css = readFileSync('src/lib/styles/themes.css', 'utf8').replaceAll("'", '"');
const pairs = [
  ['text-primary', 'bg-canvas'],
  ['text-secondary', 'bg-canvas'],
  ['text-muted', 'bg-canvas'],
  ['text-muted', 'bg-subtle'],
  ['ink-fg', 'ink-bg'],
  ['accent', 'bg-canvas'],
  ['border-input', 'bg-surface']
];
function luminance(hex: string) {
  return [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => {
    const v = Number.parseInt(hex.slice(2 * i, 2 * i + 2), 16) / 255;
    return sum + w * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0);
}
for (const theme of themes)
  for (const mode of ['light', 'dark']) {
    test(theme + ' ' + mode + ' contrast', () => {
      const body = css
        .split('[data-theme="' + theme + '"][data-mode="' + mode + '"] {')[1]
        .split('}')[0];
      const colors = Object.fromEntries(
        [...body.matchAll(/--([a-z-]+): #([0-9a-f]{6});/g)].map((m) => [m[1], luminance(m[2])])
      );
      for (const [a, b] of pairs) {
        const [low, high] = [colors[a], colors[b]].sort((x, y) => x - y);
        expect((high + 0.05) / (low + 0.05), a + ' on ' + b).toBeGreaterThanOrEqual(
          a === 'border-input' ? 3 : 4.5
        );
      }
    });
  }
