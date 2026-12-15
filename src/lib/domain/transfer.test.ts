import { expect, test } from 'vitest';
import { inferLanguage, preview, toCsv } from './transfer';
import { cleanSettings, type Settings } from './settings';
import type { RecordSong } from './catalog';

const song: RecordSong = {
  id: 'test',
  title: '=IF(1,"春天","")',
  artist: "'Artist",
  version: '+Live',
  language: 'yue',
  status: 'learning',
  isPublic: false,
  tags: ['Rock', 'Live House'],
  notes: '第一行\r\n含"引号",分隔符'
};
test('CSV preserves private fields, quotes, line breaks and formula-safe text', () => {
  const csv = toCsv([song]);
  expect(csv).toContain('"\'=IF');
  const [row] = preview(csv, [], true);
  expect(row.error).toBe('');
  expect(row.song).toEqual({
    title: song.title,
    artist: song.artist,
    version: song.version,
    language: 'yue',
    status: 'learning',
    isPublic: false,
    tags: 'Rock、Live House',
    notes: song.notes
  });
  expect(preview(csv, [song], true)[0].error).toContain('已有');
  expect(() => preview('歌名,原唱\n"test', [], true)).toThrow();
});
test('paste, TSV, inference, aliases, strict vs loose and invalid fields', () => {
  expect(['春の歌', '夜한', '月', 'Hello-42', '123', 'Б'].map(inferLanguage)).toEqual([
    'ja',
    'ko',
    'zh',
    'en',
    'other',
    'other'
  ]);
  const rows = preview('歌名\t歌手\t语种\nA\tB\tEnglish\nＡ\tb\t粤\nA!\tB\t韩文\nD\tZ\t未知', []);
  expect(rows.map((r) => r.include)).toEqual([true, false, false, false]);
  expect(rows[1].error).toContain('重复');
  expect(rows[2].warning).toBeTruthy();
  expect(rows[3].error).toContain('语种');
  expect(preview('春天 - 歌手\n雨', [])[0].song.artist).toBe('歌手');
  expect(preview('歌名,公开性\nHello,maybe', [])[0].include).toBe(false);
});
test('settings protect links and require the song title', () => {
  const s: Settings = {
    name: ' 站点 ',
    title: '标题',
    theme: 'sage',
    corners: 'soft',
    mode: 'dark',
    font: 'serif',
    description: '',
    announcement: '',
    template: '点 {歌名}',
    link: '',
    linkText: '前往',
    avatar: null,
    wishes: false,
    settingsVersion: 0
  };
  expect(cleanSettings(s).name).toBe('站点');
  for (const change of [
    { name: ' ' },
    { theme: 'oops' },
    { template: '{歌名}{歌手}' },
    { link: 'javascript:bad' },
    { link: 'https://u:p@example.org' }
  ])
    expect(() => cleanSettings({ ...s, ...change } as Settings)).toThrow();
});

test('a 5000-song export can be read back without losing versions, hidden rows or notes', () => {
  const records = Array.from({ length: 5000 }, (_, i) => ({
    ...song,
    id: String(i),
    title: '春天,' + Math.floor(i / 2),
    version: i % 2 ? 'Live' : '',
    isPublic: i % 3 !== 0
  }));
  const rows = preview(toCsv(records), [], true);
  expect(rows.length).toBe(records.length);
  expect(rows.some((r) => r.error)).toBe(false);
  expect(rows.filter((r) => r.warning)).toHaveLength(2500);
  expect(rows.map((r, i) => ({ ...r.song, id: String(i) }))).toEqual(
    records.map(({ tags, ...rest }) => ({ ...rest, tags: tags.join('、') }))
  );
});
