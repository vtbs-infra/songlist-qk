import { fail } from '@sveltejs/kit';
import { timingSafeEqual } from 'node:crypto';
import { configuredPassword } from '#lib/server/db/client';
import { migrate } from '#lib/server/db/migrate';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store' });
  return { configured: Boolean(configuredPassword()) };
};

// Phase 0 only. No persistent login or unauthenticated database setup.
export const actions: Actions = {
  default: async ({ request }) => {
    const expected = configuredPassword();
    if (!expected) return fail(503, { message: '请先配置管理员密码。' });
    const input = (await request.formData()).get('password');
    const digest = async (value: string) =>
      new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
    if (typeof input !== 'string' || !timingSafeEqual(await digest(input), await digest(expected))) {
      return fail(403, { message: '密码不正确。' });
    }
    try {
      const version = await migrate();
      return { message: '数据库已就绪，迁移版本 ' + version };
    } catch (error) {
      console.error('Database setup failed', error instanceof Error ? error.message : 'Unknown error');
      return fail(503, { message: '迁移未完成。请检查部署日志，修复后重试。' });
    }
  }
};
