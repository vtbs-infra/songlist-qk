import { fail, redirect } from '@sveltejs/kit';
import { clearAdminSessionCookie } from '$lib/server/auth';
import {
  bulkUpdateSongs,
  DatabaseUnavailableError,
  DEFAULT_SETTINGS,
  deleteSong,
  deleteSongRequest,
  getAdminDashboard,
  handleSongRequest,
  insertSongsBatch,
  linkRequestToExistingSong,
  listExistingSongKeys,
  loadDemoSongsIntoCatalog,
  resetAllData,
  saveSettingsAndAssets,
  saveSong,
  type AssetUpload,
  type BulkSongAction
} from '$lib/server/db';
import { parseImportInput } from '$lib/server/music-import';
import type {
  DefaultColorMode,
  FontStyle,
  ImportSource,
  RadiusStyle,
  SiteSettings,
  SocialLink,
  SongLanguage,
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
  normalizeSongKey,
  parseTagsInput
} from '$lib/utils';
import { sanitizeCustomCss } from '$lib/theme-presets';
import type { Actions, PageServerLoad } from './$types';

const ALLOWED_DATA_URL_RE = /^data:(image\/(?:webp|jpeg|png|gif));base64,([A-Za-z0-9+/=]+)$/;
const MAX_AVATAR_BYTES = 240_000;
const MAX_AVATAR_B64_LEN = 325_000;

