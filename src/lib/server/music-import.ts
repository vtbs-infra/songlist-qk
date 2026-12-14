/**
 * Edge-native (Cloudflare Workers compatible) multi-platform music importer.
 * Used EXCLUSIVELY within authenticated /admin routes — never exposed on public pages.
 * Supports:
 *  - Netease Cloud Music (public playlists & single songs)
 *  - QQ Music (public playlists & share short links)
 *  - Plain text batch lists ("Title - Artist" per line)
 */

import type { ImportPreview, ImportSource, ImportedTrack } from '$lib/types';
import { inferSongLanguage, normalizeSongKey } from '$lib/utils';

const MAX_IMPORT_TRACKS = 300;
const FETCH_TIMEOUT_MS = 12_000;
const MAX_REDIRECT_HOPS = 4;

const ALLOWED_REDIRECT_HOSTS = [
  '163.com',
  '163cn.tv',
  'qq.com'
];

interface RawTrack {
  title: string;
  artist: string;
}

const isAllowedMusicHost = (hostname: string): boolean => {
  const lower = hostname.toLowerCase();
  return ALLOWED_REDIRECT_HOSTS.some((suffix) => lower === suffix || lower.endsWith(`.${suffix}`));
};

const fetchTextWithTimeout = async (url: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; url: string; text: string }> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    return { ok: res.ok, status: res.status, url: res.url, text };
  } finally {
    clearTimeout(timer);
  }
};

/** Bounded redirect resolver restricted strictly to known music-platform domains. */
const resolveMusicShareUrl = async (initialUrl: string, userAgent: string): Promise<string> => {
  let current = initialUrl;
  for (let hop = 0; hop < MAX_REDIRECT_HOPS; hop++) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      return current;
    }
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !isAllowedMusicHost(parsed.hostname)) {
      throw new Error('仅支持网易云音乐与 QQ 音乐官方链接。');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(current, {
        redirect: 'manual',
        headers: { 'User-Agent': userAgent },
        signal: controller.signal
      });
      const loc = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && loc) {
        current = new URL(loc, current).toString();
        continue;
      }
      return current;
    } finally {
      clearTimeout(timer);
    }
  }
  return current;
};

/* ─── Netease Cloud Music Parser ─── */

const extractNeteaseTarget = (input: string): { kind: 'song' | 'playlist'; id: string } | null => {
  const trimmed = input.trim();

  const playlistParam = trimmed.match(/playlist[^\d]*?(?:[?&]id=|\/)(\d+)/i)?.[1];
  if (playlistParam) return { kind: 'playlist', id: playlistParam };

  const songParam = trimmed.match(/song[^\d]*?(?:[?&]id=|\/)(\d+)/i)?.[1];
  if (songParam) return { kind: 'song', id: songParam };

  if (trimmed.includes('163.com') || trimmed.includes('163cn.tv')) {
    const anyId = trimmed.match(/[?&]id=(\d+)/)?.[1];
    if (anyId) {
      return {
        kind: trimmed.toLowerCase().includes('song') ? 'song' : 'playlist',
        id: anyId
      };
    }
  }

  return null;
};

const fetchNeteaseSongDetailsByIds = async (ids: string[]): Promise<{ tracks: RawTrack[]; failedBatches: number }> => {
  const tracks: RawTrack[] = [];
  let failedBatches = 0;
  const batchSize = 150;

  for (let i = 0; i < ids.length; i += batchSize) {
    const slice = ids.slice(i, i + batchSize);
    const body = new URLSearchParams({
      c: JSON.stringify(slice.map((id) => ({ id: Number(id) })))
    });

    try {
      const res = await fetchTextWithTimeout('https://music.163.com/api/v3/song/detail', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Referer: 'https://music.163.com/',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        },
        body: body.toString()
      });

      if (!res.ok) {
        failedBatches++;
        continue;
      }

      const json = JSON.parse(res.text) as {
        code?: number;
        songs?: Array<{ name?: string; ar?: Array<{ name?: string }>; artists?: Array<{ name?: string }> }>;
      };

      if (json.code === 200 && Array.isArray(json.songs)) {
        for (const s of json.songs) {
          const title = (s.name ?? '').trim();
          const artists = (s.ar ?? s.artists ?? [])
            .map((a) => (a.name ?? '').trim())
            .filter(Boolean)
            .join(' / ');
          if (title) {
            tracks.push({ title, artist: artists });
          }
        }
      } else {
        failedBatches++;
      }
    } catch {
      failedBatches++;
    }
  }

  return { tracks, failedBatches };
};

