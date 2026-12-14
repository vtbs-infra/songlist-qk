import { database, missingTable } from '#lib/server/db/client';
import { cached } from '#lib/server/cache';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) =>
  cached(url, async () => {
    try {
      const row = await database()
        .prepare("SELECT body FROM snapshots WHERE key='catalog'")
        .first<{ body: string }>();
      return new Response(row?.body ?? '[]', { headers: { 'content-type': 'application/json' } });
    } catch (error) {
      if (!missingTable(error, 'snapshots')) throw error;
      return Response.json([], { headers: { 'cache-control': 'no-store' } });
    }
  });
