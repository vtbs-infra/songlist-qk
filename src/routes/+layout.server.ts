import { DatabaseUnavailableError, DEFAULT_SETTINGS, getSettings } from '$lib/server/db';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, platform }) => {
  try {
    const settings = await getSettings(platform);
    return {
      isAdmin: locals.isAdmin,
      settings,
      dbError: null as string | null
    };
  } catch (err) {
    if (err instanceof DatabaseUnavailableError) {
      return {
        isAdmin: locals.isAdmin,
        settings: DEFAULT_SETTINGS,
        dbError: err.message
      };
    }
    throw err;
  }
};
