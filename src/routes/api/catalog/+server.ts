import { db, missingTable } from '#lib/server/db/client';
import { cached } from '#lib/server/cache';
import { snapshots } from '#lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) =>
  cached(url, async () => {
    try {
      const row = await db()
        .select({ body: snapshots.body })
        .from(snapshots)
        .where(eq(snapshots.key, 'catalog'))
        .get();
      return new Response(row?.body ?? '[]', { headers: { 'content-type': 'application/json' } });
    } catch (error) {
      if (!missingTable(error, 'snapshots')) throw error;
      return Response.json(
        { state: 'uninitialized' },
        { status: 503, headers: { 'cache-control': 'no-store' } }
      );
    }
  });
