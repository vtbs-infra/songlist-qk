import { afterEach, expect, test, vi } from 'vitest';
import { PlaylistReader } from '../domain/playlist';
import { readJson, readPlaylist, resolveLink, toTrack } from './playlist';

const link = (url: string) => resolveLink(url, new AbortController().signal);
afterEach(() => {
  vi.unstubAllGlobals();
});

test('recognizes desktop, app and shared playlist URLs without requesting arbitrary pages', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  for (const raw of [
    '分享 https://music.163.com/#/playlist?id=123&userid=22。',
    'https://y.music.163.com/m/playlist?id=123',
    'https://music.163.com/playlist/123/456/'
  ]) {
    expect(await link(raw)).toEqual({ kind: 'netease', value: 123 });
  }
  for (const raw of [
    'https://y.qq.com/n/ryqq/playlist/123',
    'https://i.y.qq.com/n2/m/share/details/taoge.html?id=123',
    'https://y.qq.com/n/yqq/playlist/123.html'
  ]) {
    expect(await link(raw)).toEqual({ kind: 'qq', value: 123 });
  }
  for (const raw of [
    '123',
    'https://music.163.com.invalid/playlist?id=123',
    'https://163cn.tv:123/xx',
    'http://user@163cn.tv/xx',
    'https://y.qq.com/song?id=2',
    'https://music.163.com/#/song?id=42',
    'https://music.163.com/#/my/m/music/playlist?id=123',
    'https://music.163.com/song?id=2 https://music.163.com/song?id=3'
  ]) {
    await expect(link(raw)).rejects.toThrow();
  }
  await expect(readPlaylist({ ids: [1, -1] })).rejects.toThrow();
  await expect(readPlaylist({ ids: Array(101).fill(1) })).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});

test('checks redirect destinations at each hop and caps the body and number of requests', async () => {
  const fetch = vi
    .fn()
    .mockImplementationOnce(() => Response.redirect('https://music.163.com/playlist?id=789'))
    .mockImplementationOnce(() => Response.redirect('https://example.org/123'))
    .mockImplementation(() => Response.redirect('https://163cn.tv/loop'));
  vi.stubGlobal('fetch', fetch);
  expect(await link('https://163cn.tv/abc')).toEqual({ kind: 'netease', value: 789 });
  await expect(link('https://c6.y.qq.com/base/fcgi-bin/u?__=abc')).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(2);
  await expect(link('https://163cn.tv/abc')).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(6);
  await expect(readJson(new Response('{"name":"中文"}'), 10)).rejects.toThrow(/过大/);
});

test('NetEase keeps the ID order, reports omissions, and resumes at the failed batch', async () => {
  const ids = Array.from({ length: 103 }, (_, i) => i + 1);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        code: 200,
        playlist: { name: '曲库', trackCount: 104, trackIds: ids.map((id) => ({ id })) }
      })
    )
    .mockResolvedValueOnce(
      Response.json({
        code: 200,
        songs: ids
          .slice(0, 100)
          .reverse()
          .map((id) => ({ id, name: '歌曲' + id }))
      })
    )
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(
      Response.json({
        code: 200,
        songs: [
          { id: 103, name: 'A - B' },
          { id: 101, name: '下一首' }
        ]
      })
    );
  vi.stubGlobal('fetch', fetch);
  const reader = new PlaylistReader('https://music.163.com/playlist?id=77');
  await expect(reader.read(readPlaylist, vi.fn())).rejects.toThrow(/稍后/);
  expect(reader.tracks).toHaveLength(100);
  expect(reader.tracks[0].title).toBe('歌曲1');
  await reader.read(readPlaylist, vi.fn());
  expect(reader.total).toBe(104);
  expect(reader.tracks).toHaveLength(102);
  expect(reader.tracks.at(-1)?.title).toBe('A - B');
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(fetch.mock.calls[2][1].body.toString()).toBe(fetch.mock.calls[3][1].body.toString());
});

test('QQ pages use actual offset, preserve structured versions and detect playlist changes', async () => {
  const reply = (stamp: number) =>
    Response.json({
      code: 0,
      'music.srfDissInfo.DissInfo': {
        code: 0,
        data: {
          total_song_num: 2,
          dirinfo: { song_update_time: stamp },
          songlist: [
            { id: 1, name: '合唱', title: '合唱 (Live)', singer: [{ name: '甲' }, { name: '乙' }] }
          ]
        }
      }
    });
  const fetch = vi.fn().mockResolvedValueOnce(reply(1)).mockResolvedValueOnce(reply(2));
  vi.stubGlobal('fetch', fetch);
  const reader = new PlaylistReader('https://y.qq.com/n/ryqq/playlist/234');
  await expect(reader.read(readPlaylist, vi.fn())).rejects.toThrow(/变化/);
  expect(reader.tracks).toEqual([{ title: '合唱', artist: '甲 / 乙', version: 'Live' }]);
  expect(JSON.parse(fetch.mock.calls[1][1].body)['music.srfDissInfo.DissInfo'].param.song_begin).toBe(1);
  expect(toTrack({ id: 9, name: 'Only You (And You Alone)' }).version).toBe('');
  expect(toTrack({ id: 10, name: '无名', ar: [{ name: null }, { name: '乙' }] }).artist).toBe('乙');
});
