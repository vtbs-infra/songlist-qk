import { playlistBatch, type Page, type Query, type Track } from '../domain/playlist';

export class PlaylistError extends Error {}
const invalid = '请粘贴网易云音乐或 QQ 音乐的公开歌单链接，也支持网易云单曲';
const unavailable = '无法读取曲目，请检查链接及公开状态，或改用文本导入';
const id = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) > 0;
const number = (v?: string | null) => (v && /^\d+$/.test(v) ? Number(v) : 0);

// Only fetch short links at known redirect endpoints. Direct links supply a numeric ID only.
export async function resolveLink(text: string, signal: AbortSignal) {
  const links = text.match(/https?:\/\/[^\s<>"'，。；、【】]+/gi);
  if (links?.length !== 1) throw new PlaylistError(invalid);
  let url = new URL(links[0].replace(/[)）\]》.,;!！]+$/, ''));
  for (let hop = 0; hop <= 4; hop++) {
    const { hostname: host, pathname: path, searchParams: params } = url;
    if (url.username || url.password || url.port || !['http:', 'https:'].includes(url.protocol)) break;
    const ne = ['music.163.com', 'y.music.163.com', 'm.music.163.com'].includes(host);
    const qq = /^(?:i2?\.|c\d?\.)?y\.qq\.com$/.test(host);
    if (ne) {
      const target = url.hash.startsWith('#/') ? new URL(url.hash.slice(1), url.origin) : url;
      const match = target.pathname.match(/^\/(?:m\/)?(playlist|song)(?:\/(\d+)(?:\/.*)?)?\/?$/);
      const value = number(match?.[2] ?? target.searchParams.get('id'));
      if (match && id(value)) return { kind: match[1], value };
    }
    if (qq) {
      const match = path.match(
        /^\/(?:n\/(?:ryqq(?:_v2)?|yqq)\/)?(?:playlist|playsquare)\/(\d+)(?:\.html)?\/?$/
      );
      const share = /\/(?:taoge\.html|share-playsquare\/index\.html|playlist)\/?$/.test(path);
      const value = number(
        match?.[1] ??
          (share ? (params.get('id') ?? params.get('disstid') ?? params.get('playlistId')) : null)
      );
      if (id(value)) return { kind: 'qq', value };
    }
    const short =
      (host === '163cn.tv' && /^\/[\w-]+\/?$/.test(path)) ||
      (qq && /^\/(?:base\/)?fcgi-bin\/u\/?$/.test(path));
    if (!short || hop === 4) break;
    url.protocol = 'https:';
    const res = await fetch(url, { redirect: 'manual', signal });
    await res.body?.cancel();
    const location = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !location) break;
    url = new URL(location, url);
  }
  throw new PlaylistError(invalid);
}

export async function readJson(input: Request | Response, max: number) {
  const reader = input.body?.getReader({ mode: 'byob' });
  if (!reader) throw new PlaylistError('没有可读取的内容');
  // Limit decompressed bytes. Workers can fill the buffer to EOF in one read.
  let buffer = new Uint8Array(max + 1);
  let length = 0;
  while (length <= max) {
    const view = buffer.subarray(length);
    const { done, value } =
      'readAtLeast' in reader && typeof reader.readAtLeast === 'function'
        ? await reader.readAtLeast(view.byteLength, view)
        : await reader.read(view);
    if (value) {
      buffer = new Uint8Array(value.buffer);
      length += value.byteLength;
    }
    if (done) break;
  }
  if (length > max) {
    await reader.cancel();
    throw new PlaylistError('数据过大，请拆分后重试');
  }
  return JSON.parse(new TextDecoder().decode(buffer.subarray(0, length)));
}

async function upstream(url: string, signal: AbortSignal, init?: RequestInit) {
  const response = await fetch(url, { ...init, redirect: 'manual', signal });
  if (!response.ok) {
    await response.body?.cancel();
    throw new PlaylistError(response.status === 429 ? '音乐平台请求过多，请稍后重试' : unavailable);
  }
  return readJson(response, 2_000_000);
}

