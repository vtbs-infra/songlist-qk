import { json } from '@sveltejs/kit';
import journal from '../../../../../migrations/meta/_journal.json';
import { database } from '#lib/server/db/client';
import { publicSite } from '#lib/server/site';
import { version } from '../../../../../package.json';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
  const [site, schema] = await Promise.all([
    publicSite(),
    database().prepare('SELECT count(*) AS n FROM app_migrations').first<number>('n')
  ]);
  return json({
    site,
    version,
    schema,
    pending: schema !== journal.entries.length,
    updateFile: import.meta.env.SONGLIST_UPDATE_FILE
  });
};
