import { error, redirect } from '@sveltejs/kit';
import type { Site } from '#lib/server/site';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
  const res = await fetch('/api/admin/auth');
  if (!res.ok) error(503, '无法读取登录状态');
  const data: { authenticated: boolean; setup: boolean; salt: string; site: Site | null } =
    await res.json();
  if (data.authenticated) redirect(303, '/admin/dashboard');
  return data;
};
