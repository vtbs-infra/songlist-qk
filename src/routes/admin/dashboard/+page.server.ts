import { redirect } from '@sveltejs/kit';
import { signOut } from '#lib/server/auth';
import journal from '../../../../migrations/meta/_journal.json';
import { database } from '#lib/server/db/client';
import { version } from '../../../../package.json';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  const schema = await database().prepare('SELECT count(*) AS n FROM app_migrations').first<number>('n');
  return {
    version,
    schema,
    pending: schema !== journal.entries.length,
    updateFile: import.meta.env.SONGLIST_UPDATE_FILE as string
  };
};

export const actions: Actions = {
  logout: async ({ cookies }) => {
    await signOut(cookies);
    redirect(303, '/admin');
  },
  revoke: async ({ cookies }) => {
    await signOut(cookies, true);
    redirect(303, '/admin');
  }
};
