import { json } from '@sveltejs/kit';
import { publicSite } from '#lib/server/site';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () =>
  json(await publicSite(), { headers: { 'cache-control': 'no-store' } });
