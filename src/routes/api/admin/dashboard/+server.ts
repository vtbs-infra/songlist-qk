import { json } from '@sveltejs/kit';
import journal from '../../../../../migrations/meta/_journal.json';
import { database } from '#lib/server/db/client';
import { readSettings } from '#lib/server/settings';
import { publicSite } from '#lib/server/site';
import { version } from '../../../../../package.json';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
  const schema = await database().prepare('SELECT count(*) AS n FROM app_migrations').first<number>('n');
  const pending = schema !== journal.entries.length;
  const settings = pending ? null : await readSettings();
  const site = settings ?? (await publicSite());
  return json({
    site,
    version,
    schema,
    pending,
    settings,
    updateFile: import.meta.env.SONGLIST_UPDATE_FILE
  });
};
