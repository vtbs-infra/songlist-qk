import { env } from 'cloudflare:workers';
import { building, dev } from '$app/env';
import { json } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { session } from '#lib/server/auth';
import { schemaCurrent } from '#lib/server/db/migrate';
import { quotaMessage } from '#lib/server/db/quota';
import { publicState } from '#lib/server/site';

export const handle: Handle = async ({ event, resolve }) => {
  const route = event.route.id;
  if (event.url.pathname === '/' && !building && !event.isDataRequest) {
    if (event.request.method !== 'GET' && event.request.method !== 'HEAD')
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
    const marker = '<!--songlist-site-->';
    const inject = (html: string, site: string) => {
      const settings = site.replaceAll('<', '\\u003c');
      return html.replace(
        marker,
        () => '<script type="application/json" id="songlist-site">' + settings + '</script>'
      );
    };
    if (dev) {
      const site = await publicState();
      return resolve(event, { transformPageChunk: ({ html }) => inject(html, site) });
    }
    const [shell, site] = await Promise.all([
      env.ASSETS.fetch(new URL('/_shell', event.url)).then(async (r) => (r.ok ? await r.text() : '')),
      publicState()
    ]);
    if (!shell.includes(marker)) return new Response('Template unavailable', { status: 503 });
    return new Response(event.request.method === 'HEAD' ? null : inject(shell, site), {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
  if (!route?.startsWith('/api/admin/')) return resolve(event);
  const headers = { 'cache-control': 'private, no-store', 'referrer-policy': 'same-origin' };
  const write = event.request.method !== 'GET' && event.request.method !== 'HEAD';
  if (write && event.request.headers.get('origin') !== event.url.origin) {
    return json({ error: 'forbidden' }, { status: 403, headers });
  }
  if (route !== '/api/admin/auth') {
    const current = await session(event.cookies);
    if (!current) return json({ error: 'unauthorized' }, { status: 401, headers });
    event.locals.expiresAt = current.expiresAt;
    if (write && route !== '/api/admin/logout') {
      try {
        if (!(await schemaCurrent()))
          return json({ message: '数据库需要升级，请退出后重新登录' }, { status: 409, headers });
      } catch (error) {
        const message = quotaMessage(error) ?? '无法确认数据库版本，请检查迁移和绑定后重试';
        return json({ message }, { status: 503, headers });
      }
    }
  }
  event.setHeaders(headers);
  return resolve(event);
};
