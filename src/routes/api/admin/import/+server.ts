import { quotaMessage } from '#lib/server/db/quota';
import { json } from '@sveltejs/kit';
import { listSongs } from '#lib/server/catalog';
import { importError, upload } from '#lib/server/import';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
  const params = new URLSearchParams({ page: url.searchParams.get('page') || '1' });
  return json(await listSongs(params, 250));
};
export const POST: RequestHandler = async ({ request }) => {
  if (Number(request.headers.get('content-length')) > 1500000)
    return json({ message: '导入批次太大' }, { status: 413 });
  try {
    return json(await upload((await request.json().catch(() => null)) as Parameters<typeof upload>[0]));
  } catch (e) {
    const message = quotaMessage(e);
    if (message) return json({ message }, { status: 503 });
    const error = importError(e);
    if (error.status === 503) console.error('Import failed', String(e));
    return json({ message: error.message }, { status: error.status });
  }
};
