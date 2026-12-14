import { database, missingTable } from '#lib/server/db/client';

export async function GET() {
  try {
    const row = await database()
      .prepare("SELECT bytes FROM media WHERE name = 'avatar'")
      .first<{ bytes: number[] }>();
    if (row)
      return new Response(new Uint8Array(row.bytes), { headers: { 'content-type': 'image/webp' } });
  } catch (error) {
    if (!missingTable(error, 'media')) throw error;
  }
  return new Response(null, { status: 404 });
}
