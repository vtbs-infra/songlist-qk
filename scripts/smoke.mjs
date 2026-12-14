import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fixture } from '../src/fixture.ts';

const root = resolve('.cloudflare/output/v1/workers/default');
const config = JSON.parse(readFileSync(join(root, 'worker.config.json'), 'utf8'));
const bundle = join(root, 'bundle');
assert.deepEqual(config.env.DB, { type: 'd1' });
assert.ok(!('ADMIN_PASSWORD' in config.env));
const files = readdirSync(bundle, { recursive: true }).filter((n) => n.endsWith('.js'));
const modules = Object.fromEntries(
  files.map((name) => [
    name.replaceAll('\\', '/'),
    { type: 'esm', contents: readFileSync(join(bundle, name), 'utf8') }
  ])
);
const password = crypto.randomUUID();
const journal = JSON.parse(readFileSync('migrations/meta/_journal.json', 'utf8')).entries;
const origin = 'https://phase0.invalid';
async function run(bindings, test) {
  const mf = new Miniflare({
    cf: false,
    enableDevRegistry: false,
    logRequests: false,
    workers: [
      {
        config: {
          name: config.name,
          compatibilityDate: config.compatibilityDate,
          compatibilityFlags: config.compatibilityFlags,
          manifest: { mainModule: config.manifest.mainModule, modulesRoot: bundle, modules },
          env: {
            DB: { type: 'd1', id: 'test' },
            ...Object.fromEntries(
              Object.entries(bindings).map(([key, value]) => [key, { type: 'text', value }])
            )
          }
        }
      }
    ]
  });
  try {
    const db = await mf.getD1Database('DB');
    const get = (path) => mf.dispatchFetch(origin + path);
    const submit = async (value = password) => {
      const result = await mf.dispatchFetch(origin + '/admin', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/x-www-form-urlencoded', accept: 'text/html' },
        body: new URLSearchParams({ password: value }).toString()
      });
      const html = await result.text();
      assert.ok(!html.includes(password));
      return result.status;
    };
    const tables = async () =>
      (
        await db
          .prepare(
            "SELECT name FROM sqlite_schema WHERE name IN ('app_migrations','snapshots','media') ORDER BY name"
          )
          .all()
      ).results.map((row) => row.name);
    const versions = () => db.prepare('SELECT count(*) AS n FROM app_migrations').first('n');
    await test({ db, get, submit, tables, versions, mf });
  } finally {
    await mf.dispose();
  }
}

await run({}, async ({ get, submit, tables }) => {
  assert.equal((await get('/')).status, 200);
  assert.match(await (await get('/admin')).text(), /尚未启用/);
  assert.equal(await submit(), 503);
  assert.equal((await get('/api/catalog')).status, 503);
  assert.equal((await get('/media/avatar')).status, 404);
  assert.deepEqual(await tables(), []);
  console.log('PASS empty database and absent secret: zero application tables');
});

await run({ ADMIN_PASSWORD: password }, async ({ db, get, submit, tables, versions }) => {
  assert.equal(await submit('incorrect'), 403);
  assert.deepEqual(await tables(), []);
  const results = await Promise.all(Array.from({ length: 8 }, () => submit()));
  assert.deepEqual(results, Array(8).fill(200));
  assert.equal(await versions(), journal.length);
  assert.deepEqual(await tables(), ['app_migrations', 'media', 'snapshots']);
  assert.equal(await submit(), 200);
  assert.equal(await versions(), journal.length);
  console.log('PASS wrong password, 8 concurrent setup requests, repeat setup');
  for (const count of [3000, 5000]) {
    const body = JSON.stringify(fixture(count));
    await db.prepare('INSERT OR REPLACE INTO snapshots(key,body) VALUES (?,?)').bind('catalog', body).run();
    const read = await db.prepare('SELECT body FROM snapshots WHERE key=?').bind('catalog').all();
    assert.equal(read.results[0].body, body);
    assert.equal(read.meta.rows_read, 1);
    console.log('PASS', count, 'songs', Buffer.byteLength(body), 'bytes, 1 row');
  }
  const avatar = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v89WAAAAA==', 'base64');
  await db
    .prepare('INSERT INTO media(name,bytes) VALUES (?,?)')
    .bind('avatar', [...avatar])
    .run();
  const img = await get('/media/avatar');
  assert.equal(img.headers.get('content-type'), 'image/webp');
  assert.deepEqual(Buffer.from(await img.arrayBuffer()), avatar);
  for (const expected of ['MISS', 'HIT']) {
    const response = await get('/api/catalog');
    assert.equal(response.headers.get('x-phase0-cache'), expected);
    assert.equal((await response.json()).length, 5000);
  }
  console.log('PASS WebP round trip and cache MISS → HIT');
  await db.prepare("UPDATE app_migrations SET checksum='changed' WHERE idx=0").run();
  assert.equal(await submit(), 503);
  assert.equal(await versions(), journal.length);
  console.log('PASS modified migration rejected (expected error logged)');
});

