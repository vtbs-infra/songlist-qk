import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { deriveCredential } from '../src/lib/domain/password.ts';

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
const origin = 'https://songlist.invalid';
async function run(test) {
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
          env: { DB: { type: 'd1', id: 'test' } }
        }
      }
    ]
  });
  try {
    const db = await mf.getD1Database('DB');
    const get = (path, cookie = '') =>
      mf.dispatchFetch(origin + path, { headers: { cookie }, redirect: 'manual' });
    const post = (body, cookie = '', path = '/admin', source = origin) =>
      mf.dispatchFetch(origin + path, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          origin: source,
          cookie,
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'text/html'
        },
        body: new URLSearchParams(body).toString()
      });
    const versions = () => db.prepare('SELECT count(*) FROM app_migrations').first('count(*)');
    const tables = () =>
      db
        .prepare(
          "SELECT count(*) FROM sqlite_schema WHERE type='table' AND name IN ('admin','app_migrations','site_settings','snapshots')"
        )
        .first('count(*)');
    await test({ db, get, post, versions, tables });
  } finally {
    await mf.dispose();
  }
}

const salt = crypto.randomUUID();
const credential = await deriveCredential(password, salt);
const setup = { action: 'setup', name: '晨间歌单', salt, credential };
const login = { action: 'login', salt, credential };
function cookieFrom(response) {
  assert.equal(response.status, 303);
  assert.equal(new URL(response.headers.get('location'), origin).pathname, '/admin/dashboard');
  const value = response.headers.get('set-cookie');
  assert.match(value, /HttpOnly/i);
  assert.match(value, /Secure/i);
  assert.match(value, /SameSite=Lax/i);
  return value.split(';')[0];
}
const sessionPath = '/api/admin/session';
const dashboard = '/admin/dashboard';

