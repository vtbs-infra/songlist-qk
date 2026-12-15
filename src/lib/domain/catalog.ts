import { languages, statuses, languageNames, parseTags } from './options';

export type Status = (typeof statuses)[number];
export type Language = (typeof languages)[number];
export type Song = {
  title: string;
  artist: string;
  version: string;
  language: Language;
  status: Status;
  tags: string[];
};
export type RecordSong = Song & { id: string; notes: string; isPublic: boolean };
export type Draft = Omit<RecordSong, 'id' | 'tags'> & { id?: string; tags: string };
export type Manifest = { revision: number; format: number; count: number; parts: number };
export type Listing = { revision: number; total: number; count: number; songs: RecordSong[] };
export type Operation = 'delete' | 'show' | 'hide' | 'status' | 'addTags' | 'removeTags';
export const pageSize = 30;
export const statusNames = { ready: '可唱', learning: '学习中', paused: '暂停演唱' };
export const languageName = (code: Language) => languageNames[languages.indexOf(code)];

export const normalize = (value: string) =>
  value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
type Identity = Pick<Song, 'title' | 'artist' | 'version'>;
export const strictKey = (song: Identity) =>
  JSON.stringify([song.title, song.artist, song.version].map(normalize));
export const looseKey = (title: string) => normalize(title).replace(/[\p{P}\s]/gu, '');
export const searchKey = (song: Identity) =>
  [song.title, song.artist, song.version].map(normalize).join('\n');

export function validateDraft(song: Draft) {
  for (const [key, name, max] of [
    ['title', '歌名', 256],
    ['artist', '原唱', 256],
    ['version', '版本', 128],
    ['notes', '备注', 1000],
    ['tags', '标签', 1024]
  ] as const) {
    const text = song[key];
    if (typeof text !== 'string' || text.length > max || text.includes('\0'))
      throw new Error(name + '格式错误或过长');
  }
  if (!song.title.trim()) throw new Error('请填写歌名');
  if (
    !languages.includes(song.language) ||
    !statuses.includes(song.status) ||
    typeof song.isPublic !== 'boolean'
  )
    throw new Error('请检查语种、状态和公开性');
  return parseTags(song.tags);
}

export function pointText(song: Song, template: string) {
  if (song.status !== 'ready') return '';
  const fields: Record<string, string> = { 歌名: song.title, 原唱: song.artist, 版本: song.version };
  return template.replace(/\{(歌名|原唱|版本)\}/gu, (_, key: string) => fields[key]).trim();
}

export function tagCounts(songs: Song[]) {
  const counts = new Map<string, number>();
  for (const song of songs) for (const tag of song.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!);
}

export function pickSong(songs: Song[], previous?: Song) {
  const pool = songs.filter((s) => s.status === 'ready' && s !== previous);
  return pool.length
    ? pool[Math.floor(Math.random() * pool.length)]
    : songs.find((s) => s.status === 'ready');
}

export async function download(manifest: Manifest, request: typeof fetch): Promise<Song[]> {
  const { format, revision, parts, count } = manifest;
  if ((format !== 1 && format !== 2) || parts < 1 || revision < 1) throw new Error('快照格式无效');
  const chunks = await Promise.all(
    Array.from({ length: parts }, async (_, i) => {
      const result = await request('/s/' + revision + (i ? '/' + i : ''));
      if (!result.ok) throw new Error('快照暂不可用');
      const songs: unknown = await result.json();
      if (!Array.isArray(songs)) throw new Error('分片无效');
      if (format === 1) return songs as Song[];
      return songs.map(
        ([title, artist, version, language, status, tags]: [
          string,
          string,
          string,
          Language,
          Status,
          string[]
        ]) => ({
          title,
          artist,
          version,
          language,
          status,
          tags
        })
      );
    })
  );
  const songs = chunks.flat();
  if (songs.length !== count) throw new Error('曲目不完整');
  return songs;
}