await run({ ADMIN_PASSWORD: password }, async ({ db, submit, versions, get }) => {
  // Inject a conflict in this disposable database only.
  await db.prepare('CREATE TABLE media (placeholder TEXT)').run();
  assert.equal(await submit(), 503);
  assert.equal(await versions(), 1);
  await db.prepare("INSERT INTO snapshots(key,body) VALUES ('catalog','[1]')").run();
  assert.deepEqual(await (await get('/api/catalog')).json(), [1]);
  await db.prepare('DROP TABLE media').run();
  assert.equal(await submit(), 200);
  assert.equal(await versions(), journal.length);
  assert.equal(await db.prepare("SELECT body FROM snapshots WHERE key='catalog'").first('body'), '[1]');
  console.log('PASS failed step rolled back, snapshot preserved, retry applied remaining steps');
});

for (const baseline of [2, 3]) await run({ ADMIN_PASSWORD: password }, async ({ db, submit, versions, get }) => {
  // Recreate a deployed schema before the first admin request to the new Worker.
  await db.prepare('CREATE TABLE app_migrations (idx INTEGER PRIMARY KEY, tag TEXT NOT NULL UNIQUE, checksum TEXT NOT NULL)').run();
  for (const { idx, tag } of journal.slice(0, baseline)) {
    const sql = readFileSync(`migrations/${tag}.sql`, 'utf8').replaceAll('\r\n', '\n');
    await db.prepare(sql).run();
    await db.prepare('INSERT INTO app_migrations VALUES (?, ?, ?)')
      .bind(idx, tag, createHash('sha256').update(sql).digest('hex')).run();
  }
  await db.prepare("INSERT INTO snapshots(key,body) VALUES ('catalog','[42]')").run();
  const response = await get('/api/catalog');
  assert.equal(response.headers.get('x-phase0-cache'), 'MISS');
  assert.deepEqual(await response.json(), [42]);
  assert.equal(await versions(), baseline);
  assert.equal(await submit(), 200);
  assert.equal(await versions(), journal.length);
  assert.deepEqual(await db.prepare("SELECT body, revision, parts FROM snapshots WHERE key='catalog'").first(),
    { body: '[42]', revision: 0, parts: 1 });
  console.log('PASS v' + baseline, 'served without writes, upgrade kept single-part snapshot');
});

