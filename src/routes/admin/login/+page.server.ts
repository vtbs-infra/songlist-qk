import { fail, redirect } from '@sveltejs/kit';
import { getAdminPassword, setAdminSessionCookie, verifyAdminPassword } from '$lib/server/auth';
import { consumeRateLimit, DatabaseUnavailableError } from '$lib/server/db';
import type { Actions, PageServerLoad } from './$types';

const LOGIN_LIMIT_MAX = 10;
const LOGIN_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export const load: PageServerLoad = async ({ parent, platform }) => {
  const { dbError } = await parent();
  return {
    hasPasswordConfigured: Boolean(getAdminPassword(platform)),
    dbError
  };
};

export const actions: Actions = {
  default: async ({ request, cookies, url, getClientAddress, platform }) => {
    const fd = await request.formData();
    const password = String(fd.get('password') ?? '');

    if (!getAdminPassword(platform)) {
      return fail(500, {
        error: '尚未配置 ADMIN_PASSWORD 环境变量，请先在 Cloudflare Pages 环境变量或本地 .dev.vars 中配置。'
      });
    }

    const clientIp =
      request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      getClientAddress();

    try {
      const allowed = await consumeRateLimit(`login:${clientIp}`, LOGIN_LIMIT_MAX, LOGIN_LIMIT_WINDOW_MS, platform);
      if (!allowed) {
        return fail(429, { error: '尝试次数过多，请 15 分钟后再试。' });
      }
    } catch (err) {
      if (err instanceof DatabaseUnavailableError) {
        return fail(503, { error: err.message });
      }
      return fail(503, { error: '登录限流服务暂不可用，请稍后重试。' });
    }

    if (!password) {
      return fail(400, { error: '请输入管理员密码。' });
    }

    const ok = await verifyAdminPassword(password, platform);
    if (!ok) {
      return fail(401, { error: '密码不正确，请重试。' });
    }

    await setAdminSessionCookie(cookies, url, platform);
    redirect(303, '/admin');
  }
};
