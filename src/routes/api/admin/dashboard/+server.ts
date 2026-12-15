import { json } from '@sveltejs/kit';
import { database } from '#lib/server/db/client';
import { schemaVersion } from '#lib/server/db/migrate';
import { readSettings } from '#lib/server/settings';
import { publicSite } from '#lib/server/site';
import { version } from '../../../../../package.json';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
  const schema = await database().prepare('SELECT count(*) AS n FROM app_migrations').first<number>('n');
  const pending = schema !== schemaVersion;
  const [settings, pendingWishes] = pending
    ? [null, 0]
    : await Promise.all([
        readSettings(),
        database()
          .prepare("SELECT count(*) AS n FROM requests WHERE status='pending'")
          .first<number>('n')
      ]);
  const site = settings ?? (await publicSite());
  return json({
    site,
    version,
    schema,
    pending,
    pendingWishes,
    settings,
    updateFile: import.meta.env.SONGLIST_UPDATE_FILE
  });
};