await run({ ADMIN_PASSWORD: password }, async ({ mf, db, submit, versions }) => {
  const path = origin + '/admin/bench';
  const auth = await mf.dispatchFetch(path + '?/login', {
    method: 'POST', redirect: 'manual',
    headers: { origin, 'content-type': 'application/x-www-form-urlencoded', accept: 'text/html' },
    body: new URLSearchParams({ password }).toString()
  });
  assert.equal(auth.status, 303);
  assert.match(auth.headers.get('set-cookie'), /HttpOnly/);
  const cookie = auth.headers.get('set-cookie').split(';')[0];
  const call = (step, body, headers = { origin, cookie }) =>
    mf.dispatchFetch(path + '/' + step, { method: 'POST', headers, body });
  const ok = async (step, body) => {
    const res = await call(step, body);
    if (res.status !== 200) assert.fail(step + ' ' + res.status + ': ' + (await res.text()).slice(0, 120));
    assert.match(res.headers.get('cache-control'), /no-store/);
    return res;
  };
  assert.equal((await call('setup', undefined, { origin })).status, 403);
  assert.equal((await call('setup', undefined, { cookie, origin: 'https://other.invalid' })).status, 403);
  assert.equal((await call('setup', undefined, { origin, cookie: cookie + 'x' })).status, 403);
  assert.equal(await submit(), 200);
  await db.prepare("INSERT INTO snapshots(key,body) VALUES ('catalog','[99]')").run();
  await ok('setup');
  assert.equal((await call('batch-100', '{}')).status, 400);
  assert.equal((await call('batch-501', '{}')).status, 404);
  assert.equal((await call('sql-5000')).status, 409);
  const songs = fixture(5000);
  for (const size of [100, 250, 500]) {
    await ok('clear');
    const count = size === 500 ? 5000 : size;
    for (let offset = 0; offset < count; offset += size) {
      const res = await ok('batch-' + size, JSON.stringify({offset, songs: songs.slice(offset,offset+size)}));
      const meta = await res.json();
      assert.equal(meta.written, size);
      assert.equal(meta.statements, size/50);
    }
  }
  for (const count of [3000, 5000]) {
    const text = JSON.stringify(songs.slice(0, count));
    for (const method of ['js', 'sql']) {
      const stats = await (await ok(method + '-' + count)).json();
      assert.equal(stats.bytes, Buffer.byteLength(text));
      assert.equal(await (await ok('read-' + count)).text(), text);
    }
    const key = crypto.randomUUID();
    for (const expected of ['MISS','HIT']) {
      const res = await ok('cache-' + count + '?key=' + key);
      assert.equal(res.headers.get('x-phase0-cache'), expected);
      assert.equal(res.headers.has('x-d1-stats'), expected === 'MISS');
      assert.equal(await res.text(), text);
    }
  }
  const parts = [];
  for (let i = 0; i < 5; i++) {
    await ok('make-part-' + i);
    parts.push(...await (await ok('read-part-' + i)).json());
  }
  assert.deepEqual(parts, songs);
  await ok('sql-4000');
  assert.deepEqual(await (await ok('read-4000')).json(), songs.slice(0,4000));
  const expectText = async (step, value) => assert.equal(await (await ok(step)).text(),value);
  assert.equal((await call('stage-v1-5')).status, 404);
  for (let i = 0; i < 5; i++) await ok('stage-v1-' + i);
  await expectText('activate-v1','1');
  for (let i = 0; i < 4; i++) await ok('stage-v2-' + i);
  await expectText('activate-v2','0');
  await expectText('active','v1');
  await ok('stage-v2-3');
  await ok('stage-v2-4');
  await expectText('activate-v2','1');
  await expectText('activate-v1','0');
  await expectText('active','v2');
  await ok('clear');
  await ok('stage-v1-0');
  assert.deepEqual(await (await ok('read-v1-0')).json(), songs.slice(0,1000));
  assert.deepEqual(await (await ok('read-v2-0')).json(), songs.slice(0,1000).reverse());
  for (const size of ['64','96','128','target']) {
    const chunk = Buffer.alloc((size === 'target' ? 64 : Number(size)) * 1024, 255);
    const step = 'chunk-' + size + '-0';
    assert.equal((await call('put-' + step, Buffer.alloc(chunk.length + 1))).status, 413);
    await ok('put-' + step, chunk);
    const key = crypto.randomUUID();
    for (const expected of ['MISS','HIT']) {
      const res = await ok('cache-' + step + '?key=' + key);
      assert.equal(res.headers.get('x-phase0-cache'),expected);
      assert.equal(res.headers.has('x-d1-stats'),expected === 'MISS');
      assert.deepEqual(Buffer.from(await res.arrayBuffer()), chunk);
    }
  }
  console.log('PASS atomic switch, stale writer, pinned reads, chunk bounds and cold/hot binary reads');
  const img = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v89WAAAAA==','base64');
  await ok('put-background', img);
  assert.deepEqual(Buffer.from(await (await ok('get-background')).arrayBuffer()),img);
  await ok('publish-1');
  const probe = 'cache-probe?key=' + crypto.randomUUID();
  assert.equal(await (await ok(probe)).text(), '1');
  await ok('publish-2');
  assert.equal(await (await ok(probe)).text(), '1');
  await ok('cleanup');
  assert.equal(await db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name GLOB 'phase0_bench_*'").first('n'),0);
  assert.equal(await db.prepare("SELECT body FROM snapshots WHERE key='catalog'").first('body'),'[99]');
  assert.equal(await versions(),journal.length);
  console.log('PASS protected benchmark, D1 batches, snapshot equality, sharding, cache, BLOB, isolated cleanup');
});
