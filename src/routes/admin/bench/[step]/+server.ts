import { error, json } from '@sveltejs/kit';
import { authorized, benchCookie } from '#lib/server/auth';
import { database } from '#lib/server/db/client';
import { cached } from '#lib/server/cache';
import { batches, counts, groupSize, partSize, splitAt, type Stats } from '#lib/bench';
import type { RequestHandler } from './$types';

const privateCache = 'private, no-store';
const encoder = new TextEncoder();
function stats(results: D1Result[]): Stats {
  return results.reduce((total, { meta }) => ({
    sqlMs: total.sqlMs + (meta.timings?.sql_duration_ms ?? meta.duration),
    read: total.read + meta.rows_read,
    written: total.written + meta.rows_written,
    statements: total.statements + 1
  }), { sqlMs: 0, read: 0, written: 0, statements: 0 });
}

async function insert(request: Request, size: number) {
  if (!batches.includes(size)) error(400, '批次超出范围');
  const input = await request.json().catch(() => error(400, '无效的批次'));
  if (!input || typeof input !== 'object' || !('offset' in input) || !('songs' in input)) error(400);
  const { offset, songs } = input;
  if (typeof offset !== 'number' || !Number.isInteger(offset) || offset < 0 || offset + size > 5000 ||
      !Array.isArray(songs) || songs.length !== size) error(400, '批次大小不符');
  const db = database();
  const statements = [];
  for (let i = 0; i < size; i += groupSize) {
    const args: (number | string)[] = [];
    for (let j = i; j < i + groupSize; j++) {
      const song = songs[j];
      if (typeof song?.id !== 'string' || typeof song.title !== 'string') error(400, '无效曲目');
      const body = JSON.stringify(song);
      if (body.length > 600) error(400, '单条数据过大');
      args.push(offset + j, body);
    }
    statements.push(db.prepare('INSERT INTO phase0_bench_songs(pos, body) VALUES ' +
      Array(groupSize).fill('(?,?)').join(',')).bind(...args));
  }
  return json(stats(await db.batch(statements)));
}

async function generate(method: string, count: number, part = 0, version?: string) {
  const db = database();
  const sliced = method === 'part';
  if (sliced ? count !== partSize || part < 0 || part > 4 : !counts.includes(count) && count !== 4000) {
    error(400, '快照大小超出范围');
  }
  const first = part * count;
  const name = version ? version + '-' + part : sliced ? 'part-' + part : 'snapshot-' + count;
  // Make stale or mixed reads visible by changing the order within each v2 shard.
  const source = 'SELECT body FROM phase0_bench_songs WHERE pos >= ? AND pos < ? ORDER BY pos' +
    (version === 'v2' ? ' DESC' : '');
  const results: D1Result[] = [];
  if (method === 'js') {
    const read = await db.prepare(source).bind(first, first + count).all<{body: string}>();
    if (read.results.length !== count) error(409, '曲目数量不足');
    // Deliberately include parsing and serialization in the Worker baseline.
    const body = JSON.stringify(read.results.map(row => JSON.parse(row.body)));
    if (encoder.encode(body).length > splitAt) error(413, '请使用分片');
    results.push(read, await db.prepare('INSERT OR REPLACE INTO phase0_bench_objects VALUES (?,?)')
      .bind(name, body).run());
  } else {
    // Assemble canonical JSON rows inside SQLite, without pulling 5,000 rows into JS.
    const write = await db.prepare(`INSERT OR ${version ? 'IGNORE' : 'REPLACE'} INTO phase0_bench_objects(name, body)
      SELECT ?, '[' || group_concat(body, ',') || ']' FROM (${source})
      HAVING count(*) = ? AND sum(length(CAST(body AS BLOB))) + count(*) + 1 <= ?`)
      .bind(name, first, first + count, count, splitAt).run();
    if (!version && write.meta.changes !== 1) error(409, '数据不完整或需要分片');
    results.push(write);
  }
  const size = await db.prepare('SELECT length(CAST(body AS BLOB)) AS bytes FROM phase0_bench_objects WHERE name=?')
    .bind(name).all<{bytes: number}>();
  if (!size.results.length) error(409, '数据不完整或需要分片');
  return json({ ...stats([...results, size]), bytes: size.results[0].bytes });
}

async function readObject(name: string, media = false) {
  const result = await database().prepare('SELECT body FROM phase0_bench_objects WHERE name=?')
    .bind(name).all<{body: string | number[]}>();
  if (!result.results.length) error(404, '测试数据不存在');
  const body = result.results[0].body;
  return new Response(typeof body === 'string' ? body : new Uint8Array(body), {
    headers: {
      'content-type': name.startsWith('chunk-') ? 'application/octet-stream' : media ? 'image/webp' : 'application/json',
      'x-d1-stats': JSON.stringify(stats([result]))
    }
  });
}

