import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const base = '.cloudflare/output/v1/workers/default';
const banned = /phase0_bench|\/admin\/bench|X-Experiment|X-Instance|ADMIN_PASSWORD/i;
const gzip = (path) => gzipSync(readFileSync(path)).length;
function report(name, bytes, limit) {
  console.log(name, 'gzip KiB', (bytes / 1024).toFixed(1), 'local budget', limit);
  assert.ok(bytes > 0 && bytes <= limit * 1024, name + ' outside budget');
}

let worker = 0;
for (const directory of ['bundle', 'assets']) {
  const root = join(base, directory);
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
    if (directory === 'bundle' && name.endsWith('.js')) worker += gzipSync(content).length;
  }
}
report('worker', worker, 256);

// What a first-time viewer downloads before the list can render: the shell and every
// stylesheet, preloaded module and entry it references. Lazy chunks and fonts are excluded.
const assets = join(base, 'assets');
const shell = readFileSync(join(assets, '_shell.html'), 'utf8');
const refs = new Set(
  [...shell.matchAll(/(?:href="|import\(")\.\/(_app\/[^"]+\.(?:js|css))"/g)].map((m) => m[1])
);
assert.ok([...refs].some((ref) => ref.endsWith('.css')) && refs.size > 2, 'shell references');
report(
  'home',
  [...refs].reduce((sum, ref) => sum + gzip(join(assets, ref)), gzip(join(assets, '_shell.html'))),
  80
);
