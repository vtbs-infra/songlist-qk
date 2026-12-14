import { publicSite } from '#lib/server/site';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ depends }) => {
  depends('site:settings');
  return { site: await publicSite() };
};
