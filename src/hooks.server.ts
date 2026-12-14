import { redirect, type Handle } from '@sveltejs/kit';
import { verifySessionCookie } from '$lib/server/auth';

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.isAdmin = await verifySessionCookie(event.cookies, event.platform);

  const routeId = event.route.id ?? '';
  const isLoginRoute = routeId === '/admin/login';
  const isAdminRoute = routeId === '/admin' || routeId.startsWith('/admin/');

  if (isAdminRoute && !isLoginRoute && !event.locals.isAdmin) {
    redirect(303, '/admin/login');
  }

  if (isLoginRoute && event.locals.isAdmin) {
    redirect(303, '/admin');
  }

  return resolve(event);
};
