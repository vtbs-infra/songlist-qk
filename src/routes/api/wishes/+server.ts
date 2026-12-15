import { json } from '@sveltejs/kit';
import { createHash } from 'node:crypto';
import type { RequestHandler } from './$types';
import { cleanWish } from '#lib/domain/wishes';
import { database } from '#lib/server/db/client';
import { schemaCurrent } from '#lib/server/db/migrate';

const limit = 8192;
const oversized = Symbol('oversized');
const unavailable = '愿望单暂时不可用，请稍后再试';

async function read(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(limit);
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (length + value.length > limit) {
      await reader.cancel();
      return oversized;
    }
    bytes.set(value, length);
    length += value.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))) as unknown;
}

export const POST: RequestHandler = async ({ request, url, setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store' });
  const fail = (status: number, message: string) => json({ message }, { status });
  if (request.headers.get('origin') !== url.origin) return fail(403, '请从歌单页面提交');
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    return fail(415, '请求格式有误');
  if (Number(request.headers.get('content-length')) > limit) return fail(413, '提交内容过长');
  let wish;
  try {
    const data = await read(request);
    if (data === oversized) return fail(413, '提交内容过长');
    wish = cleanWish(data);
  } catch (e) {
    return fail(
      400,
      e instanceof SyntaxError ? '请求格式有误' : (e as Error).message || '请检查愿望内容'
    );
  }
  try {
    if (!(await schemaCurrent())) return fail(503, unavailable);
    const db = database();
    const key = createHash('sha256')
      .update('wish/' + (request.headers.get('cf-connecting-ip') || 'local'))
      .digest('hex');
    const id = crypto.randomUUID();
    // D1 executes the gate, insert and counter update in one transaction. Rejected
    // submissions never increment counters or spend another row write on the inbox.
    const [site, inserted] = await db.batch<Record<string, unknown>>([
      db.prepare('SELECT wishes FROM site_settings WHERE id=1'),
      db
        .prepare(
          `INSERT INTO requests(id,song_title,artist,language,message,requester_name,created_at)
       SELECT ?,?,?,?,?,?,unixepoch() WHERE EXISTS(SELECT 1 FROM site_settings WHERE id=1 AND wishes=1)
       AND NOT EXISTS(SELECT 1 FROM rate_limits WHERE key=? AND reset_at>unixepoch() AND count>=3)
       RETURNING id`
        )
        .bind(id, wish.title, wish.artist, wish.language, wish.message, wish.nickname, key),
      db
        .prepare(
          `INSERT INTO rate_limits(key,count,reset_at)
       SELECT ?,1,unixepoch()+600 WHERE EXISTS (SELECT 1 FROM requests WHERE id=?)
       ON CONFLICT(key) DO UPDATE SET
       count=CASE WHEN reset_at<=unixepoch() THEN 1 ELSE count+1 END,
       reset_at=CASE WHEN reset_at<=unixepoch() THEN excluded.reset_at ELSE reset_at END`
        )
        .bind(key, id),
      db
        .prepare(
          `DELETE FROM rate_limits WHERE key IN
      (SELECT key FROM rate_limits WHERE reset_at<=unixepoch() LIMIT 10)
      AND EXISTS(SELECT 1 FROM requests WHERE id=?)`
        )
        .bind(id)
    ]);
    if (!site.results[0]?.wishes) return fail(403, '愿望单已关闭');
    if (!inserted.results.length) return fail(429, '同一网络每 10 分钟最多提交 3 条愿望，请稍后再试');
    return new Response(null, { status: 204 });
  } catch {
    return fail(503, unavailable);
  }
};
