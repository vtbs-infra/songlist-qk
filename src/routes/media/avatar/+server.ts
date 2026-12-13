import { db, missingTable } from '#lib/server/db/client';
import { sql } from 'drizzle-orm';

export async function GET() {
  try {
    const row = await db().get<{ bytes: number[] }>(sql`SELECT bytes FROM media WHERE name = 'avatar'`);
    if (row) return new Response(new Uint8Array(row.bytes), { headers: { 'content-type': 'image/webp' } });
  } catch (error) {
    if (!missingTable(error, 'media')) throw error;
  }
  return new Response(null, { status: 404 });
}
