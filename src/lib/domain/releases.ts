const stable = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
export const upstream = 'vtbs-infra/songlist-qk';

export function compareTags(a: string, b: string) {
  const left = stable.exec(a);
  const right = stable.exec(b);
  if (!left || !right) throw new Error('无效的版本号');
  for (let i = 1; i <= 3; i++) {
    const delta = Number(left[i]) - Number(right[i]);
    if (delta) return delta;
  }
  return 0;
}

// Only used in the signed-in dashboard. No GitHub token is needed or forwarded.
export async function latestTag(request: typeof fetch) {
  let latest = '';
  for (let page = 1; page <= 10; page++) {
    const response = await request(
      'https://api.github.com/repos/' + upstream + '/tags?per_page=100&page=' + page,
      {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(5000)
      }
    );
    if (!response.ok) throw new Error('版本查询失败');
    const tags = await response.json();
    if (!Array.isArray(tags)) throw new Error('无效的标签列表');
    for (const tag of tags) {
      if (
        typeof tag?.name === 'string' &&
        stable.test(tag.name) &&
        (!latest || compareTags(tag.name, latest) > 0)
      )
        latest = tag.name;
    }
    if (tags.length < 100) return latest;
  }
  throw new Error('无法读取全部标签');
}
