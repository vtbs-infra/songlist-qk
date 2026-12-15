import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const base = '.cloudflare/output/v1/workers/default';
const banned = /phase0_bench|\/admin\/bench|X-Experiment|X-Instance|ADMIN_PASSWORD/i;
for (const [directory, limit] of [
  ['bundle', 256],
  ['assets', 160]
]) {
  const root = join(base, directory);
  let total = 0;
  for (const name of readdirSync(root, { recursive: true })) {
    const path = join(root, name);
    if (!statSync(path).isFile()) continue;
    assert.doesNotMatch(name, banned);
    if (!/\.(m?js|html|css)$/.test(name)) continue;
    const content = readFileSync(path, 'utf8');
    assert.doesNotMatch(content, banned, name);
    if (name.endsWith('.css')) {
      assert.doesNotMatch(content, /url\(\s*['"]?(?:\.\.?\/)*\/?docs\//, name + ' references docs');
    }
    if (directory === 'bundle' && !name.endsWith('.js')) continue;
    total += gzipSync(content).length;
  }
  console.log(directory, 'gzip KiB', (total / 1024).toFixed(1), 'local budget', limit);
  assert.ok(total > 0 && total <= limit * 1024, directory + ' outside budget');
}
