export const SONG_LANGUAGES = ['中文', '日语', '英语', '其他'] as const;
export type SongLanguage = (typeof SONG_LANGUAGES)[number];

export const SONG_STATUSES = ['ready', 'learning', 'resting'] as const;
export type SongStatus = (typeof SONG_STATUSES)[number];

export const REQUEST_STATUSES = ['pending', 'accepted', 'refused'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const THEME_PRESETS = ['vermilion', 'sage', 'indigo', 'plum', 'mono'] as const;
export type ThemePreset = (typeof THEME_PRESETS)[number];

export const FONT_STYLES = ['serif', 'sans'] as const;
export type FontStyle = (typeof FONT_STYLES)[number];

export const RADIUS_STYLES = ['sharp', 'balanced', 'soft'] as const;
export type RadiusStyle = (typeof RADIUS_STYLES)[number];

export const DEFAULT_COLOR_MODES = ['system', 'light', 'dark'] as const;
export type DefaultColorMode = (typeof DEFAULT_COLOR_MODES)[number];

export interface SocialLink {
  label: string;
  url: string;
}

export const SONG_STATUS_LABELS: Record<SongStatus, string> = {
  ready: '可唱',
  learning: '学习中',
  resting: '暂不开放'
};

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  pending: '待处理',
  accepted: '已接受',
  refused: '已拒绝'
};

export interface PublicSong {
  id: string;
  title: string;
  artist: string;
  language: SongLanguage;
  status: SongStatus;
  tags: string[];
  note: string;
}

export interface Song extends PublicSong {
  isPublic: boolean;
  createdAt: string;
}

export interface SongRequest {
  id: string;
  songTitle: string;
  artist: string;
  language: SongLanguage;
  message: string;
  requesterName: string;
  status: RequestStatus;
  matchedSongId: string | null;
  createdAt: string;
}

export interface SiteSettings {
  siteName: string;
  heroTitle: string;
  tagline: string;
  announcement: string;
  streamUrl: string;
  streamLabel: string;
  extraLinks: SocialLink[];
  copyPrefix: string;
  avatarUrl: string;
  themePreset: ThemePreset;
  fontStyle: FontStyle;
  radiusStyle: RadiusStyle;
  defaultColorMode: DefaultColorMode;
  customCss: string;
}

export interface ThemeSharePayload {
  version: 1;
  themePreset: ThemePreset;
  fontStyle: FontStyle;
  radiusStyle: RadiusStyle;
  defaultColorMode: DefaultColorMode;
  customCss: string;
}

export interface PublicCatalog {
  songs: PublicSong[];
  tags: string[];
  settings: SiteSettings;
}

export interface AdminStats {
  totalSongs: number;
  publicSongs: number;
  learningSongs: number;
  pendingRequests: number;
}

export interface AdminDashboardData {
  songs: Song[];
  requests: SongRequest[];
  settings: SiteSettings;
  stats: AdminStats;
  usingMemoryDevFallback: boolean;
}

export type ImportSource = 'auto' | 'netease' | 'qq' | 'text';

export interface ImportedTrack {
  title: string;
  artist: string;
  language: SongLanguage;
  uncertainLanguage: boolean;
  tags: string[];
  duplicate: boolean;
}

export interface ImportPreview {
  source: 'netease' | 'qq' | 'text';
  sourceLabel: string;
  tracks: ImportedTrack[];
  truncatedCount: number;
  notice?: string;
}
