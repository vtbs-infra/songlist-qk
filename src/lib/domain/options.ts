export const languages = ['zh', 'yue', 'ja', 'en', 'ko', 'other'] as const;
export const languageNames = ['国语', '粤语', '日语', '英语', '韩语', '其他'] as const;
export const statuses = ['ready', 'learning', 'paused'] as const;
export const themes = ['vermilion', 'mono', 'sage', 'indigo', 'plum'] as const;
export const modes = ['system', 'light', 'dark'] as const;
export const corners = ['sharp', 'balanced', 'soft'] as const;
export const titles = ['serif', 'sans'] as const;

let segments: Intl.Segmenter | undefined;
export function lengthOf(text: string) {
  segments ??= new Intl.Segmenter('zh', { granularity: 'grapheme' });
  return Array.from(segments.segment(text)).length;
}

export function parseTags(value: string) {
  const names = new Map<string, string>();
  for (const part of value.split(/[,，、;；]/u)) {
    const name = part.normalize('NFKC').trim();
    if (!name) continue;
    // UTF-16 length bounds the grapheme count. Most imported tags need no segmentation.
    if (name.length > 12 && lengthOf(name) > 12) throw new Error('每个标签最多 12 个字');
    const key = name.toLowerCase();
    if (!names.has(key)) names.set(key, name);
  }
  if (names.size > 8) throw new Error('最多添加 8 个标签');
  return [...names].map(([key, name]) => ({ key, name }));
}
