import {
  DEFAULT_COLOR_MODES,
  FONT_STYLES,
  RADIUS_STYLES,
  SONG_LANGUAGES,
  SONG_STATUSES,
  THEME_PRESETS,
  type DefaultColorMode,
  type FontStyle,
  type PublicSong,
  type RadiusStyle,
  type SongLanguage,
  type SongStatus,
  type ThemePreset
} from '$lib/types';

const KANA_RE = /[\u3040-\u30ff\u31f0-\u31ff]/u;
const HANGUL_RE = /[\uac00-\ud7af\u1100-\u11ff]/u;
const CJK_RE = /[\u3400-\u9fff]/gu;
const LATIN_RE = /[A-Za-z]/gu;

/**
 * Infer song language conservatively without relying on placeholder artist strings.
 * Gives explicit kana/hangul priority and marks mixed-script or short titles as uncertain
 * so admins can review them cleanly before import.
 */
export const inferSongLanguage = (
  title: string,
  artist = ''
): { language: SongLanguage; uncertain: boolean } => {
  const cleanTitle = title.trim();
  const cleanArtist = artist.trim();
  const combined = `${cleanTitle} ${cleanArtist}`;

  if (KANA_RE.test(combined)) {
    return { language: '日语', uncertain: false };
  }

  if (HANGUL_RE.test(combined)) {
    return { language: '其他', uncertain: false };
  }

  const titleCjk = cleanTitle.match(CJK_RE)?.length ?? 0;
  const titleLatin = cleanTitle.match(LATIN_RE)?.length ?? 0;
  const artistCjk = cleanArtist.match(CJK_RE)?.length ?? 0;
  const artistLatin = cleanArtist.match(LATIN_RE)?.length ?? 0;

  // Mixed script between title and artist (e.g., "群青 - YOASOBI" or "Lemon - 米津玄师")
  if ((titleCjk > 0 && artistLatin > 0 && artistCjk === 0) || (titleLatin > 0 && titleCjk === 0 && artistCjk > 0)) {
    return {
      language: titleCjk > 0 ? '中文' : '英语',
      uncertain: true
    };
  }

  if (titleCjk > 0 && titleLatin === 0) {
    return { language: '中文', uncertain: titleCjk <= 2 };
  }

  if (titleLatin > 0 && titleCjk === 0) {
    return { language: '英语', uncertain: !cleanArtist || titleLatin <= 4 };
  }

  if (titleCjk > 0 && titleLatin > 0) {
    return { language: titleCjk >= titleLatin ? '中文' : '英语', uncertain: true };
  }

  if (artistCjk > 0) return { language: '中文', uncertain: true };
  if (artistLatin > 0) return { language: '英语', uncertain: true };

  return { language: '其他', uncertain: true };
};

export const isSongLanguage = (value: string): value is SongLanguage =>
  (SONG_LANGUAGES as readonly string[]).includes(value);

export const isSongStatus = (value: string): value is SongStatus =>
  (SONG_STATUSES as readonly string[]).includes(value);

export const isThemePreset = (value: string): value is ThemePreset =>
  (THEME_PRESETS as readonly string[]).includes(value);

export const isFontStyle = (value: string): value is FontStyle =>
  (FONT_STYLES as readonly string[]).includes(value);

export const isRadiusStyle = (value: string): value is RadiusStyle =>
  (RADIUS_STYLES as readonly string[]).includes(value);

export const isDefaultColorMode = (value: string): value is DefaultColorMode =>
  (DEFAULT_COLOR_MODES as readonly string[]).includes(value);

export const parseTagsInput = (raw: string): string[] => {
  const items = raw
    .split(/[,，、;；]/u)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);

  return Array.from(new Set(items));
};

export const normalizeText = (value: string): string =>
  value
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

export const normalizeSongKey = (title: string, artist: string): string =>
  `${normalizeText(title)}::${normalizeText(artist)}`;

export const buildSearchIndex = (song: Pick<PublicSong, 'title' | 'artist' | 'tags' | 'note'>): string =>
  normalizeText([song.title, song.artist, song.note, ...song.tags].join(' '));

export const matchesSongKeyword = (
  song: Pick<PublicSong, 'title' | 'artist' | 'tags' | 'note'>,
  keyword: string
): boolean => {
  const kw = normalizeText(keyword);
  if (!kw) return true;
  return buildSearchIndex(song).includes(kw);
};

export const formatCopyRequest = (title: string, prefix: string): string => {
  const cleanPrefix = prefix.trim();
  return cleanPrefix ? `${cleanPrefix} ${title}` : title;
};

const shanghaiFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
});

export const formatDateTime = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return shanghaiFormatter.format(d);
};

export const getCurrentYear = (): number => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric'
  }).formatToParts(new Date());
  return Number(parts.find((p) => p.type === 'year')?.value ?? new Date().getFullYear());
};

/**
 * Iteratively compress an uploaded image in the browser to stay comfortably
 * within Cloudflare D1 row budgets without needing external object storage.
 */
export const compressImageFile = (
  file: File,
  options: { maxWidth: number; maxHeight: number; maxBytes: number; initialQuality?: number }
): Promise<{ dataUrl: string; mimeType: string; bytes: number }> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片文件失败。'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('无法解析该图片格式，请换一张 JPG、PNG 或 WebP 图片。'));
      img.onload = () => {
        let scale = Math.min(1, options.maxWidth / img.width, options.maxHeight / img.height);
        let quality = options.initialQuality ?? 0.86;
        let dataUrl = '';
        let mimeType = 'image/webp';
        let bytes = Infinity;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('浏览器不支持图片处理。'));
          return;
        }

        for (let attempt = 0; attempt < 6; attempt++) {
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          canvas.width = width;
          canvas.height = height;
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          const webp = canvas.toDataURL('image/webp', quality);
          if (webp.startsWith('data:image/webp')) {
            dataUrl = webp;
            mimeType = 'image/webp';
          } else {
            dataUrl = canvas.toDataURL('image/jpeg', quality);
            mimeType = 'image/jpeg';
          }

          const base64 = dataUrl.split(',')[1] ?? '';
          bytes = Math.floor((base64.length * 3) / 4);
          if (bytes <= options.maxBytes) break;

          if (quality > 0.62) {
            quality = Math.max(0.58, quality - 0.1);
          } else {
            scale *= 0.84;
          }
        }

        if (bytes > options.maxBytes * 1.35) {
          reject(new Error('图片压缩后仍超出体积限制，请选用分辨率更低的图片或使用图片外链。'));
          return;
        }

        resolve({ dataUrl, mimeType, bytes });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
