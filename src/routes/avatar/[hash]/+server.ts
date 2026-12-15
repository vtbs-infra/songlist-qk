import { database, missingTable } from '#lib/server/db/client';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
  if (/^[a-f0-9]{64}$/.test(params.hash)) {
    try {
      const row = await database()
        .prepare('SELECT bytes,mime FROM media WHERE name=?')
        .bind(params.hash)
        .first<{ bytes: number[]; mime: string }>();
      if (row)
        return new Response(new Uint8Array(row.bytes), {
          headers: {
            'content-type': row.mime,
            'x-content-type-options': 'nosniff',
            'cache-control': 'public, max-age=31536000, immutable'
          }
        });
    } catch (e) {
      if (!missingTable(e, 'media')) throw e;
    }
  }
  return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });
};
