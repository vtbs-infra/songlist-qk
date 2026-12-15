import { quotaMessage } from '#lib/server/db/quota';
import { json } from '@sveltejs/kit';
import { publicSite } from '#lib/server/site';
import type { RequestHandler } from './$types';
import { account, allowLogin, claim, matches, session, signIn } from '#lib/server/auth';
import { migrate } from '#lib/server/db/migrate';
import { lengthOf } from '#lib/domain/options';

export const GET: RequestHandler = async ({ cookies }) => {
  if (await session(cookies)) return json({ authenticated: true });
  const [admin, site] = await Promise.all([account(), publicSite()]);
  return json({ authenticated: false, setup: !admin, salt: admin?.salt ?? crypto.randomUUID(), site });
};

const fail = (status: number, body: { message: string }) => json(body, { status });

export const POST: RequestHandler = async ({ request, cookies }) => {
  if (Number(request.headers.get('content-length')) > 4096)
    return fail(413, { message: '提交内容过长' });
  const data = await request.formData().catch(() => null);
  if (!data || !['setup', 'login'].includes(String(data.get('action'))))
    return fail(400, { message: '无效的登录请求' });
  const credential = data.get('credential');
  const salt = data.get('salt');
  if (
    typeof credential !== 'string' ||
    !/^[0-9a-f]{64}$/.test(credential) ||
    typeof salt !== 'string' ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(salt)
  ) {
    return fail(400, { message: '请刷新页面后重新提交' });
  }
  try {
    const admin = await account();
    if (data.get('action') === 'setup') {
      if (admin) return fail(409, { message: '站点已初始化，请登录' });
      const name = data.get('name');
      if (typeof name !== 'string' || !name.trim() || name.length > 256 || lengthOf(name.trim()) > 40) {
        return fail(400, { message: '请输入 1 至 40 个字的站名' });
      }
      await migrate();
      if (!(await claim(name.trim(), salt, credential)))
        return fail(409, { message: '站点已初始化，请登录' });
      await signIn(cookies, salt);
    } else {
      if (!admin) return fail(409, { message: '请先初始化站点' });
      const key = await allowLogin(request.headers.get('cf-connecting-ip') || 'local');
      if (!key) return fail(429, { message: '尝试次数过多，请在 10 分钟后重试' });
      if (admin.salt !== salt || !matches(admin, credential))
        return fail(403, { message: '密码不正确，请重新输入' });
      await migrate();
      await signIn(cookies, salt, key);
    }
  } catch (error) {
    return fail(503, { message: quotaMessage(error) ?? '数据库暂时不可用，请检查迁移和绑定后重试' });
  }
  return new Response(null, { status: 204 });
};
