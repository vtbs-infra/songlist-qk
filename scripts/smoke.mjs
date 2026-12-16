import { songsForImport } from './experiments/onboarding.mjs';
import { runInNewContext } from 'node:vm';
import { catalogFixture } from './experiments/catalog.mjs';
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { deriveCredential } from '../src/lib/domain/password.ts';

const root = resolve('.cloudflare/output/v1/workers/default');
const config = JSON.parse(readFileSync(join(root, 'worker.config.json'), 'utf8'));
const bundle = join(root, 'bundle');
assert.deepEqual(config.env.ASSETS, { type: 'assets' });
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
const nextSql = 'CREATE INDEX songs_upgrade_probe ON songs (updated_at);';
const nextStep = {
  idx: journal.length,
  tag: String(journal.length).padStart(4, '0') + '_upgrade_rehearsal',
  checksum: createHash('sha256').update(nextSql).digest('hex'),
  statements: [nextSql]
};
let injectedStep = false;
const upgradedModules = Object.fromEntries(
  Object.entries(modules).map(([name, mod]) => {
    if (!mod.contents.includes('"0000_init"')) return [name, mod];
    const marker = 'var schemaVersion = steps.length;';
    assert.ok(mod.contents.includes(marker));
    injectedStep = true;
    return [
      name,
      {
        ...mod,
        contents: mod.contents.replace(marker, `steps.push(${JSON.stringify(nextStep)});\n${marker}`)
      }
    ];
  })
);
assert.ok(injectedStep);
const origin = 'https://songlist.invalid';
async function run(test, activeModules = modules) {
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
          manifest: {
            mainModule: config.manifest.mainModule,
            modulesRoot: bundle,
            modules: activeModules
          },
          assets: { ...config.assets, directory: join(root, 'assets'), hasUserWorker: true },
          env: { DB: { type: 'd1', id: 'test' }, ASSETS: config.env.ASSETS }
        }
      }
    ]
  });
  try {
    const db = await mf.getD1Database('DB');
    const get = (path, cookie = '') =>
      mf.dispatchFetch(origin + path, { headers: { cookie }, redirect: 'manual' });
    const post = (body, cookie = '', path = '/api/admin/auth', source = origin) =>
      mf.dispatchFetch(origin + path, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          origin: source,
          cookie,
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json'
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
    const mutate = (body, cookie = '', source = origin) =>
      mf.dispatchFetch(origin + '/api/admin/songs', {
        method: 'POST',
        headers: { cookie, origin: source, 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });
    const send = async (path, body, cookie = '', source = origin) => {
      const payload = new Response(body);
      return mf.dispatchFetch(origin + path, {
        method: 'POST',
        headers: { cookie, origin: source, 'content-type': payload.headers.get('content-type') },
        body: await payload.arrayBuffer()
      });
    };
    await test({ db, get, post, versions, tables, mutate, send });
  } finally {
    await mf.dispose();
  }
}

const salt = crypto.randomUUID();
const credential = await deriveCredential(password, salt);
const setup = { action: 'setup', name: '晨间歌单', salt, credential };
const login = { action: 'login', salt, credential };
function cookieFrom(response) {
  assert.equal(response.status, 204);
  const value = response.headers.get('set-cookie');
  assert.match(value, /HttpOnly/i);
  assert.match(value, /Secure/i);
  assert.match(value, /SameSite=Lax/i);
  return value.split(';')[0];
}
const sessionPath = '/api/admin/session';
const dashboard = '/api/admin/dashboard';
const auth = '/api/admin/auth';
const logout = '/api/admin/logout';
function injected(html) {
  const match = /<script type="application\/json" id="songlist-site">([^<]+)<\/script>/.exec(html);
  assert.ok(match && match.index < html.indexOf('const root = document.documentElement'));
  return JSON.parse(match[1]);
}

// Exercise the built head script before hydration, without a browser or a real storage area.
function firstStyle(html, override, prefetched) {
  const script = html.match(/<script>\s*(\(\(\) => \{[\s\S]*?)<\/script>/)?.[1];
  assert.ok(script && script.includes('songlist-mode'));
  const dataset = {};
  const settings = { textContent: JSON.stringify(injected(html)) };
  const color = {};
  const sandbox = {
    document: {
      documentElement: { dataset },
      getElementById: (id) => (id === 'songlist-site' ? settings : null),
      querySelector: (selector) => (selector.includes('theme-color') ? color : null)
    },
    localStorage: {
      getItem: (key) => {
        assert.equal(key, 'songlist-mode');
        return override;
      }
    },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {},
    getComputedStyle: () => ({ getPropertyValue: () => dataset.theme + '-' + dataset.mode })
  };
  if (prefetched) {
    sandbox.fetch = (url) => {
      prefetched.push(url);
      return Promise.reject(new Error('offline'));
    };
  }
  runInNewContext(script, sandbox);
  assert.equal(color.content, dataset.theme + '-' + dataset.mode);
  return dataset;
}

await run(async ({ get, post, tables, db, versions }) => {
  assert.ok(!existsSync(join(root, 'assets/index.html')));
  for (const page of ['admin', 'admin/dashboard']) {
    const res = await get('/' + page);
    assert.equal(res.status, 200);
    const shell = await res.text();
    assert.equal(shell, readFileSync(join(root, 'assets', page + '.html'), 'utf8'));
    assert.match(shell, /正在加载歌单/);
    assert.doesNotMatch(shell, /登录设备|初始化歌单|name="salt"|id="songlist-site"/);
  }
  const rootPage = await get('/');
  assert.equal(rootPage.status, 200);
  assert.match(rootPage.headers.get('cache-control'), /no-store/);
  const home = await rootPage.text();
  const template = readFileSync(join(root, 'assets/_shell.html'), 'utf8');
  assert.equal(
    home,
    template.replace(
      '<!--songlist-site-->',
      '<script type="application/json" id="songlist-site">null</script>'
    )
  );
  assert.equal(await (await get('/?test=1')).text(), home);
  assert.equal((await post({}, '', '/')).status, 405);
  assert.equal(injected(home), null);
  const emptyPrefetch = [];
  assert.equal(firstStyle(home, undefined, emptyPrefetch).mode, 'light');
  assert.deepEqual(emptyPrefetch, []);
  assert.match(home, /正在加载歌单/);
  assert.doesNotMatch(home, /初始化歌单|歌单尚未开放|__data.json|api\/site/);
  const setupPage = await get(auth);
  assert.match(setupPage.headers.get('cache-control'), /no-store/);
  assert.equal(setupPage.headers.has('x-instance'), false);
  const empty = await setupPage.json();
  assert.equal(empty.setup, true);
  assert.match(empty.salt, /^[a-f0-9-]{36}$/);
  assert.equal((await get(dashboard)).status, 401);
  assert.equal((await post({ action: 'invalid' })).status, 400);
  assert.equal((await get(sessionPath)).status, 401);
  assert.equal((await get('/api/site')).status, 404);
  assert.equal((await get('/api/catalog')).status, 404);
  assert.equal((await get('/media/avatar')).status, 404);
  assert.equal((await get('/s/1')).status, 404);
  assert.equal((await get('/admin/bench')).status, 404);
  assert.equal((await post({}, '', '/admin/bench/setup')).status, 404);
  assert.equal((await post(setup, '', auth, 'https://untrusted.invalid')).status, 403);
  assert.equal((await post({ ...setup, name: '   ' })).status, 400);
  assert.equal((await post(login)).status, 409);
  assert.equal(await tables(), 0);
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) => post({ ...setup, name: '晨间歌单' + i }))
  );
  const winner = results.findIndex((r) => r.status === 204);
  assert.deepEqual(results.map((r) => r.status).sort(), [204, 409, 409, 409, 409, 409, 409, 409]);
  const cookie = cookieFrom(results[winner]);
  assert.equal(await versions(), journal.length);
  const records = await db.prepare('SELECT idx,tag,checksum FROM app_migrations ORDER BY idx').all();
  assert.deepEqual(
    records.results,
    journal.map(({ idx, tag }) => ({
      idx,
      tag,
      checksum: createHash('sha256')
        .update(readFileSync('migrations/' + tag + '.sql', 'utf8').replaceAll('\r\n', '\n'))
        .digest('hex')
    }))
  );
  assert.equal((await post({ ...setup, name: '替换' })).status, 409);
  assert.equal(await db.prepare('SELECT name FROM site_settings').first('name'), '晨间歌单' + winner);
  const indexes = await db
    .prepare(
      "SELECT name FROM sqlite_schema WHERE type='index' AND name IN ('songs_loose','requests_created') ORDER BY name"
    )
    .all();
  assert.deepEqual(
    indexes.results.map((r) => r.name),
    ['requests_created', 'songs_loose']
  );
  const user = await db.prepare('SELECT verifier FROM admin').first('verifier');
  assert.ok(user !== credential && user !== password);
  assert.ok(!(await db.prepare('SELECT id FROM sessions').first('id')).includes(cookie.split('=')[1]));
  for (const path of ['/', auth, dashboard, sessionPath]) {
    const res = await get(path, cookie);
    const html = await res.text();
    assert.ok(![user, password, credential, cookie].some((secret) => html.includes(secret)));
    if (path === dashboard) {
      const data = JSON.parse(html);
      assert.equal(data.pending, false);
      assert.equal(data.schema, journal.length);
      const installed = ['update.yml', 'sync.yml'].some((name) => {
        const file = '.github/workflows/' + name;
        return (
          existsSync(file) && readFileSync(file, 'utf8').includes('/.github/workflows/sync.yml@main')
        );
      });
      assert.equal(Boolean(data.updateFile), installed);
      assert.ok(html.includes('晨间歌单' + winner));
    }
    if (path === auth) assert.deepEqual(JSON.parse(html), { authenticated: true });
    if (path === '/') {
      assert.equal(injected(html).name, '晨间歌单' + winner);
      const zeroPrefetch = [];
      firstStyle(html, undefined, zeroPrefetch);
      assert.deepEqual(zeroPrefetch, []);
    }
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
  assert.equal((await post({}, cookie, logout, 'https://untrusted.invalid')).status, 403);
  assert.equal((await get(sessionPath, cookie)).status, 200);
  assert.equal((await post({}, cookie, logout)).status, 303);
  assert.equal((await get(sessionPath, cookie)).status, 401);
  assert.equal((await get(sessionPath, second)).status, 200);
  assert.equal((await post({}, '', logout + '?all=1')).status, 401);
  assert.equal((await get(sessionPath, second)).status, 200);
  assert.equal((await post({}, second, logout + '?all=1')).status, 303);
  assert.equal((await get(sessionPath, second)).status, 401);
  const third = cookieFrom(await post(login));
  await db.prepare('UPDATE sessions SET expires_at=0').run();
  assert.equal((await get(sessionPath, third)).status, 401);
  const fourth = cookieFrom(await post(login));
  await db.prepare('DELETE FROM admin WHERE id=1').run();
  assert.equal((await get(sessionPath, fourth)).status, 401);
  const recovered = cookieFrom(await post({ ...setup, name: '新名字' }));
  assert.equal(await db.prepare('SELECT name FROM site_settings').first('name'), '晨间歌单' + winner);
  console.log(
    'PASS atomic throttle, successful login, logout, revocation, expiry, reset preserves settings'
  );
  await db.prepare("UPDATE app_migrations SET checksum='changed' WHERE idx=0").run();
  assert.equal((await post({}, recovered, '/api/admin/settings')).status, 503);
  const bad = await post(login);
  assert.equal(bad.status, 503);
  assert.equal(bad.headers.has('set-cookie'), false);
  console.log('PASS modified migration prevents new sessions and business writes');
});

await run(async ({ get, db, post, versions }) => {
  await db.prepare('CREATE TABLE media (placeholder TEXT)').run();
  assert.equal((await post(setup)).status, 503);
  assert.equal(await versions(), 0);
  assert.equal(injected(await (await get('/')).text()), null);
  await db.prepare('DROP TABLE media').run();
  cookieFrom(await post(setup));
  assert.equal(await versions(), journal.length);
  console.log('PASS conflicted initial migration rolls back cleanly and retry resumes');
});

// Exercise a real v1 -> v2 upgrade where the credential, settings and catalog predate the next step.
async function seedV1({ db, post, mutate }) {
  const cookie = cookieFrom(await post(setup));
  const saved = await mutate(
    {
      action: 'save',
      revision: 0,
      song: {
        title: '旧版保留曲',
        artist: '歌手',
        version: '',
        language: 'zh',
        status: 'ready',
        isPublic: true,
        tags: '民谣',
        notes: '私密'
      }
    },
    cookie
  );
  assert.equal(saved.status, 200);
  const tricky = '</ScRiPt><script>alert(1)</script><!--$&$\x60中文';
  await db.batch([
    db.prepare('DROP INDEX songs_upgrade_probe'),
    db.prepare('DELETE FROM app_migrations WHERE idx>=?').bind(journal.length),
    db
      .prepare("UPDATE site_settings SET theme='plum',mode='dark',wishes=1,announcement=? WHERE id=1")
      .bind(tricky),
    db.prepare(
      `UPDATE snapshots SET body=(SELECT json_set(body,'$.theme','plum','$.mode','dark','$.wishes',json('true'),'$.announcement',announcement) FROM site_settings WHERE id=1) WHERE key='public'`
    )
  ]);
  return { cookie, tricky };
}

await run(async ({ db, post, get, versions, mutate, send }) => {
  const { cookie: oldCookie, tricky } = await seedV1({ db, post, mutate });
  assert.equal(await versions(), journal.length);
  const html = await (await get('/')).text();
  assert.ok(!html.includes('<script>alert'));
  const state = injected(html);
  assert.equal(state.name, '晨间歌单');
  assert.equal(state.theme, 'plum');
  assert.equal(state.mode, 'dark');
  assert.equal(state.announcement, tricky);
  const prefetched = [];
  assert.deepEqual(firstStyle(html, undefined, prefetched), {
    theme: 'plum',
    mode: 'dark',
    corners: 'balanced',
    font: 'serif'
  });
  assert.deepEqual(prefetched, ['/s/1']);
  assert.equal(firstStyle(html, 'light').mode, 'light');
  assert.deepEqual(await (await get('/s/1')).json(), [
    ['旧版保留曲', '歌手', '', 'zh', 'ready', ['民谣']]
  ]);
  const wishPayload = new Blob([JSON.stringify({ title: '待升级愿望' })], { type: 'application/json' });
  assert.equal((await send('/api/wishes', wishPayload)).status, 503);
  const pendingDash = await (await get(dashboard, oldCookie)).json();
  assert.equal(pendingDash.pending, true);
  assert.equal(pendingDash.schema, journal.length);
  assert.equal(pendingDash.settings, null);
  assert.equal(pendingDash.site.name, '晨间歌单');
  await db.prepare('CREATE TABLE songs_upgrade_probe (placeholder TEXT)').run();
  assert.equal((await post(login)).status, 503);
  assert.equal(await versions(), journal.length);
  assert.equal((await get('/s/1')).status, 200);
  await db.prepare('DROP TABLE songs_upgrade_probe').run();
  assert.equal((await post({ ...login, credential: 'f'.repeat(64) })).status, 403);
  assert.equal(await versions(), journal.length);
  const cookie = cookieFrom(await post(login));
  assert.equal(await versions(), journal.length + 1);
  assert.equal((await get(sessionPath, cookie)).status, 200);
  assert.equal((await (await get(dashboard, cookie)).json()).pending, false);
  assert.equal(
    await db.prepare("SELECT name FROM sqlite_schema WHERE name='songs_upgrade_probe'").first('name'),
    'songs_upgrade_probe'
  );
  assert.equal((await send('/api/wishes', wishPayload)).status, 204);
  console.log(
    'PASS only authenticated login upgrades a populated v1 database, pauses wishes while pending and rolls back conflicts'
  );
}, upgradedModules);

await run(async ({ db, post, get, versions, mutate, send }) => {
  const cookie = cookieFrom(await post(setup));
  const settings = (await (await get(dashboard, cookie)).json()).settings;
  const song = {
    artist: '',
    version: '',
    language: 'zh',
    status: 'ready',
    isPublic: true,
    tags: '',
    notes: '不公开'
  };
  const save = (title, revision) =>
    mutate({ action: 'save', revision, song: { ...song, title } }, cookie);
  const titles = ['Z 夜曲', 'A 晚风', 'M 星光'];
  for (const [revision, title] of titles.entries()) {
    assert.equal((await save(title, revision)).status, 200);
  }
  // Restore both the v1.0.0 schema and its immutable, title-sorted snapshot.
  await db.batch([
    db.prepare('CREATE INDEX songs_title ON songs (title,id)'),
    db.prepare('DELETE FROM app_migrations WHERE idx>=1'),
    db.prepare(`UPDATE snapshot_parts SET body=(
      SELECT '['||group_concat(public_json,',' ORDER BY title,id)||']' FROM songs WHERE is_public=1
    ) WHERE key='catalog' AND revision=3 AND part=0`)
  ]);
  const head = async () => injected(await (await get('/')).text()).catalog;
  const original = await (await get('/s/3')).text();
  assert.deepEqual(
    JSON.parse(original).map((row) => row[0]),
    [...titles].sort()
  );
  assert.equal((await (await get(dashboard, cookie)).json()).pending, true);
  const form = new FormData();
  form.set('settings', JSON.stringify({ ...settings, name: '不应保存' }));
  const batch = { job: crypto.randomUUID(), revision: 3, part: 0, songs: songsForImport(1, 1) };
  for (const attempt of [
    () => save('不应写入', 3),
    () => send('/api/admin/settings', form, cookie),
    () => send('/api/admin/import', JSON.stringify(batch), cookie),
    () => send('/api/admin/import/playlist', '{}', cookie),
    () => post({}, cookie, '/api/admin/wishes')
  ]) {
    const res = await attempt();
    assert.equal(res.status, 409);
    assert.match((await res.json()).message, /重新登录/);
  }
  assert.equal(await db.prepare('SELECT count(*) n FROM import_batches').first('n'), 0);
  assert.equal(await db.prepare('SELECT name FROM site_settings').first('name'), setup.name);
  assert.equal((await post({}, cookie, logout)).status, 303);

  // Fail publication after the DROP. Both the index and ledger must roll back.
  await db.prepare("INSERT INTO snapshot_parts VALUES ('catalog',4,0,'[]',0)").run();
  assert.equal((await post(login)).status, 503);
  assert.equal(await versions(), 1);
  assert.equal((await head()).revision, 3);
  assert.equal(
    await db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name='songs_title'").first('n'),
    1
  );
  await db.prepare("DELETE FROM snapshot_parts WHERE key='catalog' AND revision=4").run();
  const upgraded = cookieFrom(await post(login));
  assert.equal(await versions(), journal.length);
  assert.equal(
    await db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name='songs_title'").first('n'),
    0
  );
  const list = await (await get('/api/admin/songs', upgraded)).json();
  assert.deepEqual(
    list.songs.map((s) => s.title),
    titles
  );
  assert.equal(list.revision, 4);
  assert.deepEqual(await head(), { revision: 4, format: 2, parts: 1, count: 3 });
  assert.deepEqual(
    await (await get('/s/4')).json(),
    titles.map((title) => [title, '', '', 'zh', 'ready', []])
  );
  assert.equal(await (await get('/s/3')).text(), original);
  cookieFrom(await post(login));
  assert.equal((await head()).revision, 4);
  console.log(
    'PASS pending v1.0.0 blocks old writes, rolls back failures and republishes in entry order once'
  );
});

await run(async ({ db, post, get, versions, mutate }) => {
  const { cookie: oldCookie } = await seedV1({ db, post, mutate });
  await db.prepare('DELETE FROM admin WHERE id=1').run();
  assert.equal((await get(sessionPath, oldCookie)).status, 401);
  const page = await (await get(auth)).json();
  assert.equal(page.setup, true);
  assert.equal(page.site.name, '晨间歌单');
  assert.equal(page.site.theme, 'plum');
  const newSalt = page.salt;
  assert.ok(newSalt && newSalt !== salt);
  assert.equal(await versions(), journal.length);
  const newPassword = crypto.randomUUID();
  const next = { salt: newSalt, credential: await deriveCredential(newPassword, newSalt) };
  cookieFrom(await post({ ...setup, ...next, name: '替换' }));
  assert.equal(await versions(), journal.length + 1);
  assert.equal(injected(await (await get('/')).text()).name, '晨间歌单');
  assert.deepEqual(await (await get('/s/1')).json(), [
    ['旧版保留曲', '歌手', '', 'zh', 'ready', ['民谣']]
  ]);
  assert.equal((await get(sessionPath, oldCookie)).status, 401);
  const oldPassword = await deriveCredential(password, newSalt);
  assert.equal((await post({ ...login, salt: newSalt, credential: oldPassword })).status, 403);
  cookieFrom(await post({ ...login, ...next }));
  assert.equal(await versions(), journal.length + 1);
  console.log('PASS v1 password recovery upgrades once, preserves the site and revokes old access');
}, upgradedModules);

await run(async ({ db, get, post, mutate }) => {
  const cookie = cookieFrom(await post(setup));
  const path = '/api/admin/songs';
  const tricky = '</script><script>alert(1)</script>$&';
  await db
    .prepare('UPDATE site_settings SET announcement=?,template=? WHERE id=1')
    .bind(tricky, '想听 {歌名} - {原唱} ({版本})')
    .run();
  const list = async (q = '') => (await get(path + q, cookie)).json();
  const head = async () => injected(await (await get('/')).text()).catalog;
  const body = {
    title: 'Ａ Song',
    artist: 'Eva',
    version: '',
    language: 'en',
    status: 'learning',
    isPublic: true,
    tags: 'Rock、民谣',
    notes: '私密'
  };
  const first = { action: 'save', revision: 0, song: body };
  assert.equal((await get(path)).status, 401);
  assert.equal((await mutate(first)).status, 401);
  assert.equal((await mutate(first, cookie, 'https://bad.invalid')).status, 403);
  const send = async (data, status = 200) => {
    const r = await mutate(data, cookie);
    const result = await r.json();
    assert.equal(r.status, status, JSON.stringify(result));
    return result;
  };
  await send({ ...first, song: { ...body, status: 'invalid' } }, 400);
  await send(first);
  const html = await (await get('/')).text();
  assert.ok(!html.includes('<script>alert(1)'));
  assert.equal(injected(html).announcement, tricky);
  assert.equal(injected(html).template, '想听 {歌名} - {原唱} ({版本})');
  assert.equal((await get('/s/01')).status, 404);
  assert.equal((await get('/s/1/1')).status, 404);
  assert.match((await get(path, cookie)).headers.get('cache-control'), /private, no-store/);
  assert.equal((await list('?q=a%20song&status=learning&visibility=public')).count, 1);
  assert.equal((await list('?q=Eva&status=paused')).count, 0);
  assert.equal((await list('?q=私密')).count, 0);
  const song = (await list('?q=ROCK')).songs[0];
  assert.equal(song.notes, '私密');
  const ids = [song.id];
  await send({ action: 'hide', ids: [...ids, crypto.randomUUID()], revision: 1 }, 409);
  assert.equal((await list()).songs[0].isPublic, true);
  assert.deepEqual(await head(), { count: 1, revision: 1, parts: 1, format: 2 });
  const snap = await get('/s/1');
  assert.match(snap.headers.get('cache-control'), /immutable/);
  const visible = await snap.json();
  assert.deepEqual(visible, [[body.title, 'Eva', '', 'en', 'learning', ['Rock', '民谣']]]);
  await send({ ...first, revision: 1, song: { ...body, title: 'a  song' } }, 409);
  const live = {
    ...first,
    revision: 1,
    song: { ...body, version: 'Live', isPublic: false, tags: 'rock' }
  };
  await send(live, 422);
  await send({ ...live, confirmed: true });
  const all = await list('?ids=1');
  assert.equal(all.ids.length, 2);
  assert.equal((await list('?visibility=hidden')).songs[0].tags[0], 'Rock');
  await send({ action: 'addTags', revision: 2, ids: all.ids, value: '1,2,3,4,5,6,7' }, 400);
  assert.equal((await list('?visibility=hidden')).songs[0].tags.length, 1);
  await send({ action: 'addTags', revision: 2, ids: all.ids, value: '流行' });
  await send({ action: 'removeTags', revision: 3, ids: all.ids, value: 'ROCK' });
  assert.deepEqual((await (await get('/s/4')).json())[0][5], ['民谣', '流行']);
  const responses = await Promise.all(
    ['ready', 'paused'].map((value) => mutate({ action: 'status', revision: 4, ids, value }, cookie))
  );
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  await send({ action: 'hide', revision: 5, ids });
  assert.equal((await head()).count, 0);
  assert.deepEqual(await (await get('/s/1')).json(), visible);
  await db
    .prepare("UPDATE snapshot_parts SET created_at=unixepoch()-3601 WHERE key='catalog' AND revision=1")
    .run();
  await send({ action: 'show', revision: 6, ids });
  assert.equal((await get('/s/1')).status, 404);
  assert.equal((await get('/s/5')).status, 200);
  await send({ action: 'save', revision: 7, song: { ...body, id: song.id, title: '改名' } });
  assert.equal((await (await get('/s/8')).json())[0][0], '改名');
  await db
    .prepare(
      "CREATE TRIGGER fail BEFORE INSERT ON snapshot_parts BEGIN SELECT RAISE(ABORT,'test rollback'); END"
    )
    .run();
  await send({ action: 'status', value: 'paused', revision: 8, ids: all.ids }, 503);
  assert.equal((await head()).revision, 8);
  assert.equal((await list('?status=learning')).count, 2);
  assert.deepEqual((await (await get('/s/8')).json())[0][4], 'learning');
  await db.prepare('DROP TRIGGER fail').run();
  await send({ action: 'save', revision: 8, song: { ...body, title: 'A later', tags: '' } });
  assert.deepEqual(
    (await list()).songs.map((s) => s.title),
    ['改名', body.title, 'A later']
  );
  assert.deepEqual(
    (await (await get('/s/9')).json()).map((s) => s[0]),
    ['改名', 'A later']
  );
  await send({ action: 'delete', revision: 9, ids: (await list('?ids=1')).ids });
  assert.equal((await head()).parts, 0);
  assert.equal((await list()).total, 0);
  assert.equal((await get('/s/10')).status, 404);
  console.log(
    'PASS authorization, duplicate rules, private fields, tags, entry order, atomic failure, concurrent saves and retained snapshots'
  );
});

for (const repeat of [1, 9])
  await run(async ({ db, post, get, mutate }) => {
    const cookie = cookieFrom(await post(setup));
    await db.batch(catalogFixture(repeat).map((sql) => db.prepare(sql)));
    const page = async (q) => (await get('/api/admin/songs?' + q, cookie)).json();
    const { ids } = await page('ids=1');
    assert.equal(ids.length, 5020);
    assert.equal((await page('page=167&visibility=public')).songs.length, 20);
    assert.equal((await page('ids=1&visibility=hidden')).ids.length, 20);
    const filtered = await page('ids=1&visibility=public&status=paused&q=Live%20House');
    assert.equal(filtered.ids.length, 500);
    const start = performance.now();
    const result = await mutate({ revision: 0, action: 'addTags', ids, value: '演唱会' }, cookie);
    assert.equal(result.status, 200, await result.text());
    const elapsed = Math.round(performance.now() - start);
    const homeHtml = await (await get('/')).text();
    const catalog = injected(homeHtml).catalog;
    const prefetched = [];
    firstStyle(homeHtml, undefined, prefetched);
    assert.deepEqual(prefetched, ['/s/1', '/s/1/1']);
    assert.equal(catalog.count, 5000);
    assert.equal(catalog.parts, repeat === 1 ? 2 : 7);
    const songs = [];
    let bytes = 0;
    for (let part = 0; part < catalog.parts; part++) {
      const response = await get('/s/1' + (part ? '/' + part : ''));
      assert.equal(response.status, 200);
      const raw = await response.text();
      assert.doesNotMatch(raw, /隐藏曲目|后台私密备注/);
      const size = Buffer.byteLength(raw);
      assert.ok(size < 321000);
      bytes += size;
      songs.push(...JSON.parse(raw));
    }
    assert.equal(songs.length, 5000);
    assert.ok(
      songs.every(
        (song, i) => song[0].endsWith(String(i + 1).padStart(4, '0')) && song[5].includes('演唱会')
      )
    );
    console.log(
      'PASS 5000 songs',
      catalog.parts,
      'parts',
      bytes,
      'bytes, local batch + publish',
      elapsed,
      'ms'
    );
  });

await run(async ({ db, get, post, send, mutate }) => {
  const cookie = cookieFrom(await post(setup));
  const admin = async () => (await (await get(dashboard, cookie)).json()).settings;
  const head = async () => injected(await (await get('/')).text());
  const bytes = Buffer.from(
    'UklGRjAAAABXRUJQVlA4ICQAAABwAQCdASoBAAEAAgA0JYwCdAGIQAD+8Lpoq9XmVWGEwOwAAAA=',
    'base64'
  );
  const save = async (settings, photo, status = 200) => {
    const form = new FormData();
    form.set('settings', JSON.stringify(settings));
    if (photo) form.set('avatar', new Blob([photo], { type: 'image/webp' }), 'avatar.webp');
    const response = await send('/api/admin/settings', form, cookie);
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return data;
  };
  const start = await admin();
  assert.equal((await send('/api/admin/settings', new FormData())).status, 401);
  assert.equal((await get('/api/admin/import')).status, 401);
  assert.equal((await send('/api/admin/import', '{}', cookie, 'https://bad.invalid')).status, 403);
  await save({ ...start, link: 'javascript:alert(1)' }, null, 400);
  await save({ ...start, template: '{版本}' }, null, 400);
  await save(start, Buffer.alloc(65537), 400);
  const site = await save(
    {
      ...start,
      name: '秋日歌单',
      mode: 'dark',
      theme: 'plum',
      link: 'https://example.org',
      description: '</script>$&'
    },
    bytes
  );
  assert.equal(site.avatar, createHash('sha256').update(bytes).digest('hex'));
  const photo = await get('/avatar/' + site.avatar);
  assert.equal(photo.status, 200);
  assert.match(photo.headers.get('cache-control'), /immutable/);
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), bytes);
  await save(start, null, 409);
  await save(site, Buffer.from('bad'), 400);
  assert.deepEqual(await admin(), site);
  assert.equal((await head()).avatar, site.avatar);
  assert.equal((await head()).description, '</script>$&');
  assert.equal((await head()).settingsVersion, undefined);
  assert.equal(firstStyle(await (await get('/')).text()).theme, 'plum');
  const api = '/api/admin/import';
  const playlist = api + '/playlist';
  const invalid = JSON.stringify({ link: 'https://example.invalid/playlist?id=1' });
  assert.equal((await send(playlist, invalid)).status, 401);
  assert.equal((await send(playlist, invalid, cookie, 'https://example.invalid')).status, 403);
  const rejected = await send(playlist, invalid, cookie);
  assert.equal(rejected.status, 400);
  assert.match(rejected.headers.get('cache-control'), /no-store/);
  assert.equal((await send(playlist, JSON.stringify({ ids: Array(101).fill(1) }), cookie)).status, 400);
  const upload = async (input, status = 200) => {
    const res = await send(api, JSON.stringify(input), cookie);
    const data = await res.json();
    assert.equal(res.status, status, JSON.stringify(data));
    return data;
  };
  const job = { job: crypto.randomUUID(), revision: 0 };
  const chunk = { ...job, part: 0, songs: songsForImport(1, 250) };
  await upload({ ...chunk, songs: [{ ...chunk.songs[0], language: 'bad' }] }, 400);
  await upload({ ...chunk, songs: songsForImport(1, 251) }, 400);
  await upload(chunk);
  await upload(chunk);
  await upload({ ...chunk, songs: songsForImport(2, 250) }, 409);
  await upload({ ...job, parts: 2, count: 500 }, 409);
  assert.equal((await head()).catalog.revision, 0);
  assert.equal((await (await get(api, cookie)).json()).total, 0);
  for (let i = 1; i < 12; i++)
    await upload({ ...job, part: i, songs: songsForImport(1 + i * 250, 250) });
  const first = { ...job, count: 3000, parts: 12 };
  assert.equal((await head()).catalog.count, 0);
  const receipt = await upload(first);
  assert.deepEqual(await upload(first), receipt);
  assert.equal((await head()).catalog.count, 3000);
  const page = await (await get(api + '?page=12', cookie)).json();
  assert.equal(page.songs.length, 250);
  assert.ok(page.songs.every((s) => s.tags.includes('Rock') && s.notes.startsWith('仅供后台')));
  const conflict = { job: crypto.randomUUID(), revision: 1 };
  await upload({ ...conflict, part: 0, songs: songsForImport(3000, 2) });
  await upload({ ...conflict, parts: 1, count: 2 }, 409);
  assert.equal((await (await get(api, cookie)).json()).total, 3000);
  const second = { job: crypto.randomUUID(), revision: 1 };
  for (let i = 0; i < 8; i++)
    await upload({ ...second, part: i, songs: songsForImport(3001 + i * 250, 250) });
  assert.equal((await head()).catalog.count, 3000);
  await upload({ ...second, parts: 8, count: 2000 });
  const full = await head();
  assert.equal(full.catalog.revision, 2);
  assert.equal(full.catalog.count, 5000);
  assert.equal(full.avatar, site.avatar);
  assert.equal(full.catalog.parts, 2);
  const rows = [];
  let snapshotBytes = 0;
  for (let i = 0; i < full.catalog.parts; i++) {
    const response = await get('/s/2' + (i ? '/' + i : ''));
    assert.match(response.headers.get('cache-control'), /immutable/);
    const body = await response.text();
    assert.doesNotMatch(body, /仅供后台/);
    snapshotBytes += Buffer.byteLength(body);
    rows.push(...JSON.parse(body));
  }
  assert.equal(rows.length, 5000);
  const ids = new Set();
  for (let i = 0; i < 20; i++) {
    const data = await (await get(api + '?page=' + (i + 1), cookie)).json();
    assert.equal(data.revision, 2);
    assert.equal(data.songs.length, 250);
    const expected = songsForImport(i * 250 + 1, 250);
    for (const [j, song] of data.songs.entries()) {
      ids.add(song.id);
      assert.equal(song.title, expected[j].title);
      assert.equal(song.notes, expected[j].notes);
      assert.deepEqual(rows[i * 250 + j], [
        song.title,
        song.artist,
        song.version,
        song.language,
        song.status,
        song.tags
      ]);
    }
  }
  assert.equal(ids.size, 5000);
  console.log('PASS 5000 exported songs match two public snapshot parts,', snapshotBytes, 'bytes');
  const stale = { job: crypto.randomUUID(), revision: 2 };
  await upload({ ...stale, part: 0, songs: songsForImport(5001, 1) });
  assert.equal(
    (await mutate({ action: 'hide', ids: [page.songs[0].id], revision: 2 }, cookie)).status,
    200
  );
  await upload({ ...stale, parts: 1, count: 1 }, 409);
  const tagOrder = { job: crypto.randomUUID(), revision: 3 };
  const [tagged, untagged] = songsForImport(5001, 2);
  await upload({
    ...tagOrder,
    part: 0,
    songs: [
      { ...tagged, tags: '流行、ROCK、民谣' },
      { ...untagged, tags: '' }
    ]
  });
  await upload({ ...tagOrder, parts: 1, count: 2 });
  const tail = (await (await get(api + '?page=21', cookie)).json()).songs;
  assert.deepEqual(
    tail.map((s) => s.tags),
    [['Rock', '民谣', '流行'], []]
  );
  const latestPart = await (await get('/s/4/1')).json();
  assert.deepEqual(
    latestPart.slice(-2).map((row) => row[5]),
    [['Rock', '民谣', '流行'], []]
  );
  const before = (await head()).catalog;
  await db.prepare('UPDATE media SET created_at=0').run();
  await save({ ...site, avatar: null, template: '{歌名} - {原唱} {版本}' });
  assert.deepEqual((await head()).catalog, before);
  assert.equal((await head()).avatar, null);
  assert.equal((await get('/avatar/' + site.avatar)).status, 200);
  assert.equal(await db.prepare('SELECT count(*) n FROM songs').first('n'), 5002);
  console.log(
    'PASS settings, avatar rollback, 3000 + 2000 imports, staged retries, deduplication, conflicts and snapshots'
  );
});

