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

export type PublicState = Site & {
  wishes?: boolean;
  avatar?: string | null;
  template?: string;
  link?: string;
  linkText?: string;
  catalog?: import('#lib/domain/catalog').Manifest;
};

// Keep the projection explicit. Only the writer constructs JSON, even for the empty catalog.
export const encodeState = `json_object('name',name,'font',font,'theme',theme,'mode',mode,
  'corners',corners,'title',title,'description',description,'announcement',announcement,
  'wishes',json(CASE WHEN wishes=1 THEN 'true' ELSE 'false' END),'avatar',avatar,'template',template,'link',link,'linkText',link_text,'catalog',
  json_object('revision',revision,'format',format,'parts',parts,'count',song_count))`;

export const initializeState = `INSERT OR IGNORE INTO snapshots(key,body,parts,format)
 SELECT 'public',${encodeState},0,2 FROM site_settings CROSS JOIN
 (SELECT 0 revision, 2 format, 0 parts, 0 song_count) WHERE id=1`;

export async function publicState() {
  try {
    const state = await database()
      .prepare("SELECT body FROM snapshots WHERE key='public'")
      .first<string>('body');
    if (state) return state;
  } catch (error) {
    if (!missingTable(error, 'snapshots')) throw error;
    return 'null';
  }
  // M1 sites remain readable until an administrator signs in.
  return JSON.stringify(await publicSite());
}

export const refreshState = `UPDATE snapshots SET body=(SELECT ${encodeState} FROM site_settings CROSS JOIN
      (SELECT count(*) song_count FROM songs WHERE is_public=1) WHERE id=1) WHERE key='public'`;
