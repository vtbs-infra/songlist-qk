import { database, missingTable } from '#lib/server/db/client';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
  const valid = /^[1-9]\d{0,14}$/;
  const { revision, part } = params;
  const body =
    valid.test(revision) && (part === undefined || valid.test(part))
      ? await database()
          .prepare("SELECT body FROM snapshot_parts WHERE key='catalog' AND revision=? AND part=?")
          .bind(Number(revision), Number(part ?? 0))
          .first<string>('body')
          .catch((error) => {
            if (missingTable(error, 'snapshot_parts')) return null;
            throw error;
          })
      : null;
  if (body === null)
    return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(body, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=31536000, immutable'
    }
  });
};
