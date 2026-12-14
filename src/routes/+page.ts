import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import type { Site } from '#lib/server/site';

export const prerender = true;
export const ssr = false;

export const load: PageLoad = async ({ fetch, depends }) => {
  depends('site:settings');
  const response = await fetch('/api/site');
  if (!response.ok) error(503, '站点信息暂时不可用');
  const site: Site | null = await response.json();
  return { site };
};
