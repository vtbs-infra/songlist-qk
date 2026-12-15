import { database, missingTable } from '#lib/server/db/client';
import type { RequestHandler } from './$types';

// This compatibility URL is mutable. Only versioned snapshots may use immutable caching.
export const GET: RequestHandler = async () => {
  let body: string | null = null;
  try {
    body = await database()
      .prepare("SELECT body FROM snapshots WHERE key='catalog'")
      .first<string>('body');
  } catch (error) {
    if (!missingTable(error, 'snapshots')) throw error;
  }
  return new Response(body ?? '[]', {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
  });
};
