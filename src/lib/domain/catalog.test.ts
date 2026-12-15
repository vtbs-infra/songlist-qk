import { expect, test } from 'vitest';
import {
  strictKey,
  looseKey,
  pickSong,
  pointText,
  tagCounts,
  download,
  normalize,
  validateDraft,
  type Song
} from './catalog';

const song: Song = {
  title: 'ＬＯＶＥ   Song',
  artist: 'Eva',
  version: 'Live',
  status: 'ready',
  language: 'en',
  tags: ['Live House', '民谣']
};
const learning: Song = { ...song, status: 'learning', tags: ['民谣'] };
const paused: Song = { ...song, status: 'paused', tags: [] };
test('strict identity preserves versions and punctuation, loose title only warns', () => {
  expect(strictKey(song)).toBe(strictKey({ ...song, title: ' love song ', artist: 'EVA' }));
  expect(strictKey(song)).not.toBe(strictKey({ ...song, version: '' }));
  expect(strictKey(song)).not.toBe(strictKey({ ...song, title: 'Love-Song' }));
  expect(looseKey(song.title)).toBe(looseKey('Love-Song!'));
  expect(normalize('　女 声　')).toBe('女 声');
  expect(() => validateDraft({ ...song, isPublic: true, notes: '', title: '　', tags: '' })).toThrow();
});
test('only ready songs can be drawn or copied and substitutions are literal', () => {
  expect(pointText({ ...song, title: '$&{原唱}' }, '点歌 {歌名} {原唱} {版本}')).toBe(
    '点歌 $&{原唱} Eva Live'
  );
  expect(pointText(learning, '{歌名}')).toBe('');
  expect(pointText(paused, '{歌名}')).toBe('');
  expect(pickSong([learning, paused])).toBeUndefined();
  expect(pickSong([learning, song, paused])).toBe(song);
  expect(pickSong([song, { ...song, title: 'Another' }], song)?.title).toBe('Another');
  expect(tagCounts([song, learning])).toEqual(['民谣', 'Live House']);
});
test('pin the version across parts and reject missing songs', async () => {
  const paths: string[] = [];
  const fetcher: typeof fetch = async (path) => {
    paths.push(String(path));
    return Response.json([String(path).endsWith('/1') ? paused : song]);
  };
  const manifest = { revision: 12, format: 1, parts: 2, count: 2 };
  expect(await download(manifest, fetcher)).toEqual([song, paused]);
  expect(paths).toEqual(['/s/12', '/s/12/1']);
  await expect(download({ ...manifest, count: 3 }, fetcher)).rejects.toThrow();
  await expect(download(manifest, async () => new Response(null, { status: 404 }))).rejects.toThrow();
});

test('decode compact fields from format 2', async () => {
  const output = await download({ revision: 1, format: 2, parts: 1, count: 1 }, async () =>
    Response.json([[song.title, song.artist, song.version, song.language, song.status, song.tags]])
  );
  expect(output).toEqual([song]);
});
