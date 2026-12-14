import { dev } from '$app/environment';
import type { D1Database } from '@cloudflare/workers-types';
import { SCHEMA_STATEMENTS } from '$lib/server/schema';
import type {
  AdminDashboardData,
  DefaultColorMode,
  FontStyle,
  PublicSong,
  RadiusStyle,
  RequestStatus,
  SiteSettings,
  SocialLink,
  Song,
  SongLanguage,
  SongRequest,
  SongStatus,
  ThemePreset
} from '$lib/types';
import {
  isDefaultColorMode,
  isFontStyle,
  isRadiusStyle,
  isSongLanguage,
  isSongStatus,
  isThemePreset,
  normalizeSongKey
} from '$lib/utils';
import { sanitizeCustomCss } from '$lib/theme-presets';

export class DatabaseUnavailableError extends Error {
  constructor(
    message = '尚未绑定 Cloudflare D1 数据库（变量名 DB）。请在 Cloudflare Pages 控制台完成 D1 绑定后重新部署。'
  ) {
    super(message);
    this.name = 'DatabaseUnavailableError';
  }
}

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: '延音室',
  heroTitle: '想听哪首？',
  tagline: '点一下歌名，复制后发到直播间。',
  announcement: '',
  streamUrl: '',
  streamLabel: '前往直播间',
  extraLinks: [],
  copyPrefix: '点歌',
  avatarUrl: '',
  themePreset: 'vermilion',
  fontStyle: 'serif',
  radiusStyle: 'balanced',
  defaultColorMode: 'system',
  customCss: ''
};

interface DemoSongSpec {
  id: string;
  title: string;
  artist: string;
  language: SongLanguage;
  status: SongStatus;
  tags: string[];
  note?: string;
}

const DEMO_SONGS: DemoSongSpec[] = [
  { id: 'demo-01', title: '小半', artist: '陈粒', language: '中文', status: 'ready', tags: ['民谣', '抒情'] },
  { id: 'demo-02', title: '群青', artist: 'YOASOBI', language: '日语', status: 'ready', tags: ['流行', '节奏'] },
  { id: 'demo-03', title: 'Lemon', artist: '米津玄师', language: '日语', status: 'ready', tags: ['抒情', '影视'] },
  { id: 'demo-04', title: '晴天', artist: '周杰伦', language: '中文', status: 'ready', tags: ['流行', '怀旧'] },
  { id: 'demo-05', title: '春を告げる', artist: 'yama', language: '日语', status: 'learning', tags: ['都市', 'R&B'] },
  { id: 'demo-06', title: 'City of Stars', artist: 'Ryan Gosling / Emma Stone', language: '英语', status: 'ready', tags: ['爵士', '电影'] },
  { id: 'demo-07', title: '海底', artist: '一支榴莲', language: '中文', status: 'ready', tags: ['民谣', '治愈'] },
  { id: 'demo-08', title: '打上花火', artist: 'DAOKO / 米津玄师', language: '日语', status: 'ready', tags: ['动画', '抒情'] },
  { id: 'demo-09', title: '赤伶', artist: 'HITA', language: '中文', status: 'learning', tags: ['古风', '戏腔'] },
  { id: 'demo-10', title: 'Fly Me to the Moon', artist: 'Frank Sinatra', language: '英语', status: 'ready', tags: ['爵士', '经典'], note: '降2Key' },
  { id: 'demo-11', title: '白日', artist: 'King Gnu', language: '日语', status: 'resting', tags: ['摇滚'], note: '护嗓暂休' },
  { id: 'demo-12', title: '起风了', artist: '买辣椒也用券', language: '中文', status: 'ready', tags: ['流行', '治愈'] }
];

const SETTING_KEYS = [
  'siteName',
  'heroTitle',
  'tagline',
  'announcement',
  'streamUrl',
  'streamLabel',
  'extraLinks',
  'copyPrefix',
  'avatarUrl',
  'themePreset',
  'fontStyle',
  'radiusStyle',
  'defaultColorMode',
  'customCss'
] as const;

type SettingKey = (typeof SETTING_KEYS)[number];

const serializeSettingValue = (settings: SiteSettings, key: SettingKey): string => {
  if (key === 'extraLinks') return JSON.stringify(settings.extraLinks);
  return String(settings[key] ?? '');
};

