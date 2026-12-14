import { error } from '@sveltejs/kit';
import { DatabaseUnavailableError, getSiteAsset } from '$lib/server/db';
import type { RequestHandler } from './$types';

const decodeBase64 = (b64: string): Uint8Array => {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

export const GET: RequestHandler = async ({ params, request, platform }) => {
  if (params.key !== 'avatar') {
    error(404, 'Not found');
  }

  let asset: { mimeType: string; dataBase64: string; etag: string } | null;
  try {
    asset = await getSiteAsset(params.key, platform);
  } catch (err) {
    if (err instanceof DatabaseUnavailableError) {
      error(503, err.message);
    }
    throw err;
  }

  if (!asset) {
    error(404, 'Asset not found');
  }

  const etag = `"${params.key}-${asset.etag}"`;
  const ifNoneMatch = request.headers.get('if-none-match');
  if (ifNoneMatch === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800'
      }
    });
  }

  let bytes: Uint8Array;
  try {
    bytes = decodeBase64(asset.dataBase64);
  } catch {
    error(500, 'Asset data is corrupted');
  }

  return new Response(bytes.buffer as ArrayBuffer, {
    headers: {
      'Content-Type': asset.mimeType,
      'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
      ETag: etag
    }
  });
};
