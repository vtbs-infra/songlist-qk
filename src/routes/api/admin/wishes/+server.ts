import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { InvalidSong } from '#lib/server/catalog';
import { quotaMessage } from '#lib/server/db/quota';
import { schemaCurrent } from '#lib/server/db/migrate';
import { inbox, review } from '#lib/server/wishes';

function failure(e: unknown) {
  if (e instanceof InvalidSong) return json({ message: e.message }, { status: e.status });
  if (/snapshots\.body|songs\.dedupe_key/.test(String(e)))
    return json({ message: '愿望或曲库已变更，请刷新后重试' }, { status: 409 });
  return json({ message: quotaMessage(e) ?? '愿望单暂不可用，请刷新后重试' }, { status: 503 });
}
export const GET: RequestHandler = async ({ url }) => {
  try {
    return json(await inbox(url.searchParams));
  } catch (e) {
    return failure(e);
  }
};
export const POST: RequestHandler = async ({ request }) => {
  if (Number(request.headers.get('content-length')) > 4096)
    return json({ message: '提交内容过长' }, { status: 413 });
  try {
    if (!(await schemaCurrent())) throw new InvalidSong('请重新登录以完成升级', 409);
    return json(await review((await request.json().catch(() => null)) as Parameters<typeof review>[0]));
  } catch (e) {
    return failure(e);
  }
};