await run(async ({ get, post, tables, db, versions }) => {
  const home = readFileSync(join(root, 'assets/index.html'), 'utf8');
  assert.match(home, /正在加载歌单/);
  assert.match(home, /songlist-style/);
  assert.doesNotMatch(home, /初始化歌单|歌单尚未开放/);
  const site = await get('/api/site');
  assert.equal(site.status, 200);
  assert.match(site.headers.get('cache-control'), /no-store/);
  assert.equal(await site.json(), null);
  const setupPage = await get('/admin');
  assert.match(setupPage.headers.get('cache-control'), /no-store/);
  assert.equal(setupPage.headers.has('x-instance'), false);
  const empty = await setupPage.text();
  assert.match(empty, /初始化歌单/);
  assert.match(empty, /name="salt"[^>]+value="[a-f0-9-]{36}"/);
  assert.equal((await get(dashboard)).status, 303);
  assert.equal((await post({ action: 'invalid' })).status, 400);
  assert.equal((await get(sessionPath)).status, 401);
  assert.equal((await get('/media/avatar')).status, 404);
  assert.deepEqual(await (await get('/api/catalog')).json(), []);
  assert.equal((await get('/admin/bench')).status, 404);
  assert.equal((await post({}, '', '/admin/bench/setup')).status, 404);
  assert.equal((await post(setup, '', '/admin', 'https://untrusted.invalid')).status, 403);
  assert.equal((await post({ ...setup, name: '   ' })).status, 400);
  assert.equal((await post(login)).status, 409);
  assert.equal(await tables(), 0);
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) => post({ ...setup, name: '晨间歌单' + i }))
  );
  const winner = results.findIndex((r) => r.status === 303);
  assert.deepEqual(results.map((r) => r.status).sort(), [303, 409, 409, 409, 409, 409, 409, 409]);
  const cookie = cookieFrom(results[winner]);
  assert.equal(await versions(), journal.length);
  assert.equal((await post({ ...setup, name: '替换' })).status, 409);
  assert.equal(await db.prepare('SELECT name FROM site_settings').first('name'), '晨间歌单' + winner);
  const user = await db.prepare('SELECT verifier FROM admin').first('verifier');
  assert.ok(user !== credential && user !== password);
  assert.ok(!(await db.prepare('SELECT id FROM sessions').first('id')).includes(cookie.split('=')[1]));
  for (const path of ['/api/site', '/admin', dashboard, sessionPath]) {
    const res = await get(path, cookie);
    const html = await res.text();
    assert.ok(![user, password, credential, cookie].some((secret) => html.includes(secret)));
    if (path === dashboard) {
      assert.match(html, /站点管理/);
      const installed = ['update.yml', 'sync.yml'].some((name) => {
        const file = '.github/workflows/' + name;
        return (
          existsSync(file) && readFileSync(file, 'utf8').includes('/.github/workflows/sync.yml@main')
        );
      });
      if (installed) {
        assert.match(html, /构建时已检测到/);
        assert.doesNotMatch(html, /创建更新文件|复制文件内容/);
      } else {
        assert.match(html, /开启自动更新/);
        assert.match(html, /复制文件内容/);
        assert.match(html, /\.github\/workflows\/sync\.yml@main/);
      }
    }
    if (path === '/api/site' || path === dashboard) assert.ok(html.includes('晨间歌单' + winner));
    if (path === sessionPath) {
      assert.match(res.headers.get('cache-control'), /no-store/);
      assert.ok(JSON.parse(html).expiresAt > Date.now() / 1000);
    }
  }
  console.log(
    'PASS empty D1, read-only public routes, forbidden origins, removed bench, one of eight claims wins'
  );
  const wrong = { ...login, credential: '0'.repeat(64) };
  const attempts = await Promise.all(Array.from({ length: 6 }, () => post(wrong)));
  assert.deepEqual(attempts.map((r) => r.status).sort(), [403, 403, 403, 403, 403, 429]);
  assert.equal((await post(login)).status, 429);
  await db.prepare('UPDATE rate_limits SET reset_at=0').run();
  const second = cookieFrom(await post(login));
  assert.notEqual(cookie, second);
  assert.equal((await post({}, cookie, dashboard + '?/logout')).status, 303);
  assert.equal((await get(sessionPath, cookie)).status, 401);
  assert.equal((await get(sessionPath, second)).status, 200);
  assert.equal((await post({}, '', dashboard + '?/revoke')).status, 303);
  assert.equal((await get(sessionPath, second)).status, 200);
  assert.equal((await post({}, second, dashboard + '?/revoke')).status, 303);
  assert.equal((await get(sessionPath, second)).status, 401);
  const third = cookieFrom(await post(login));
  await db.prepare('UPDATE sessions SET expires_at=0').run();
  assert.equal((await get(sessionPath, third)).status, 401);
  const fourth = cookieFrom(await post(login));
  await db.prepare('DELETE FROM admin WHERE id=1').run();
  assert.equal((await get(sessionPath, fourth)).status, 401);
  cookieFrom(await post({ ...setup, name: '新名字' }));
  assert.equal(await db.prepare('SELECT name FROM site_settings').first('name'), '晨间歌单' + winner);
  console.log(
    'PASS atomic throttle, successful login, logout, revocation, expiry, reset preserves settings'
  );
  await db.prepare("UPDATE app_migrations SET checksum='changed' WHERE idx=0").run();
  const bad = await post(login);
  assert.equal(bad.status, 503);
  assert.equal(bad.headers.has('set-cookie'), false);
  console.log('PASS modified migration prevents new sessions');
});

await run(async ({ get, db, post, versions }) => {
  await db.prepare('CREATE TABLE media (placeholder TEXT)').run();
  assert.equal((await post(setup)).status, 503);
  assert.equal(await versions(), 1);
  await db.prepare("INSERT INTO snapshots(key,body) VALUES ('catalog','[1]')").run();
  assert.deepEqual(await (await get('/api/catalog')).json(), [1]);
  await db.prepare('DROP TABLE media').run();
  cookieFrom(await post(setup));
  assert.equal(await versions(), journal.length);
  console.log('PASS conflicted migration rolls back, old snapshot remains readable, retry resumes');
});