const parseExtraLinks = (raw: string | undefined): SocialLink[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => item !== null && typeof item === 'object')
      .map((item) => ({
        label: String(item.label ?? '').trim().slice(0, 24),
        url: String(item.url ?? '').trim().slice(0, 260)
      }))
      .filter((item) => item.label !== '' && /^https?:\/\//i.test(item.url))
      .slice(0, 4);
  } catch {
    return [];
  }
};

interface SongRow {
  id: string;
  title: string;
  artist: string;
  language: string;
  status: string;
  tags: string;
  note: string;
  is_public: number;
  created_at: string;
}

interface RequestRow {
  id: string;
  song_title: string;
  artist: string;
  language: string;
  message: string;
  requester_name: string;
  status: string;
  matched_song_id: string | null;
  created_at: string;
}

const parseTagsJson = (raw: string): string[] => {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === 'string' && v.trim() !== '');
    }
  } catch {
    // ignore malformed tags
  }
  return [];
};

const mapSongRow = (row: SongRow): Song => ({
  id: row.id,
  title: row.title,
  artist: row.artist,
  language: isSongLanguage(row.language) ? row.language : '其他',
  status: isSongStatus(row.status) ? row.status : 'ready',
  tags: parseTagsJson(row.tags),
  note: row.note ?? '',
  isPublic: row.is_public === 1,
  createdAt: row.created_at
});

const toPublicSong = (song: Song): PublicSong => ({
  id: song.id,
  title: song.title,
  artist: song.artist,
  language: song.language,
  status: song.status,
  tags: song.tags,
  note: song.note
});

const mapRequestRow = (row: RequestRow): SongRequest => ({
  id: row.id,
  songTitle: row.song_title,
  artist: row.artist,
  language: isSongLanguage(row.language) ? row.language : '其他',
  message: row.message,
  requesterName: row.requester_name,
  status: (row.status === 'accepted' || row.status === 'refused' ? row.status : 'pending') as RequestStatus,
  matchedSongId: row.matched_song_id,
  createdAt: row.created_at
});

