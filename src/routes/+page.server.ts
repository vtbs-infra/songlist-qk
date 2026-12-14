import { fail } from '@sveltejs/kit';
import {
  collectTags,
  consumeRateLimit,
  createSongRequest,
  DatabaseUnavailableError,
  listPublicSongs
} from '$lib/server/db';
import { isSongLanguage } from '$lib/utils';
import type { Actions, PageServerLoad } from './$types';

const RATE_LIMIT_MAX = 6;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

export const load: PageServerLoad = async ({ parent, platform }) => {
  const { settings, dbError } = await parent();
  if (dbError) {
    return {
      catalog: { songs: [], tags: [], settings }
    };
  }

  const songs = await listPublicSongs(platform);
  return {
    catalog: {
      songs,
      tags: collectTags(songs),
      settings
    }
  };
};

export const actions: Actions = {
  submitRequest: async ({ request, getClientAddress, platform }) => {
    const fd = await request.formData();
    const songTitle = String(fd.get('songTitle') ?? '').trim();
    const artist = String(fd.get('artist') ?? '').trim();
    const languageRaw = String(fd.get('language') ?? '中文').trim();
    const message = String(fd.get('message') ?? '').trim();
    const requesterName = String(fd.get('requesterName') ?? '').trim();

    const values = { songTitle, artist, language: languageRaw, message, requesterName };

    if (!songTitle) {
      return fail(400, { kind: 'error' as const, error: '请填写想听的歌名。', values });
    }
    if (songTitle.length > 120) {
      return fail(400, { kind: 'error' as const, error: '歌名请控制在 120 字以内。', values });
    }
    if (artist.length > 120) {
      return fail(400, { kind: 'error' as const, error: '原唱名称请控制在 120 字以内。', values });
    }
    if (message.length > 400) {
      return fail(400, { kind: 'error' as const, error: '留言请控制在 400 字以内。', values });
    }
    if (requesterName.length > 40) {
      return fail(400, { kind: 'error' as const, error: '昵称请控制在 40 字以内。', values });
    }

    const language = isSongLanguage(languageRaw) ? languageRaw : '其他';

    const clientIp =
      request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      getClientAddress();

    try {
      const allowed = await consumeRateLimit(`wish:${clientIp}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS, platform);
      if (!allowed) {
        return fail(429, { kind: 'error' as const, error: '提交过于频繁，请稍后再试。', values });
      }

      await createSongRequest({ songTitle, artist, language, message, requesterName }, platform);
    } catch (err) {
      const errorMsg =
        err instanceof DatabaseUnavailableError ? err.message : '提交失败，请稍后重试。';
      return fail(err instanceof DatabaseUnavailableError ? 503 : 500, {
        kind: 'error' as const,
        error: errorMsg,
        values
      });
    }

    return {
      kind: 'submitted' as const,
      songTitle
    };
  }
};