for (const baseline of [2, 3, 4]) {
  await run(async ({ db, post, get, versions }) => {
    await db
      .prepare(
        'CREATE TABLE app_migrations (idx INTEGER PRIMARY KEY, tag TEXT NOT NULL UNIQUE, checksum TEXT NOT NULL)'
      )
      .run();
    for (const { idx, tag } of journal.slice(0, baseline)) {
      const sql = readFileSync('migrations/' + tag + '.sql', 'utf8').replaceAll('\r\n', '\n');
      await db.prepare(sql).run();
      await db
        .prepare('INSERT INTO app_migrations VALUES (?, ?, ?)')
        .bind(idx, tag, createHash('sha256').update(sql).digest('hex'))
        .run();
    }
    await db.prepare("INSERT INTO snapshots(key,body) VALUES ('catalog','[42]')").run();
    for (const expected of ['MISS', 'HIT']) {
      const res = await get('/api/catalog');
      assert.equal(res.headers.get('x-catalog-cache'), expected);
      assert.deepEqual(await res.json(), [42]);
    }
    assert.equal(await versions(), baseline);
    cookieFrom(await post(setup));
    cookieFrom(await post(login));
    assert.equal(await versions(), journal.length);
    assert.deepEqual(
      await db.prepare("SELECT body,revision,parts,format FROM snapshots WHERE key='catalog'").first(),
      { body: '[42]', revision: 0, parts: 1, format: 1 }
    );
    console.log(
      'PASS old D1 v' + baseline + ' read-only until setup, migration, new login and idempotency'
    );
  });
}

// Exercise a real upgrade where the credential and site predate the next index.
async function seedV5(db, post) {
  const cookie = cookieFrom(await post(setup));
  const tag = '0005_index_linked_requests';
  const step = journal.find((item) => item.tag === tag);
  assert.equal(step.idx, 5);
  await db.batch([
    db.prepare('DROP INDEX requests_song'),
    db.prepare('DELETE FROM app_migrations WHERE idx>=?').bind(step.idx),
    db.prepare("INSERT INTO snapshots(key,body) VALUES('catalog','[77]')"),
    db.prepare("UPDATE site_settings SET theme='plum',mode='dark'")
  ]);
  return cookie;
}

await run(async ({ db, post, get, versions }) => {
  await seedV5(db, post);
  const site = await (await get('/api/site')).json();
  assert.deepEqual(Object.keys(site).sort(), [
    'announcement',
    'corners',
    'description',
    'font',
    'mode',
    'name',
    'theme',
    'title'
  ]);
  assert.equal(site.name, '晨间歌单');
  assert.equal(site.theme, 'plum');
  assert.equal(site.mode, 'dark');
  const html = await (await get('/admin')).text();
  assert.match(html, /plum dark balanced serif/);
  assert.match(html, /晨间歌单/);
  assert.deepEqual(await (await get('/api/catalog')).json(), [77]);
  assert.equal((await post({ ...login, credential: 'f'.repeat(64) })).status, 403);
  assert.equal(await versions(), 5);
  const cookie = cookieFrom(await post(login));
  assert.equal(await versions(), journal.length);
  assert.equal((await get('/api/admin/session', cookie)).status, 200);
  assert.equal(
    await db.prepare("SELECT name FROM sqlite_schema WHERE name='requests_song'").first('name'),
    'requests_song'
  );
  assert.equal(await db.prepare("SELECT body FROM snapshots WHERE key='catalog'").first('body'), '[77]');
  console.log(
    'PASS only authenticated login upgrades a populated v5 database and preserves the public snapshot'
  );
});

await run(async ({ db, post, get, versions }) => {
  const oldCookie = await seedV5(db, post);
  const site = await (await get('/api/site')).json();
  await db.prepare('DELETE FROM admin WHERE id=1').run();
  assert.equal((await get(sessionPath, oldCookie)).status, 401);
  const page = await (await get('/admin')).text();
  assert.match(page, /重设管理密码/);
  const newSalt = page.match(/name="salt"[^>]+value="([a-f0-9-]{36})"/)?.[1];
  assert.ok(newSalt && newSalt !== salt);
  assert.equal(await versions(), 5);
  const newPassword = crypto.randomUUID();
  const next = { salt: newSalt, credential: await deriveCredential(newPassword, newSalt) };
  cookieFrom(await post({ ...setup, ...next, name: '替换' }));
  assert.equal(await versions(), journal.length);
  assert.deepEqual(await (await get('/api/site')).json(), site);
  assert.deepEqual(await (await get('/api/catalog')).json(), [77]);
  assert.equal((await get(sessionPath, oldCookie)).status, 401);
  const oldPassword = await deriveCredential(password, newSalt);
  assert.equal((await post({ ...login, salt: newSalt, credential: oldPassword })).status, 403);
  cookieFrom(await post({ ...login, ...next }));
  assert.equal(await versions(), journal.length);
  console.log('PASS v5 password recovery upgrades once, preserves the site and revokes old access');
});
