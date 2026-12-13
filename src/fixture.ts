export function fixture(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: crypto.randomUUID(),
    title: '示例歌曲 ' + i,
    artist: '演唱者 ' + (i % 90),
    version: i % 3 ? '' : '现场版',
    language: 'zh',
    status: 'ready',
    tags: ['流行', '国语']
  }));
}