const fetchNeteaseTracks = async (
  input: string
): Promise<{ label: string; tracks: RawTrack[]; truncatedCount: number; notice?: string }> => {
  let resolved = input.trim();

  if (/https?:\/\/163cn\.tv\//i.test(resolved)) {
    const urlMatch = resolved.match(/https?:\/\/[^\s"'<>]+/i)?.[0];
    if (urlMatch) {
      resolved = await resolveMusicShareUrl(
        urlMatch,
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      );
    }
  }

  let target = extractNeteaseTarget(resolved);
  if (!target && /^\d+$/.test(resolved)) {
    target = { kind: 'playlist', id: resolved };
  }

  if (!target) {
    throw new Error('无法识别网易云音乐链接，请粘贴公开歌单或单曲的完整链接 / ID。');
  }

  if (target.kind === 'song') {
    const { tracks } = await fetchNeteaseSongDetailsByIds([target.id]);
    if (tracks.length === 0) {
      throw new Error('未能读取该网易云单曲信息，请确认链接有效。');
    }
    return { label: `网易云单曲 #${target.id}`, tracks, truncatedCount: 0 };
  }

  const res = await fetchTextWithTimeout(`https://music.163.com/api/v6/playlist/detail?id=${target.id}`, {
    headers: {
      Referer: 'https://music.163.com/',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    }
  });

  if (!res.ok) {
    throw new Error('请求网易云接口失败，请稍后重试或切换为纯文本批量导入。');
  }

  let data: {
    code?: number;
    playlist?: {
      name?: string;
      tracks?: Array<{ name?: string; ar?: Array<{ name?: string }> }>;
      trackIds?: Array<{ id?: number }>;
    };
  };

  try {
    data = JSON.parse(res.text);
  } catch {
    throw new Error('解析网易云返回内容失败，请稍后重试或切换为纯文本批量导入。');
  }

  if (data.code !== 200 || !data.playlist) {
    if (/^\d+$/.test(resolved)) {
      const { tracks: single } = await fetchNeteaseSongDetailsByIds([resolved]);
      if (single.length > 0) {
        return { label: `网易云单曲 #${resolved}`, tracks: single, truncatedCount: 0 };
      }
    }
    throw new Error('读取网易云公开歌单失败，请确认歌单已设为公开。');
  }

  const playlistName = data.playlist.name?.trim() || `#${target.id}`;
  const allIds = (data.playlist.trackIds ?? [])
    .map((item) => item.id)
    .filter((id): id is number => typeof id === 'number' && id > 0)
    .map(String);

  const truncatedCount = Math.max(0, allIds.length - MAX_IMPORT_TRACKS);
  const trackIds = allIds.slice(0, MAX_IMPORT_TRACKS);

  let tracks: RawTrack[] = [];
  let notice: string | undefined;

  if (trackIds.length > 0) {
    const detailed = await fetchNeteaseSongDetailsByIds(trackIds);
    tracks = detailed.tracks;
    if ((detailed.failedBatches > 0 || tracks.length < trackIds.length) && tracks.length > 0) {
      notice = `部分曲目因平台限制或下架未能完整读取（共拉取 ${tracks.length}/${trackIds.length} 首）。`;
    }
  }

  if (tracks.length === 0 && Array.isArray(data.playlist.tracks)) {
    tracks = data.playlist.tracks
      .slice(0, MAX_IMPORT_TRACKS)
      .map((t) => ({
        title: (t.name ?? '').trim(),
        artist: (t.ar ?? [])
          .map((a) => (a.name ?? '').trim())
          .filter(Boolean)
          .join(' / ')
      }))
      .filter((t) => t.title !== '');

    if (allIds.length > tracks.length) {
      notice = `平台仅返回了前 ${tracks.length} 首曲目（原歌单共 ${allIds.length} 首）。`;
    }
  }

  if (tracks.length === 0) {
    throw new Error('该网易云歌单暂无可导入曲目，或受平台接口限制，可改用纯文本批量导入。');
  }

  return { label: `网易云歌单「${playlistName}」`, tracks, truncatedCount, notice };
};

/* ─── QQ Music Parser ─── */

const extractQQPlaylistId = (input: string): string | null => {
  const trimmed = input.trim();
  const patterns = [
    /playlist\/(\d+)/i,
    /taoge\.html[^#]*?[?&]id=(\d+)/i,
    /[?&]disstid=(\d+)/i,
    /[?&]id=(\d+)/i
  ];
  for (const re of patterns) {
    const match = trimmed.match(re)?.[1];
    if (match) return match;
  }
  if (/^\d{5,}$/.test(trimmed)) return trimmed;
  return null;
};

const fetchQQPlaylistTracks = async (
  input: string
): Promise<{ label: string; tracks: RawTrack[]; truncatedCount: number; notice?: string }> => {
  let resolved = input.trim();

  const urlInText = resolved.match(/https?:\/\/[^\s"'<>]+/i)?.[0];
  if (urlInText && /c\d*\.y\.qq\.com|fcgi-bin|base\/fcgi-bin/i.test(urlInText)) {
    resolved = await resolveMusicShareUrl(
      urlInText,
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    );
  }

  const disstid = extractQQPlaylistId(resolved);
  if (!disstid) {
    throw new Error('无法识别 QQ 音乐歌单链接，请粘贴公开歌单链接或歌单 ID。');
  }

  const url = `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&new_format=1&disstid=${disstid}&format=json`;
  const res = await fetchTextWithTimeout(url, {
    headers: {
      Referer: 'https://y.qq.com/',
      Origin: 'https://y.qq.com',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    }
  });

  if (!res.ok) {
    throw new Error('请求 QQ 音乐接口失败，请稍后重试或切换为纯文本批量导入。');
  }

  const jsonText = res.text.trim().replace(/^[^(]+\(([\s\S]+)\);?$/, '$1');
  let parsed: {
    cdlist?: Array<{
      dissname?: string;
      songlist?: Array<{
        name?: string;
        songname?: string;
        singer?: Array<{ name?: string }>;
      }>;
    }>;
  };

  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('解析 QQ 音乐返回数据失败，可能触发风控，可切换为纯文本批量导入。');
  }

  const cd = parsed.cdlist?.[0];
  const songlist = cd?.songlist ?? [];
  const truncatedCount = Math.max(0, songlist.length - MAX_IMPORT_TRACKS);

  const tracks: RawTrack[] = songlist
    .slice(0, MAX_IMPORT_TRACKS)
    .map((item) => {
      const title = (item.name ?? item.songname ?? '').trim();
      const artist = (item.singer ?? [])
        .map((s) => (s.name ?? '').trim())
        .filter(Boolean)
        .join(' / ');
      return { title, artist };
    })
    .filter((t) => t.title !== '');

  if (tracks.length === 0) {
    throw new Error('未读取到 QQ 音乐歌单曲目，请确认歌单已设为公开。');
  }

  const name = cd?.dissname?.trim() || `#${disstid}`;
  return { label: `QQ 音乐歌单「${name}」`, tracks, truncatedCount };
};

/* ─── Plain Text Batch List Parser ─── */

const parsePlainTextTracks = (
  input: string
): { label: string; tracks: RawTrack[]; truncatedCount: number; notice?: string } => {
  const allLines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const truncatedCount = Math.max(0, allLines.length - MAX_IMPORT_TRACKS);
  const lines = allLines.slice(0, MAX_IMPORT_TRACKS);
  const tracks: RawTrack[] = [];

  for (const rawLine of lines) {
    const line = rawLine.replace(/^\d+\s*[.、)\]]\s*/, '').trim();
    if (!line) continue;

    const splitMatch = line.match(/^(.+?)\s*(?:\t|\s+[-—–|/]\s+)\s*(.+)$/);
    if (splitMatch) {
      tracks.push({
        title: splitMatch[1].trim(),
        artist: splitMatch[2].trim()
      });
    } else {
      tracks.push({
        title: line,
        artist: ''
      });
    }
  }

  if (tracks.length === 0) {
    throw new Error('请输入至少一行曲目（支持「歌名 - 原唱」或每行一首歌名）。');
  }

  return { label: `文本列表（${tracks.length} 首）`, tracks, truncatedCount };
};

/* ─── Unified Admin Import Entry Point ─── */

export const parseImportInput = async (
  source: ImportSource,
  rawInput: string,
  existingKeys: Set<string>
): Promise<ImportPreview> => {
  const input = rawInput.trim();
  if (!input) {
    throw new Error('请输入歌单链接、ID 或歌曲列表。');
  }

  let resolvedSource: 'netease' | 'qq' | 'text';
  if (source !== 'auto') {
    resolvedSource = source;
  } else if (/qq\.com/i.test(input)) {
    resolvedSource = 'qq';
  } else if (/163\.com|163cn\.tv/i.test(input) || /^\d+$/.test(input)) {
    resolvedSource = 'netease';
  } else {
    resolvedSource = 'text';
  }

  const result =
    resolvedSource === 'netease'
      ? await fetchNeteaseTracks(input)
      : resolvedSource === 'qq'
        ? await fetchQQPlaylistTracks(input)
        : parsePlainTextTracks(input);

  const seenInBatch = new Set<string>();
  const tracks: ImportedTrack[] = [];

  for (const item of result.tracks) {
    const title = item.title.slice(0, 120).trim();
    const artist = item.artist.slice(0, 120).trim();
    if (!title) continue;

    // Truncate BEFORE deduplication so stored records never collide
    const key = normalizeSongKey(title, artist);
    if (seenInBatch.has(key)) continue;
    seenInBatch.add(key);

    const inferred = inferSongLanguage(title, artist);

    tracks.push({
      title,
      artist,
      language: inferred.language,
      uncertainLanguage: inferred.uncertain,
      // Do NOT inject platform names into public musical tags
      tags: [],
      duplicate: existingKeys.has(key)
    });
  }

  return {
    source: resolvedSource,
    sourceLabel: result.label,
    tracks,
    truncatedCount: result.truncatedCount,
    notice: result.notice
  };
};