export const collectTags = (songs: Array<Pick<PublicSong, 'tags'>>): string[] => {
  const counts = new Map<string, number>();
  for (const song of songs) {
    for (const tag of song.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .map(([tag]) => tag);
};

/* ─── Idempotent D1 Schema Bootstrap ─── */

const bootstrapped = new WeakSet<D1Database>();

const ensureD1Ready = async (db: D1Database): Promise<void> => {
  if (bootstrapped.has(db)) return;

  await db.batch([
    ...SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)),
    ...SETTING_KEYS.map((key) =>
      db
        .prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`)
        .bind(key, serializeSettingValue(DEFAULT_SETTINGS, key))
    )
  ]);

  bootstrapped.add(db);
};

/* ─── Local Development Memory Fallback (NEVER allowed in production) ─── */

interface MemoryStore {
  songs: Song[];
  requests: SongRequest[];
  settings: SiteSettings;
  assets: Map<'avatar', { mimeType: string; dataBase64: string; etag: string }>;
  rateLimits: Map<string, { count: number; resetAt: number }>;
}

const buildDemoSongs = (): Song[] => {
  const now = Date.now();
  return DEMO_SONGS.map((s, idx) => ({
    id: s.id,
    title: s.title,
    artist: s.artist,
    language: s.language,
    status: s.status,
    tags: [...s.tags],
    note: s.note ?? '',
    isPublic: true,
    createdAt: new Date(now - idx * 60_000).toISOString()
  }));
};

const MEMORY_KEY = '__FERMATA_DEV_STORE__';
const getMemoryStore = (): MemoryStore => {
  const g = globalThis as Record<string, unknown>;
  if (!g[MEMORY_KEY]) {
    g[MEMORY_KEY] = {
      songs: buildDemoSongs(),
      requests: [],
      settings: { ...DEFAULT_SETTINGS },
      assets: new Map(),
      rateLimits: new Map()
    } satisfies MemoryStore;
  }
  return g[MEMORY_KEY] as MemoryStore;
};

const resolveDb = async (platform?: App.Platform): Promise<D1Database | null> => {
  const db = platform?.env?.DB ?? null;
  if (db) {
    await ensureD1Ready(db);
    return db;
  }
  if (dev) {
    return null;
  }
  throw new DatabaseUnavailableError();
};

const hashShort = async (value: string): Promise<string> => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buf).slice(0, 6))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

/* ─── Settings ─── */

export const getSettings = async (platform?: App.Platform): Promise<SiteSettings> => {
  const db = await resolveDb(platform);
  if (!db) return { ...getMemoryStore().settings };

  const { results } = await db.prepare(`SELECT key, value FROM settings`).all<{ key: string; value: string }>();
  const map = new Map(results.map((r) => [r.key, r.value]));

  const presetRaw = map.get('themePreset') ?? DEFAULT_SETTINGS.themePreset;
  const fontRaw = map.get('fontStyle') ?? DEFAULT_SETTINGS.fontStyle;
  const radiusRaw = map.get('radiusStyle') ?? DEFAULT_SETTINGS.radiusStyle;
  const colorModeRaw = map.get('defaultColorMode') ?? DEFAULT_SETTINGS.defaultColorMode;

  const streamUrl = map.has('streamUrl')
    ? (map.get('streamUrl') ?? '')
    : (map.get('bilibiliUrl') ?? DEFAULT_SETTINGS.streamUrl);

  return {
    siteName: map.get('siteName') ?? DEFAULT_SETTINGS.siteName,
    heroTitle: map.get('heroTitle') ?? DEFAULT_SETTINGS.heroTitle,
    tagline: map.get('tagline') ?? DEFAULT_SETTINGS.tagline,
    announcement: map.get('announcement') ?? DEFAULT_SETTINGS.announcement,
    streamUrl,
    streamLabel: map.get('streamLabel') || DEFAULT_SETTINGS.streamLabel,
    extraLinks: parseExtraLinks(map.get('extraLinks')),
    copyPrefix: map.get('copyPrefix') ?? DEFAULT_SETTINGS.copyPrefix,
    avatarUrl: map.get('avatarUrl') ?? DEFAULT_SETTINGS.avatarUrl,
    themePreset: (isThemePreset(presetRaw) ? presetRaw : 'vermilion') as ThemePreset,
    fontStyle: (isFontStyle(fontRaw) ? fontRaw : 'serif') as FontStyle,
    radiusStyle: (isRadiusStyle(radiusRaw) ? radiusRaw : 'balanced') as RadiusStyle,
    defaultColorMode: (isDefaultColorMode(colorModeRaw) ? colorModeRaw : 'system') as DefaultColorMode,
    customCss: sanitizeCustomCss(map.get('customCss') ?? '')
  };
};

/* ─── Public Repertoire Query (lean public projection) ─── */

export const listPublicSongs = async (platform?: App.Platform): Promise<PublicSong[]> => {
  const db = await resolveDb(platform);
  if (!db) {
    return getMemoryStore()
      .songs.filter((s) => s.isPublic)
      .map(toPublicSong);
  }

  const { results } = await db
    .prepare(
      `SELECT id, title, artist, language, status, tags, note, is_public, created_at
       FROM songs
       WHERE is_public = 1
       ORDER BY created_at DESC, title ASC`
    )
    .all<SongRow>();

  return results.map((r) => toPublicSong(mapSongRow(r)));
};

/* ─── Admin Queries ─── */

export const getAdminDashboard = async (
  settings: SiteSettings,
  platform?: App.Platform
): Promise<AdminDashboardData> => {
  const db = await resolveDb(platform);
  if (!db) {
    const store = getMemoryStore();
    const songs = [...store.songs];
    const requests = [...store.requests];
    return {
      songs,
      requests,
      settings,
      stats: {
        totalSongs: songs.length,
        publicSongs: songs.filter((s) => s.isPublic).length,
        learningSongs: songs.filter((s) => s.isPublic && s.status === 'learning').length,
        pendingRequests: requests.filter((r) => r.status === 'pending').length
      },
      usingMemoryDevFallback: true
    };
  }

  const [songsRes, requestsRes] = await Promise.all([
    db.prepare(`SELECT * FROM songs ORDER BY created_at DESC, title ASC`).all<SongRow>(),
    db.prepare(`SELECT * FROM requests ORDER BY created_at DESC`).all<RequestRow>()
  ]);

  const songs = songsRes.results.map(mapSongRow);
  const requests = requestsRes.results.map(mapRequestRow);

  return {
    songs,
    requests,
    settings,
    stats: {
      totalSongs: songs.length,
      publicSongs: songs.filter((s) => s.isPublic).length,
      learningSongs: songs.filter((s) => s.isPublic && s.status === 'learning').length,
      pendingRequests: requests.filter((r) => r.status === 'pending').length
    },
    usingMemoryDevFallback: false
  };
};

/** Lightweight query returning only normalized title::artist keys for import duplicate checking. */
export const listExistingSongKeys = async (platform?: App.Platform): Promise<Set<string>> => {
  const db = await resolveDb(platform);
  if (!db) {
    return new Set(getMemoryStore().songs.map((s) => normalizeSongKey(s.title, s.artist)));
  }

  const { results } = await db.prepare(`SELECT title, artist FROM songs`).all<{ title: string; artist: string }>();
  return new Set(results.map((r) => normalizeSongKey(r.title, r.artist)));
};

/* ─── Song Mutations ─── */

export interface SaveSongInput {
  id?: string;
  title: string;
  artist: string;
  language: SongLanguage;
  status: SongStatus;
  tags: string[];
  note: string;
  isPublic: boolean;
}

export const saveSong = async (input: SaveSongInput, platform?: App.Platform): Promise<string> => {
  const db = await resolveDb(platform);
  const id = input.id?.trim() || crypto.randomUUID();
  const isUpdate = Boolean(input.id?.trim());

  if (!db) {
    const store = getMemoryStore();
    const idx = store.songs.findIndex((s) => s.id === id);
    if (idx >= 0) {
      store.songs[idx] = { ...store.songs[idx], ...input, id };
    } else {
      store.songs.unshift({
        id,
        title: input.title,
        artist: input.artist,
        language: input.language,
        status: input.status,
        tags: input.tags,
        note: input.note,
        isPublic: input.isPublic,
        createdAt: new Date().toISOString()
      });
    }
    return id;
  }

  if (isUpdate) {
    const res = await db
      .prepare(
        `UPDATE songs
         SET title = ?, artist = ?, language = ?, status = ?, tags = ?, note = ?, is_public = ?
         WHERE id = ?`
      )
      .bind(
        input.title,
        input.artist,
        input.language,
        input.status,
        JSON.stringify(input.tags),
        input.note,
        input.isPublic ? 1 : 0,
        id
      )
      .run();
    if ((res.meta?.changes ?? 0) === 0) {
      throw new Error('该曲目不存在或已被删除。');
    }
  } else {
    await db
      .prepare(
        `INSERT INTO songs (id, title, artist, language, status, tags, note, is_public, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        input.title,
        input.artist,
        input.language,
        input.status,
        JSON.stringify(input.tags),
        input.note,
        input.isPublic ? 1 : 0,
        new Date().toISOString()
      )
      .run();
  }

  return id;
};

export const insertSongsBatch = async (
  entries: Array<Omit<SaveSongInput, 'id'>>,
  platform?: App.Platform
): Promise<number> => {
  if (entries.length === 0) return 0;
  const db = await resolveDb(platform);

  if (!db) {
    const store = getMemoryStore();
    const existing = new Set(store.songs.map((s) => normalizeSongKey(s.title, s.artist)));
    const now = Date.now();
    let inserted = 0;
    entries.forEach((entry, idx) => {
      const key = normalizeSongKey(entry.title, entry.artist);
      if (existing.has(key)) return;
      existing.add(key);
      store.songs.unshift({
        id: crypto.randomUUID(),
        ...entry,
        createdAt: new Date(now - idx).toISOString()
      });
      inserted++;
    });
    return inserted;
  }

  // Single atomic D1 batch transaction with conditional WHERE NOT EXISTS so concurrent imports never duplicate
  const now = Date.now();
  const results = await db.batch(
    entries.map((entry, idx) =>
      db
        .prepare(
          `INSERT INTO songs (id, title, artist, language, status, tags, note, is_public, created_at)
           SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
           WHERE NOT EXISTS (
             SELECT 1 FROM songs
             WHERE lower(trim(title)) = lower(trim(?)) AND lower(trim(artist)) = lower(trim(?))
           )`
        )
        .bind(
          crypto.randomUUID(),
          entry.title,
          entry.artist,
          entry.language,
          entry.status,
          JSON.stringify(entry.tags),
          entry.note,
          entry.isPublic ? 1 : 0,
          new Date(now - idx).toISOString(),
          entry.title,
          entry.artist
        )
    )
  );

  return results.reduce((sum, r) => sum + (r.meta?.changes ?? 0), 0);
};

export const deleteSong = async (id: string, platform?: App.Platform): Promise<void> => {
  const db = await resolveDb(platform);
  if (!db) {
    const store = getMemoryStore();
    store.songs = store.songs.filter((s) => s.id !== id);
    return;
  }
  await db.prepare(`DELETE FROM songs WHERE id = ?`).bind(id).run();
};

export type BulkSongAction = 'setPublic' | 'setPrivate' | 'setReady' | 'setLearning' | 'setResting' | 'delete';

export const bulkUpdateSongs = async (
  ids: string[],
  action: BulkSongAction,
  platform?: App.Platform
): Promise<number> => {
  const cleanIds = Array.from(new Set(ids.map((v) => v.trim()).filter(Boolean)));
  if (cleanIds.length === 0) return 0;

  const db = await resolveDb(platform);
  if (!db) {
    const store = getMemoryStore();
    const set = new Set(cleanIds);
    if (action === 'delete') {
      const before = store.songs.length;
      store.songs = store.songs.filter((s) => !set.has(s.id));
      return before - store.songs.length;
    }
    let count = 0;
    for (const song of store.songs) {
      if (!set.has(song.id)) continue;
      if (action === 'setPublic') song.isPublic = true;
      if (action === 'setPrivate') song.isPublic = false;
      if (action === 'setReady') song.status = 'ready';
      if (action === 'setLearning') song.status = 'learning';
      if (action === 'setResting') song.status = 'resting';
      count++;
    }
    return count;
  }

  const chunkSize = 40;
  const stmts = [];
  for (let i = 0; i < cleanIds.length; i += chunkSize) {
    const chunk = cleanIds.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => '?').join(', ');
    if (action === 'delete') {
      stmts.push(db.prepare(`DELETE FROM songs WHERE id IN (${placeholders})`).bind(...chunk));
    } else if (action === 'setPublic' || action === 'setPrivate') {
      stmts.push(
        db
          .prepare(`UPDATE songs SET is_public = ? WHERE id IN (${placeholders})`)
          .bind(action === 'setPublic' ? 1 : 0, ...chunk)
      );
    } else {
      const nextStatus: SongStatus =
        action === 'setReady' ? 'ready' : action === 'setLearning' ? 'learning' : 'resting';
      stmts.push(
        db
          .prepare(`UPDATE songs SET status = ? WHERE id IN (${placeholders})`)
          .bind(nextStatus, ...chunk)
      );
    }
  }

  const results = await db.batch(stmts);
  return results.reduce((sum, r) => sum + (r.meta?.changes ?? 0), 0);
};

/* ─── Wishlist Request Operations (Atomic Guarded Transitions) ─── */

export interface CreateRequestInput {
  songTitle: string;
  artist: string;
  language: SongLanguage;
  message: string;
  requesterName: string;
}

export const createSongRequest = async (input: CreateRequestInput, platform?: App.Platform): Promise<string> => {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const db = await resolveDb(platform);

  if (!db) {
    getMemoryStore().requests.unshift({
      id,
      songTitle: input.songTitle,
      artist: input.artist,
      language: input.language,
      message: input.message,
      requesterName: input.requesterName,
      status: 'pending',
      matchedSongId: null,
      createdAt
    });
    return id;
  }

  await db
    .prepare(
      `INSERT INTO requests (id, song_title, artist, language, message, requester_name, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`
    )
    .bind(id, input.songTitle, input.artist, input.language, input.message, input.requesterName, createdAt)
    .run();

  return id;
};

export const handleSongRequest = async (
  id: string,
  decision: 'accepted' | 'refused',
  platform?: App.Platform
): Promise<void> => {
  const db = await resolveDb(platform);

  if (!db) {
    const store = getMemoryStore();
    const req = store.requests.find((r) => r.id === id);
    if (!req || req.status !== 'pending') throw new Error('该愿望不存在或已经处理过。');

    if (decision === 'accepted') {
      const songId = crypto.randomUUID();
      store.songs.unshift({
        id: songId,
        title: req.songTitle,
        artist: req.artist,
        language: req.language,
        status: 'learning',
        tags: [],
        note: '',
        isPublic: true,
        createdAt: new Date().toISOString()
      });
      req.status = 'accepted';
      req.matchedSongId = songId;
    } else {
      req.status = 'refused';
    }
    return;
  }

  if (decision === 'refused') {
    const res = await db
      .prepare(`UPDATE requests SET status = 'refused' WHERE id = ? AND status = 'pending'`)
      .bind(id)
      .run();
    if ((res.meta?.changes ?? 0) === 0) {
      throw new Error('该愿望不存在或已经处理过。');
    }
    return;
  }

  // Atomic conditional insert + update in a single D1 batch transaction:
  // If two approvals race on the same pending wish, only the first inserts a song.
  const newSongId = crypto.randomUUID();
  const now = new Date().toISOString();

  const [, updateRes] = await db.batch([
    db
      .prepare(
        `INSERT INTO songs (id, title, artist, language, status, tags, note, is_public, created_at)
         SELECT ?, song_title, artist, language, 'learning', '[]', '', 1, ?
         FROM requests
         WHERE id = ? AND status = 'pending'`
      )
      .bind(newSongId, now, id),
    db
      .prepare(`UPDATE requests SET status = 'accepted', matched_song_id = ? WHERE id = ? AND status = 'pending'`)
      .bind(newSongId, id)
  ]);

  if ((updateRes.meta?.changes ?? 0) === 0) {
    throw new Error('该愿望不存在或已经处理过。');
  }
};

export const linkRequestToExistingSong = async (
  requestId: string,
  songId: string,
  platform?: App.Platform
): Promise<void> => {
  const db = await resolveDb(platform);
  if (!db) {
    const store = getMemoryStore();
    const req = store.requests.find((r) => r.id === requestId && r.status === 'pending');
    const song = store.songs.find((s) => s.id === songId);
    if (!req || !song) throw new Error('愿望或曲目不存在。');
    req.status = 'accepted';
    req.matchedSongId = song.id;
    return;
  }

  const res = await db
    .prepare(
      `UPDATE requests
       SET status = 'accepted', matched_song_id = ?
       WHERE id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM songs WHERE id = ?)`
    )
    .bind(songId, requestId, songId)
    .run();

  if ((res.meta?.changes ?? 0) === 0) {
    throw new Error('无法关联：该愿望已处理或目标曲目不存在。');
  }
};

export const deleteSongRequest = async (id: string, platform?: App.Platform): Promise<void> => {
  const db = await resolveDb(platform);
  if (!db) {
    const store = getMemoryStore();
    store.requests = store.requests.filter((r) => r.id !== id);
    return;
  }
  await db.prepare(`DELETE FROM requests WHERE id = ?`).bind(id).run();
};

/* ─── Atomic Settings + Embedded D1 Assets ─── */

export interface AssetUpload {
  mimeType: string;
  dataBase64: string;
}

export const saveSettingsAndAssets = async (
  settings: SiteSettings,
  uploads: { avatar?: AssetUpload | null },
  clears: { avatar?: boolean },
  platform?: App.Platform
): Promise<SiteSettings> => {
  const db = await resolveDb(platform);
  const next: SiteSettings = { ...settings };

  let avatarHash = '';

  if (uploads.avatar) {
    avatarHash = await hashShort(uploads.avatar.dataBase64);
    next.avatarUrl = `/api/assets/avatar?v=${avatarHash}`;
  } else if (clears.avatar) {
    next.avatarUrl = '';
  }

  if (!db) {
    const store = getMemoryStore();
    if (uploads.avatar) {
      store.assets.set('avatar', { ...uploads.avatar, etag: avatarHash });
    } else if (clears.avatar || !next.avatarUrl.startsWith('/api/assets/avatar')) {
      store.assets.delete('avatar');
    }
    store.settings = next;
    return next;
  }

  const now = new Date().toISOString();
  const stmts = [
    ...SETTING_KEYS.map((key) =>
      db
        .prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
        .bind(key, serializeSettingValue(next, key))
    ),
    db.prepare(
      `DELETE FROM settings WHERE key IN ('bilibiliUrl', 'bannerUrl', 'bannerFit', 'bannerPosition', 'avatarStyle', 'customAccent')`
    )
  ];

  if (uploads.avatar) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO site_assets (key, mime_type, data_base64, updated_at)
           VALUES ('avatar', ?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET mime_type = excluded.mime_type, data_base64 = excluded.data_base64, updated_at = excluded.updated_at`
        )
        .bind(uploads.avatar.mimeType, uploads.avatar.dataBase64, avatarHash || now)
    );
  } else if (clears.avatar || !next.avatarUrl.startsWith('/api/assets/avatar')) {
    stmts.push(db.prepare(`DELETE FROM site_assets WHERE key = 'avatar'`));
  }

  await db.batch(stmts);
  return next;
};

export const getSiteAsset = async (
  key: 'avatar',
  platform?: App.Platform
): Promise<{ mimeType: string; dataBase64: string; etag: string } | null> => {
  const db = await resolveDb(platform);
  if (!db) {
    return getMemoryStore().assets.get(key) ?? null;
  }

  const row = await db
    .prepare(`SELECT mime_type, data_base64, updated_at FROM site_assets WHERE key = ?`)
    .bind(key)
    .first<{ mime_type: string; data_base64: string; updated_at: string }>();

  if (!row) return null;
  return {
    mimeType: row.mime_type,
    dataBase64: row.data_base64,
    etag: row.updated_at
  };
};

/* ─── Load Demo Repertoire / Reset All Data (Admin-Only) ─── */

export const loadDemoSongsIntoCatalog = async (platform?: App.Platform): Promise<number> => {
  const db = await resolveDb(platform);
  const demoList = buildDemoSongs();

  if (!db) {
    const store = getMemoryStore();
    const existingIds = new Set(store.songs.map((s) => s.id));
    let added = 0;
    for (const s of demoList) {
      if (!existingIds.has(s.id)) {
        store.songs.push(s);
        added++;
      }
    }
    return added;
  }

  const results = await db.batch(
    demoList.map((song) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO songs (id, title, artist, language, status, tags, note, is_public, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .bind(
          song.id,
          song.title,
          song.artist,
          song.language,
          song.status,
          JSON.stringify(song.tags),
          song.note,
          song.createdAt
        )
    )
  );

  return results.reduce((sum, r) => sum + (r.meta?.changes ?? 0), 0);
};

export const resetAllData = async (platform?: App.Platform): Promise<void> => {
  const db = await resolveDb(platform);
  if (!db) {
    const store = getMemoryStore();
    store.requests = [];
    store.songs = [];
    store.assets.clear();
    store.settings = { ...DEFAULT_SETTINGS };
    return;
  }

  await db.batch([
    db.prepare(`DELETE FROM requests`),
    db.prepare(`DELETE FROM songs`),
    db.prepare(`DELETE FROM site_assets`),
    db.prepare(`DELETE FROM settings`),
    ...SETTING_KEYS.map((key) =>
      db
        .prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
        .bind(key, serializeSettingValue(DEFAULT_SETTINGS, key))
    )
  ]);
};

/* ─── Atomic Edge Rate Limiter (Wishlist + Login Throttling) ─── */

export const consumeRateLimit = async (
  rawClientId: string,
  maxRequests: number,
  windowMs: number,
  platform?: App.Platform
): Promise<boolean> => {
  const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawClientId));
  const clientKey = Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const now = Date.now();
  const nextReset = now + windowMs;
  const db = await resolveDb(platform);

  if (!db) {
    const map = getMemoryStore().rateLimits;
    const entry = map.get(clientKey);
    if (!entry || entry.resetAt <= now) {
      map.set(clientKey, { count: 1, resetAt: nextReset });
      return true;
    }
    if (entry.count >= maxRequests) return false;
    entry.count += 1;
    return true;
  }

  // Atomic upsert returning updated count + opportunistic cleanup of expired rows
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (client_key, request_count, reset_at)
       VALUES (?, 1, ?)
       ON CONFLICT(client_key) DO UPDATE SET
         request_count = CASE WHEN reset_at <= ? THEN 1 ELSE request_count + 1 END,
         reset_at = CASE WHEN reset_at <= ? THEN ? ELSE reset_at END
       RETURNING request_count`
    )
    .bind(clientKey, nextReset, now, now, nextReset)
    .first<{ request_count: number }>();

  // Opportunistic lightweight cleanup (roughly 1 in 20 calls)
  if (now % 20 === 0) {
    await db.prepare(`DELETE FROM rate_limits WHERE reset_at <= ?`).bind(now).run();
  }

  return (row?.request_count ?? 1) <= maxRequests;
};