type Artist = { name: string };
type Song = { id: number; name: string; title?: string; ar?: Artist[]; singer?: Artist[] };
export function toTrack(s: Song): Track {
  const name = s.name?.trim() || '';
  const full = s.title?.trim() || name;
  const suffix =
    name && full.startsWith(name)
      ? full
          .slice(name.length)
          .trim()
          .match(/^\((.+)\)$/u)?.[1]
      : '';
  const artist = (s.ar ?? s.singer ?? [])
    .map((a) => a.name.trim())
    .filter(Boolean)
    .join(' / ');
  return { title: suffix ? name : full, artist, version: suffix || '' };
}

async function details(ids: number[], signal: AbortSignal): Promise<Page> {
  if (!Array.isArray(ids) || !ids.length || ids.length > playlistBatch || !ids.every(id))
    throw new PlaylistError(invalid);
  const data = await upstream('https://music.163.com/api/v3/song/detail', signal, {
    method: 'POST',
    body: new URLSearchParams({ c: JSON.stringify(ids.map((id) => ({ id }))) })
  });
  if (data.code !== 200 || !Array.isArray(data.songs)) throw new PlaylistError(unavailable);
  const map = new Map<number, Track>();
  for (const song of data.songs) map.set(song.id, toTrack(song));
  const tracks = ids.map((key) => map.get(key)).filter((t): t is Track => !!t?.title);
  return { name: '网易云音乐', total: ids.length, tracks };
}

function size(total: number) {
  if (!id(total)) throw new PlaylistError(unavailable);
  if (total > 10000) throw new PlaylistError('歌单超过 10000 首，请拆分后导入');
  return total;
}

async function qqPage(
  qq: number,
  offset: number,
  signal: AbortSignal,
  previous?: string
): Promise<Page> {
  if (!id(qq) || !Number.isSafeInteger(offset) || offset < 0 || offset >= 10000)
    throw new PlaylistError(invalid);
  const module = 'music.srfDissInfo.DissInfo';
  const param = {
    disstid: qq,
    song_begin: offset,
    song_num: playlistBatch,
    userinfo: false,
    onlysonglist: false,
    dirid: 0,
    tag: true,
    orderlist: true
  };
  const data = await upstream('https://u.y.qq.com/cgi-bin/musicu.fcg', signal, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ [module]: { module, method: 'CgiGetDiss', param } })
  });
  const result = data[module];
  if (data.code !== 0 || result?.code !== 0 || !Array.isArray(result.data?.songlist))
    throw new PlaylistError(unavailable);
  const { dirinfo, songlist, total_song_num } = result.data;
  const total = size(total_song_num);
  const stamp = String(dirinfo?.song_update_time ?? dirinfo?.mtime ?? '');
  if (previous !== undefined && previous !== stamp) throw new PlaylistError('歌单已变化，请重新读取');
  const end = offset + songlist.length;
  if (end > total || songlist.length > playlistBatch) throw new PlaylistError('歌单已变化，请重新读取');
  return {
    name: 'QQ 音乐 · ' + (dirinfo?.title || '公开歌单'),
    total,
    tracks: songlist.map(toTrack).filter((t: Track) => t.title),
    next: end < total && end > offset ? { qq, offset: end, stamp } : undefined
  };
}

export async function readPlaylist(q: Query): Promise<Page> {
  const signal = AbortSignal.timeout(12000);
  if (q && typeof q === 'object') {
    if ('ids' in q) return details(q.ids, signal);
    if ('qq' in q && typeof q.stamp === 'string') return qqPage(q.qq, q.offset, signal, q.stamp);
    if ('link' in q && typeof q.link === 'string') {
      const { kind, value } = await resolveLink(q.link, signal);
      if (kind === 'qq') return qqPage(value, 0, signal);
      if (kind === 'song') return details([value], signal);
      const data = await upstream('https://music.163.com/api/v6/playlist/detail?id=' + value, signal);
      const list = data.playlist;
      if (data.code !== 200 || !Array.isArray(list?.trackIds)) throw new PlaylistError(unavailable);
      const total = size(list.trackCount);
      const ids = list.trackIds.map((t: { id: number }) => t.id).filter(id);
      if (!ids.length || ids.length > total) throw new PlaylistError(unavailable);
      return { name: '网易云音乐 · ' + (list.name || '公开歌单'), total, tracks: [], next: { ids } };
    }
  }
  throw new PlaylistError(invalid);
}
