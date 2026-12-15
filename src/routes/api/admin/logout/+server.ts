import { redirect } from '@sveltejs/kit';
import { signOut } from '#lib/server/auth';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ cookies, url }) => {
  await signOut(cookies, url.searchParams.get('all') === '1');
  redirect(303, '/admin');
};
