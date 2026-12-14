import { database, missingTable } from './db/client';
import type { settings } from './db/schema';

export type Site = Pick<
  typeof settings.$inferSelect,
  'name' | 'font' | 'theme' | 'mode' | 'corners' | 'title' | 'description' | 'announcement'
>;
export async function publicSite() {
  try {
    return await database()
      .prepare(
        'SELECT name, font, theme, mode, corners, title, description, announcement FROM site_settings WHERE id = 1'
      )
      .first<Site>();
  } catch (error) {
    if (!missingTable(error, 'site_settings')) throw error;
    return null;
  }
}