await run(async ({ db, send, post, get, tables, mutate }) => {
  const api = '/api/wishes';
  const inbox = '/api/admin/wishes';
  const jsonBody = (data) => new Blob([JSON.stringify(data)], { type: 'application/json' });
  const wish = { title: '春の歌', artist: '歌手', nickname: '私密昵称', message: '后台留言</script>' };
  const submit = (data = wish, origin) => send(api, jsonBody(data), '', origin);
  assert.equal((await submit()).status, 503);
  assert.equal(await tables(), 0);
  assert.equal((await get(inbox)).status, 401);
  assert.equal((await send(inbox, jsonBody({}))).status, 401);
  const cookie = cookieFrom(await post(setup));
  const admin = async () => (await get(dashboard, cookie)).json();
  const state = async () => injected(await (await get('/')).text());
  const list = async (status = 'pending', page = 1) =>
    (await get(inbox + '?status=' + status + '&page=' + page, cookie)).json();
  const review = (id, action, options = {}) => send(inbox, jsonBody({ id, action, ...options }), cookie);
  const settings = async (wishes) => {
    const body = new FormData();
    body.set('settings', JSON.stringify({ ...(await admin()).settings, wishes }));
    const res = await send('/api/admin/settings', body, cookie);
    assert.equal(res.status, 200);
    assert.equal((await state()).wishes, wishes);
  };
  assert.equal((await state()).wishes, false);
  assert.equal((await submit()).status, 403);
  assert.equal(await db.prepare('SELECT count(*) n FROM rate_limits').first('n'), 0);
  await settings(true);
  assert.equal((await submit(wish, 'https://wrong.invalid')).status, 403);
  assert.equal((await send(inbox, jsonBody({}), cookie, 'https://wrong.invalid')).status, 403);
  assert.equal((await send(api, 'bad')).status, 415);
  assert.equal((await submit({ title: ' ' })).status, 400);
  assert.equal((await submit({ title: 'X', language: 'bad' })).status, 400);
  assert.equal((await submit({ title: 'X', message: 'a'.repeat(8193) })).status, 413);
  assert.equal((await get(inbox + '?status=no', cookie)).status, 400);
  const last = await db.prepare('SELECT * FROM app_migrations ORDER BY idx DESC LIMIT 1').first();
  await db.prepare('DELETE FROM app_migrations WHERE idx=?').bind(last.idx).run();
  assert.equal((await submit()).status, 503);
  assert.equal((await review('any', 'refuse')).status, 409);
  assert.equal((await list()).counts.all, 0);
  assert.equal(await db.prepare('SELECT count(*) n FROM rate_limits').first('n'), 0);
  await db
    .prepare('INSERT INTO app_migrations(idx,tag,checksum) VALUES(?,?,?)')
    .bind(last.idx, last.tag, last.checksum)
    .run();
  const attempts = await Promise.all(Array.from({ length: 8 }, () => submit()));
  assert.deepEqual(attempts.map((r) => r.status).sort(), [204, 204, 204, 429, 429, 429, 429, 429]);
  assert.ok(attempts.every((r) => r.headers.get('cache-control') === 'no-store'));
  assert.equal(await db.prepare('SELECT count FROM rate_limits').first('count'), 3);
  const pending = await list();
  assert.deepEqual(pending.counts, { pending: 3, accepted: 0, refused: 0, all: 3 });
  assert.equal((await admin()).pendingWishes, 3);
  const [one, two, three] = pending.rows;
  assert.equal(one.language, null);
  assert.equal(one.message, wish.message);
  await settings(false);
  assert.equal((await submit()).status, 403);
  assert.equal((await state()).catalog.revision, 0);
  await db
    .prepare(
      "CREATE TRIGGER block_wish BEFORE INSERT ON snapshot_parts BEGIN SELECT RAISE(ABORT,'test rollback'); END"
    )
    .run();
  assert.equal((await review(one.id, 'accept')).status, 503);
  assert.equal((await list()).counts.pending, 3);
  assert.equal(await db.prepare('SELECT count(*) n FROM songs').first('n'), 0);
  await db.prepare('DROP TRIGGER block_wish').run();
  const accepted = await Promise.all([review(one.id, 'accept'), review(one.id, 'accept')]);
  assert.deepEqual(accepted.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await state()).catalog.revision, 1);
  assert.equal((await state()).wishes, false);
  const snapshot = await (await get('/s/1')).text();
  assert.deepEqual(JSON.parse(snapshot), [[wish.title, wish.artist, '', 'ja', 'learning', []]]);
  assert.doesNotMatch(snapshot + (await (await get('/')).text()), /私密昵称|后台留言/);
  assert.equal((await (await review(two.id, 'accept')).json()).result, 'linked');
  assert.equal((await state()).catalog.revision, 1);
  assert.equal((await review(three.id, 'refuse')).status, 200);
  assert.equal((await review(three.id, 'accept')).status, 409);
  assert.deepEqual((await list('all')).counts, { pending: 0, accepted: 2, refused: 1, all: 3 });
  assert.ok((await list('accepted')).rows.every((r) => r.songTitle === wish.title));
  assert.equal((await review(one.id, 'delete')).status, 200);
  assert.equal((await review(one.id, 'delete')).status, 409);
  assert.equal(await db.prepare('SELECT count(*) n FROM songs').first('n'), 1);
  const { id } = await db.prepare('SELECT id FROM songs').first();
  assert.equal((await mutate({ revision: 1, action: 'hide', ids: [id] }, cookie)).status, 200);
  await settings(true);
  await db.prepare('UPDATE rate_limits SET reset_at=0').run();
  for (const data of [wish, { title: wish.title }, { title: '新曲', language: 'yue' }])
    assert.equal((await submit(data)).status, 204);
  const next = (await list()).rows;
  const exact = next.find((r) => r.artist);
  const loose = next.find((r) => !r.artist && r.title === wish.title);
  const song = next.find((r) => r.title === '新曲');
  assert.equal((await (await review(exact.id, 'accept')).json()).result, 'linked');
  assert.equal((await state()).catalog.count, 0);
  const choice = await (await review(loose.id, 'accept')).json();
  assert.equal(choice.result, 'choose');
  assert.equal(choice.matches[0].isPublic, false);
  assert.equal((await review(loose.id, 'link', { songId: 'not-found' })).status, 409);
  assert.equal((await review(loose.id, 'link', { songId: id })).status, 200);
  assert.equal((await state()).catalog.revision, 2);
  assert.equal((await review(song.id, 'accept')).status, 200);
  assert.deepEqual(await (await get('/s/3')).json(), [['新曲', '', '', 'yue', 'learning', []]]);
  assert.equal((await mutate({ revision: 3, action: 'delete', ids: [id] }, cookie)).status, 200);
  assert.ok((await list('accepted')).rows.some((row) => row.songTitle === null));
  await db
    .prepare(
      "WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<31) INSERT INTO requests(id,song_title,created_at) SELECT 'id'||i,'title'||i,unixepoch() FROM n"
    )
    .run();
  assert.equal((await list()).rows.length, 30);
  assert.equal((await list('pending', 2)).rows.length, 1);
  console.log(
    'PASS wish switch, schema guard, anonymous submissions, atomic limit, moderation, privacy, deduplication, rollback and pagination'
  );
});
