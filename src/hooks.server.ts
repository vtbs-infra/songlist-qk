import { json, redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { session } from '#lib/server/auth';

export const handle: Handle = async ({ event, resolve }) => {
  const route = event.route.id;
  const api = (route + '/').startsWith('/api/admin/');
  if (!api && route !== '/admin' && !route?.startsWith('/admin/')) return resolve(event);
  event.setHeaders({ 'cache-control': 'private, no-store', 'referrer-policy': 'same-origin' });
  if (
    event.request.method !== 'GET' &&
    event.request.method !== 'HEAD' &&
    event.request.headers.get('origin') !== event.url.origin
  ) {
    return json({ error: 'forbidden' }, { status: 403 });
  }
  if (route !== '/admin') {
    const current = await session(event.cookies);
    if (!current) {
      if (api)
        return json(
          { error: 'unauthorized' },
          { status: 401, headers: { 'cache-control': 'no-store' } }
        );
      redirect(303, '/admin');
    }
    event.locals.expiresAt = current.expiresAt;
  }
  return resolve(event);
};