async function operation(request: Request, url: URL, step: string) {
  const db = database();
  if (step === 'setup') {
    // Fixed, disposable tables. Never issue writes to the application schema.
    const result = await db.batch([
      db.prepare('CREATE TABLE IF NOT EXISTS phase0_bench_songs(pos INTEGER PRIMARY KEY, body TEXT NOT NULL)'),
      db.prepare('CREATE TABLE IF NOT EXISTS phase0_bench_objects(name TEXT PRIMARY KEY, body BLOB NOT NULL)'),
      db.prepare('DELETE FROM phase0_bench_songs'),
      db.prepare('DELETE FROM phase0_bench_objects')
    ]);
    return json(stats(result));
  }
  if (step === 'clear') return json(stats([await db.prepare('DELETE FROM phase0_bench_songs').run()]));
  if (step === 'cleanup') {
    return json(stats(await db.batch([
      db.prepare('DROP TABLE IF EXISTS phase0_bench_songs'),
      db.prepare('DROP TABLE IF EXISTS phase0_bench_objects')
    ])));
  }
  const batch = /^batch-(100|250|500)$/.exec(step);
  if (batch) return insert(request, Number(batch[1]));
  const snapshot = /^(js|sql)-(3000|4000|5000)$/.exec(step);
  if (snapshot) return generate(snapshot[1], Number(snapshot[2]));
  const piece = /^(make|read)-part-([0-4])$/.exec(step);
  if (piece) return piece[1] === 'make' ? generate('part', partSize, Number(piece[2])) : readObject('part-' + piece[2]);
  const read = /^read-(3000|4000|5000)$/.exec(step);
  if (read) return readObject('snapshot-' + read[1]);
  const shard = /^(stage|read)-(v[12])-([0-4])$/.exec(step);
  if (shard) return shard[1] === 'stage' ? generate('part', partSize, Number(shard[3]), shard[2])
    : readObject(shard[2] + '-' + shard[3]);
  if (step === 'active') return readObject('active');
  if (step === 'activate-v1' || step === 'activate-v2') {
    // Check completeness and compare-and-swap the pointer in the same SQL statement.
    const version = step.slice(-2);
    const write = await db.prepare(`INSERT OR REPLACE INTO phase0_bench_objects(name, body)
      SELECT 'active', ? WHERE
        (SELECT count(*) FROM phase0_bench_objects WHERE name GLOB ?) = 5
        AND COALESCE((SELECT body FROM phase0_bench_objects WHERE name='active'), '') = ?`)
      .bind(version, version + '-[0-4]', version === 'v1' ? '' : 'v1').run();
    return new Response(String(write.meta.changes), { headers: { 'x-d1-stats': JSON.stringify(stats([write])) } });
  }
  if (step === 'publish-1' || step === 'publish-2') {
    const write = await db.prepare("INSERT OR REPLACE INTO phase0_bench_objects VALUES ('snapshot-probe',?)")
      .bind(step.slice(-1)).run();
    return json(stats([write]));
  }
  const chunk = /^(put|cache)-chunk-(64|96|128|target)-([0-9]|1[0-5])$/.exec(step);
  if (chunk?.[1] === 'put') {
    const limit = (chunk[2] === 'target' ? 64 : Number(chunk[2])) * 1024;
    const bytes = await request.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > limit) error(413);
    const write = await db.prepare('INSERT OR REPLACE INTO phase0_bench_objects VALUES (?,?)')
      .bind(step.slice(4), bytes).run();
    return json({ ...stats([write]), bytes: bytes.byteLength });
  }
  const cache = /^cache-(3000|5000|probe)$/.exec(step);
  if (cache || chunk) {
    const key = url.searchParams.get('key') ?? '';
    if (!/^[0-9a-f-]{36}$/.test(key)) error(400, '无效缓存编号');
    const cacheUrl = new URL('/__phase0/' + key + '/' + step, url);
    const response = await cached(cacheUrl, () => readObject(cache ? 'snapshot-' + cache[1] : step.slice(6)));
    if (response.headers.get('x-phase0-cache') === 'HIT') response.headers.delete('x-d1-stats');
    return response;
  }
  const image = /^(put|get)-(avatar|background)$/.exec(step);
  if (image) {
    if (image[1] === 'get') return readObject(image[2], true);
    const bytes = new Uint8Array(await request.arrayBuffer());
    const tag = (start: number) => String.fromCharCode(...bytes.slice(start, start + 4));
    if (tag(0) !== 'RIFF' || tag(8) !== 'WEBP') error(400, '需要 WebP 测试图片');
    const result = await db.prepare('INSERT OR REPLACE INTO phase0_bench_objects VALUES (?,?)')
      .bind(image[2], bytes.buffer).run();
    return json({ ...stats([result]), bytes: bytes.length });
  }
  error(404, '未知测试');
}

export const POST: RequestHandler = async ({ request, cookies, params, url }) => {
  if (request.headers.get('origin') !== url.origin || !authorized(cookies.get(benchCookie))) {
    error(403, '测试授权已过期，请重新登录');
  }
  const size = Number(request.headers.get('content-length') ?? 0);
  if (size > 900_000 || (!size && /^(batch|put)-/.test(params.step))) error(413, '测试数据大小超限');
  const response = await operation(request, url, params.step);
  response.headers.set('cache-control', privateCache);
  return response;
};
