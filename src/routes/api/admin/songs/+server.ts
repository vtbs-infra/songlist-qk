import { quotaMessage } from '#lib/server/db/quota';
import { json } from '@sveltejs/kit';
import { InvalidSong, listSongs, publish, type Mutation } from '#lib/server/catalog';
import type { RequestHandler } from './$types';

function failure(error: unknown) {
  if (error instanceof InvalidSong) return json({ message: error.message }, { status: error.status });
  const message = quotaMessage(error);
  if (message) return json({ message }, { status: 503 });
  const reason = String(error);
  if (reason.includes('songs.dedupe_key'))
    return json({ message: '已有同名、同原唱和同版本的曲目，请修改或编辑原曲目。' }, { status: 409 });
  if (reason.includes('songs.public_json'))
    return json({ message: '操作后有曲目超过 8 个标签，本次没有修改。' }, { status: 400 });
  if (reason.includes('snapshots.body'))
    return json({ message: '曲库已变更，请刷新后重试。' }, { status: 409 });
  console.error('Catalog operation failed', reason);
  return json({ message: '曲库暂不可用，请刷新确认后重试。' }, { status: 503 });
}

export const GET: RequestHandler = async ({ url }) => {
  try {
    return json(await listSongs(url.searchParams));
  } catch (e) {
    return failure(e);
  }
};
export const POST: RequestHandler = async ({ request }) => {
  if (Number(request.headers.get('content-length')) > 500000)
    return json({ message: '提交内容过长' }, { status: 413 });
  try {
    const input = await request.json().catch(() => null);
    return json({ revision: await publish(input as Mutation) });
  } catch (e) {
    return failure(e);
  }
};
