import { error, redirect } from '@sveltejs/kit';
import type { Site } from '#lib/server/site';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
  const res = await fetch('/api/admin/dashboard');
  if (res.status === 401) redirect(303, '/admin');
  if (!res.ok) error(503, '无法读取管理信息');
  return (await res.json()) as {
    site: Site | null;
    settings: import('#lib/domain/settings').Settings | null;
    schema: number;
    pending: boolean;
    pendingWishes: number;
    version: string;
    updateFile: string;
  };
};
