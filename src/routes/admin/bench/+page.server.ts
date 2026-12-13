import { fail, redirect } from '@sveltejs/kit';
import { authorized, benchCookie, lifetime, passwordMatches, ticket } from '#lib/server/auth';
import { configuredPassword } from '#lib/server/db/client';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ cookies, setHeaders }) => {
  setHeaders({ 'cache-control': 'private, no-store' });
  return { ready: !!configuredPassword(), allowed: authorized(cookies.get(benchCookie)) };
};

const path = '/admin/bench';
export const actions: Actions = {
  login: async ({ cookies, request }) => {
    if (!passwordMatches((await request.formData()).get('password'))) {
      return fail(403, { message: '请检查管理员密码。' });
    }
    cookies.set(benchCookie, ticket(Date.now() + lifetime * 1000), {
      path, httpOnly: true, sameSite: 'strict', maxAge: lifetime
    });
    redirect(303, path);
  },
  logout: ({ cookies }) => {
    cookies.delete(benchCookie, { path });
    redirect(303, path);
  }
};
