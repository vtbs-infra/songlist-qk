import { env } from 'cloudflare:workers';
import { building, dev } from '$app/env';
import { json } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { session } from '#lib/server/auth';
import { publicSite } from '#lib/server/site';

export const handle: Handle = async ({ event, resolve }) => {
  const route = event.route.id;
  if (event.url.pathname === '/' && !building && !event.isDataRequest) {
    if (event.request.method !== 'GET' && event.request.method !== 'HEAD')
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
    const marker = '<!--songlist-site-->';
    const inject = (html: string, site: unknown) => {
      const settings = JSON.stringify(site).replaceAll('<', '\\u003c');
      return html.replace(
        marker,
        () => '<script type="application/json" id="songlist-site">' + settings + '</script>'
      );
    };
    if (dev) {
      const site = await publicSite();
      return resolve(event, { transformPageChunk: ({ html }) => inject(html, site) });
    }
    const [shell, site] = await Promise.all([
      env.ASSETS.fetch(new URL('/_shell', event.url)).then(async (r) => (r.ok ? await r.text() : '')),
      publicSite()
    ]);
    if (!shell.includes(marker)) return new Response('Template unavailable', { status: 503 });
    return new Response(event.request.method === 'HEAD' ? null : inject(shell, site), {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
  if (!route?.startsWith('/api/admin/')) return resolve(event);
  const headers = { 'cache-control': 'private, no-store', 'referrer-policy': 'same-origin' };
  if (
    event.request.method !== 'GET' &&
    event.request.method !== 'HEAD' &&
    event.request.headers.get('origin') !== event.url.origin
  ) {
    return json({ error: 'forbidden' }, { status: 403, headers });
  }
  if (route !== '/api/admin/auth') {
    const current = await session(event.cookies);
    if (!current) return json({ error: 'unauthorized' }, { status: 401, headers });
    event.locals.expiresAt = current.expiresAt;
  }
  event.setHeaders(headers);
  return resolve(event);
};
