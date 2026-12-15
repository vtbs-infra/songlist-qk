import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import type { PublicState } from '#lib/server/site';

export const prerender = true;
export const ssr = false;

export const load: PageLoad = () => {
  const data = document.getElementById('songlist-site')?.textContent;
  if (!data) error(503, '站点信息暂时不可用');
  return { site: JSON.parse(data) as PublicState | null };
};