const matchesImageMagicBytes = (mimeType: string, bytes: Uint8Array): boolean => {
  if (mimeType === 'image/png') {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/gif') {
    return (
      bytes.length >= 6 &&
      bytes[0] === 0x47 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x38 &&
      (bytes[4] === 0x37 || bytes[4] === 0x39) &&
      bytes[5] === 0x61
    );
  }
  if (mimeType === 'image/webp') {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
};

const validateImageDataUrl = (dataUrl: string): AssetUpload | null => {
  const m = dataUrl.match(ALLOWED_DATA_URL_RE);
  if (!m || m[2].length > MAX_AVATAR_B64_LEN) return null;
  try {
    const binary = atob(m[2]);
    if (binary.length === 0 || binary.length > MAX_AVATAR_BYTES) return null;
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    if (!matchesImageMagicBytes(m[1], bytes)) return null;
    return { mimeType: m[1], dataBase64: m[2] };
  } catch {
    return null;
  }
};

const isSafeUrl = (value: string, allowRelative: boolean): boolean => {
  if (!value) return true;
  if (allowRelative && value.startsWith('/')) return !value.startsWith('//');
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
};

const handleDbError = (err: unknown, fallback: string) => {
  if (err instanceof DatabaseUnavailableError) {
    return fail(503, { kind: 'error' as const, error: err.message });
  }
  return fail(400, { kind: 'error' as const, error: err instanceof Error ? err.message : fallback });
};

export const load: PageServerLoad = async ({ locals, parent, platform }) => {
  if (!locals.isAdmin) {
    redirect(303, '/admin/login');
  }

  const { settings, dbError } = await parent();
  if (dbError) {
    return {
      dashboard: {
        songs: [],
        requests: [],
        settings,
        stats: { totalSongs: 0, publicSongs: 0, learningSongs: 0, pendingRequests: 0 },
        usingMemoryDevFallback: false
      },
      dbError
    };
  }

  return {
    dashboard: await getAdminDashboard(settings, platform),
    dbError: null as string | null
  };
};

export const actions: Actions = {
  saveSong: async ({ request, locals, platform }) => {
    if (!locals.isAdmin) return fail(401, { kind: 'error' as const, error: '未登录。' });

    const fd = await request.formData();
    const id = String(fd.get('id') ?? '').trim();
    const title = String(fd.get('title') ?? '').trim();
    const artist = String(fd.get('artist') ?? '').trim();
    const languageRaw = String(fd.get('language') ?? '中文').trim();
    const statusRaw = String(fd.get('status') ?? 'ready').trim();
    const tagsRaw = String(fd.get('tagsInput') ?? '');
    const note = String(fd.get('note') ?? '').trim();
    const isPublic = fd.get('isPublic') === 'on' || fd.get('isPublic') === 'true';

    if (!title) return fail(400, { kind: 'error' as const, error: '请填写歌曲名。' });
    if (title.length > 120 || artist.length > 120 || note.length > 200) {
      return fail(400, { kind: 'error' as const, error: '输入内容超出长度限制。' });
    }

    const language: SongLanguage = isSongLanguage(languageRaw) ? languageRaw : '其他';
    const status: SongStatus = isSongStatus(statusRaw) ? statusRaw : 'ready';
    const tags = parseTagsInput(tagsRaw);

    try {
      await saveSong({ id: id || undefined, title, artist, language, status, tags, note, isPublic }, platform);
      return {
        kind: 'message' as const,
        message: id ? `已保存《${title}》` : `已添加《${title}》`
      };
    } catch (err) {
      return handleDbError(err, '保存歌曲失败。');
    }
  },

  deleteSong: async ({ request, locals, platform }) => {
    if (!locals.isAdmin) return fail(401, { kind: 'error' as const, error: '未登录。' });
    const fd = await request.formData();
    const id = String(fd.get('id') ?? '').trim();
    if (!id) return fail(400, { kind: 'error' as const, error: '缺少歌曲 ID。' });

    try {
      await deleteSong(id, platform);
      return { kind: 'message' as const, message: '歌曲已删除。' };
    } catch (err) {
      return handleDbError(err, '删除失败。');
    }
  },

  bulkUpdateSongs: async ({ request, locals, platform }) => {
    if (!locals.isAdmin) return fail(401, { kind: 'error' as const, error: '未登录。' });
    const fd = await request.formData();
    const action = String(fd.get('bulkAction') ?? '').trim() as BulkSongAction;
    const ids = fd.getAll('id').map((v) => String(v).trim()).filter(Boolean);

    const validActions: BulkSongAction[] = [
      'setPublic',
      'setPrivate',
      'setReady',
      'setLearning',
      'setResting',
      'delete'
    ];
    if (!validActions.includes(action) || ids.length === 0) {
      return fail(400, { kind: 'error' as const, error: '无效的批量操作。' });
    }

    try {
      const count = await bulkUpdateSongs(ids, action, platform);
      const labelMap: Record<BulkSongAction, string> = {
        setPublic: `已公开 ${count} 首曲目`,
        setPrivate: `已隐藏 ${count} 首曲目`,
        setReady: `已将 ${count} 首设为可唱`,
        setLearning: `已将 ${count} 首设为学习中`,
        setResting: `已将 ${count} 首设为暂不开放`,
        delete: `已删除 ${count} 首曲目`
      };
      return { kind: 'bulk-message' as const, message: labelMap[action] };
    } catch (err) {
      return handleDbError(err, '批量操作失败。');
    }
  },

  /* ADMIN-ONLY: Parse Netease / QQ Music / Plain Text playlists */
  parseImport: async ({ request, locals, platform }) => {
    if (!locals.isAdmin) return fail(401, { kind: 'import-error' as const, error: '未登录。' });
    const fd = await request.formData();
    const sourceRaw = String(fd.get('source') ?? 'auto').trim();
    const input = String(fd.get('importInput') ?? '').trim();

    const source: ImportSource =
      sourceRaw === 'netease' || sourceRaw === 'qq' || sourceRaw === 'text' ? sourceRaw : 'auto';

    try {
      const existingKeys = await listExistingSongKeys(platform);
      const preview = await parseImportInput(source, input, existingKeys);
      return { kind: 'import-preview' as const, preview };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '解析失败，请检查链接或稍后重试。';
      return fail(400, { kind: 'import-error' as const, error: msg, source, importInput: input });
    }
  },

  confirmImport: async ({ request, locals, platform }) => {
    if (!locals.isAdmin) return fail(401, { kind: 'error' as const, error: '未登录。' });
    const fd = await request.formData();
    const payloadRaw = String(fd.get('tracksJson') ?? '');
    const statusRaw = String(fd.get('defaultStatus') ?? 'ready');
    const isPublic = fd.get('defaultPublic') === 'on' || fd.get('defaultPublic') === 'true';

    const status: SongStatus = isSongStatus(statusRaw) ? statusRaw : 'ready';

    let parsed: unknown;
    try {
      parsed = JSON.parse(payloadRaw);
      if (!Array.isArray(parsed)) throw new Error();
    } catch {
      return fail(400, { kind: 'error' as const, error: '导入数据格式无效。' });
    }

    const entries = parsed
      .slice(0, 300)
      .filter((item): item is Record<string, unknown> => item !== null && typeof item === 'object')
      .map((item) => ({
        title: String(item.title ?? '').trim().slice(0, 120),
        artist: String(item.artist ?? '').trim().slice(0, 120),
        language: (isSongLanguage(String(item.language ?? '')) ? item.language : '其他') as SongLanguage,
        status,
        tags: Array.isArray(item.tags)
          ? Array.from(new Set(item.tags.map((t) => String(t).trim()).filter(Boolean))).slice(0, 8)
          : [],
        note: '',
        isPublic
      }))
      .filter((e) => e.title !== '');

    if (entries.length === 0) {
      return fail(400, { kind: 'error' as const, error: '请至少勾选一首有效曲目进行导入。' });
    }

    try {
      const existingKeys = await listExistingSongKeys(platform);
      const uniqueEntries: typeof entries = [];
      let skipped = 0;
      for (const entry of entries) {
        const key = normalizeSongKey(entry.title, entry.artist);
        if (existingKeys.has(key)) {
          skipped++;
          continue;
        }
        existingKeys.add(key);
        uniqueEntries.push(entry);
      }

      if (uniqueEntries.length === 0) {
        return fail(400, { kind: 'error' as const, error: '所选曲目均已在曲库中，无需重复导入。' });
      }

      const inserted = await insertSongsBatch(uniqueEntries, platform);
      const totalSkipped = skipped + (uniqueEntries.length - inserted);
      if (inserted === 0) {
        return fail(400, { kind: 'error' as const, error: '所选曲目均已在曲库中，无需重复导入。' });
      }
      const message =
        totalSkipped > 0 ? `已导入 ${inserted} 首曲目（跳过 ${totalSkipped} 首重复）` : `已导入 ${inserted} 首曲目`;
      return { kind: 'message' as const, message };
    } catch (err) {
      return handleDbError(err, '导入曲目失败。');
    }
  },

  handleRequest: async ({ request, locals, platform }) => {
    if (!locals.isAdmin) return fail(401, { kind: 'error' as const, error: '未登录。' });
    const fd = await request.formData();
    const id = String(fd.get('id') ?? '').trim();
    const decision = String(fd.get('decision') ?? '').trim();

    if (!id || (decision !== 'accepted' && decision !== 'refused')) {
      return fail(400, { kind: 'error' as const, error: '无效的愿望单操作。' });
    }

    try {
      await handleSongRequest(id, decision, platform);
      return {
        kind: 'message' as const,
        message: decision === 'accepted' ? '已接受并加入曲库（学习中）' : '已标记为暂不采纳'
      };
    } catch (err) {
      return handleDbError(err, '处理愿望失败。');
    }
  },

  linkRequest: async ({ request, locals, platform }) => {
    if (!locals.isAdmin) return fail(401, { kind: 'error' as const, error: '未登录。' });
    const fd = await request.formData();
    const id = String(fd.get('id') ?? '').trim();
    const songId = String(fd.get('songId') ?? '').trim();

    if (!id || !songId) {
      return fail(400, { kind: 'error' as const, error: '缺少必要参数。' });
    }

    try {
      await linkRequestToExistingSong(id, songId, platform);
      return { kind: 'message' as const, message: '已关联到曲库已有曲目' };
    } catch (err) {
      return handleDbError(err, '关联失败。');
    }
  },

  deleteRequest: async ({ request, locals, platform }) => {
    if (!locals.isAdmin) return fail(401, { kind: 'error' as const, error: '未登录。' });
    const fd = await request.formData();
    const id = String(fd.get('id') ?? '').trim();
    if (!id) return fail(400, { kind: 'error' as const, error: '缺少愿望 ID。' });

    try {
      await deleteSongRequest(id, platform);
      return { kind: 'message' as const, message: '愿望记录已删除' };
    } catch (err) {
      return handleDbError(err, '删除失败。');
    }
  },

  saveSettings: async ({ request, locals, platform }) => {
    if (!locals.isAdmin) return fail(401, { kind: 'settings-error' as const, error: '未登录。' });

    const fd = await request.formData();
    const siteName = String(fd.get('siteName') ?? '').trim().slice(0, 40) || DEFAULT_SETTINGS.siteName;
    const heroTitle = String(fd.get('heroTitle') ?? '').trim().slice(0, 40);
    const tagline = String(fd.get('tagline') ?? '').trim().slice(0, 120);
    const announcement = String(fd.get('announcement') ?? '').trim().slice(0, 140);
    const streamUrl = String(fd.get('streamUrl') ?? '').trim().slice(0, 260);
    const streamLabel = String(fd.get('streamLabel') ?? '').trim().slice(0, 24) || DEFAULT_SETTINGS.streamLabel;
    const extraLinksRaw = String(fd.get('extraLinksJson') ?? '[]');
    const copyPrefix = String(fd.get('copyPrefix') ?? '').trim().slice(0, 20);
    const avatarUrl = String(fd.get('avatarUrl') ?? '').trim().slice(0, 400);
    const themePresetRaw = String(fd.get('themePreset') ?? 'vermilion').trim();
    const fontStyleRaw = String(fd.get('fontStyle') ?? 'serif').trim();
    const radiusStyleRaw = String(fd.get('radiusStyle') ?? 'balanced').trim();
    const defaultColorModeRaw = String(fd.get('defaultColorMode') ?? 'system').trim();
    const customCssRaw = String(fd.get('customCss') ?? '').slice(0, 8000);
    const avatarDataUrl = String(fd.get('avatarDataUrl') ?? '').trim();
    const clearAvatar = fd.get('clearAvatar') === '1';

    if (!heroTitle) {
      return fail(400, { kind: 'settings-error' as const, error: '主标题不能为空。' });
    }
    if (!isSafeUrl(streamUrl, false)) {
      return fail(400, { kind: 'settings-error' as const, error: '主链接需以 http:// 或 https:// 开头。' });
    }
    if (!isSafeUrl(avatarUrl, true)) {
      return fail(400, { kind: 'settings-error' as const, error: '头像图片地址格式不合法。' });
    }

    let extraLinks: SocialLink[] = [];
    try {
      const parsedLinks = JSON.parse(extraLinksRaw);
      if (Array.isArray(parsedLinks)) {
        for (const item of parsedLinks.slice(0, 4)) {
          if (!item || typeof item !== 'object') continue;
          const label = String((item as Record<string, unknown>).label ?? '').trim().slice(0, 24);
          const url = String((item as Record<string, unknown>).url ?? '').trim().slice(0, 260);
          if (!label && !url) continue;
          if (!label || !url || !isSafeUrl(url, false)) {
            return fail(400, {
              kind: 'settings-error' as const,
              error: '扩展链接需同时填写名称与有效的 http(s) 地址。'
            });
          }
          extraLinks.push({ label, url });
        }
      }
    } catch {
      return fail(400, { kind: 'settings-error' as const, error: '扩展链接格式无效。' });
    }

    let avatarUpload: AssetUpload | null = null;

    if (avatarDataUrl) {
      avatarUpload = validateImageDataUrl(avatarDataUrl);
      if (!avatarUpload) {
        return fail(400, { kind: 'settings-error' as const, error: '头像图片无效、格式不匹配或压缩后仍超过限制。' });
      }
    }

    const settings: SiteSettings = {
      siteName,
      heroTitle,
      tagline,
      announcement,
      streamUrl,
      streamLabel,
      extraLinks,
      copyPrefix,
      avatarUrl,
      themePreset: (isThemePreset(themePresetRaw) ? themePresetRaw : 'vermilion') as ThemePreset,
      fontStyle: (isFontStyle(fontStyleRaw) ? fontStyleRaw : 'serif') as FontStyle,
      radiusStyle: (isRadiusStyle(radiusStyleRaw) ? radiusStyleRaw : 'balanced') as RadiusStyle,
      defaultColorMode: (isDefaultColorMode(defaultColorModeRaw) ? defaultColorModeRaw : 'system') as DefaultColorMode,
      customCss: sanitizeCustomCss(customCssRaw)
    };

    try {
      await saveSettingsAndAssets(
        settings,
        { avatar: avatarUpload },
        { avatar: clearAvatar },
        platform
      );
      return { kind: 'message' as const, message: '页面设置已保存' };
    } catch (err) {
      return fail(500, {
        kind: 'settings-error' as const,
        error: err instanceof Error ? err.message : '保存设置失败。'
      });
    }
  },

  loadDemo: async ({ locals, platform }) => {
    if (!locals.isAdmin) return fail(401, { kind: 'error' as const, error: '未登录。' });
    try {
      const added = await loadDemoSongsIntoCatalog(platform);
      return {
        kind: 'message' as const,
        message: added > 0 ? `已载入 ${added} 首示例曲目` : '示例曲目已在曲库中'
      };
    } catch (err) {
      return handleDbError(err, '载入示例失败。');
    }
  },

  resetData: async ({ locals, platform }) => {
    if (!locals.isAdmin) return fail(401, { kind: 'error' as const, error: '未登录。' });
    try {
      await resetAllData(platform);
      return { kind: 'message' as const, message: '已清空全部曲目、愿望单与页面配置' };
    } catch (err) {
      return handleDbError(err, '清空数据失败。');
    }
  },

  logout: async ({ cookies, url }) => {
    clearAdminSessionCookie(cookies, url);
    redirect(303, '/admin/login');
  }
};
