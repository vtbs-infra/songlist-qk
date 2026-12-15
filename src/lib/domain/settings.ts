import { themes, modes, corners, titles, lengthOf } from './options';

export type Settings = {
  name: string;
  title: string;
  description: string;
  announcement: string;
  link: string;
  linkText: string;
  template: string;
  theme: (typeof themes)[number];
  mode: (typeof modes)[number];
  corners: (typeof corners)[number];
  font: (typeof titles)[number];
  avatar: string | null;
  wishes: boolean;
  settingsVersion: number;
};

export const avatarLimit = 64 * 1024;
export const themeNames = {
  vermilion: '宣纸朱砂',
  mono: '极简黑白',
  sage: '青苔林间',
  indigo: '晴空靛蓝',
  plum: '樱雾绯梅'
};

export function cleanSettings(input: Settings): Settings {
  if (
    !input ||
    typeof input.wishes !== 'boolean' ||
    !Number.isSafeInteger(input.settingsVersion) ||
    input.settingsVersion < 0 ||
    !themes.includes(input.theme) ||
    !modes.includes(input.mode) ||
    !corners.includes(input.corners) ||
    !titles.includes(input.font)
  )
    throw new Error('设置格式有误，请刷新后重试');
  function field(key: keyof Settings, label: string, max: number, required = false) {
    const value = input[key];
    if (
      typeof value !== 'string' ||
      value.length > max * 8 ||
      value.includes('\0') ||
      lengthOf(value.trim()) > max
    )
      throw new Error(label + '最多 ' + max + ' 个字');
    if (required && !value.trim()) throw new Error('请填写' + label);
    return value.trim();
  }
  const link = field('link', '直播间链接', 1024);
  if (
    link &&
    (!/^https?:\/\//i.test(link) ||
      !URL.canParse(link) ||
      new URL(link).username ||
      new URL(link).password)
  )
    throw new Error('请输入完整的 https:// 或 http:// 直播间地址');
  const template = field('template', '点歌模板', 120, true);
  if (!template.includes('{歌名}') || /[{}]/.test(template.replace(/\{(歌名|版本|原唱)\}/g, '')))
    throw new Error('模板必须包含 {歌名}，还可使用 {原唱} 和 {版本}');
  if (
    input.avatar !== null &&
    (typeof input.avatar !== 'string' || !/^[a-f0-9]{64}$/.test(input.avatar))
  )
    throw new Error('请重新选择头像');
  return {
    name: field('name', '站名', 40, true),
    title: field('title', '主标题', 60, true),
    description: field('description', '简介', 300),
    announcement: field('announcement', '公告', 150),
    link,
    linkText: field('linkText', '按钮文字', 24, !!link),
    template,
    theme: input.theme,
    mode: input.mode,
    corners: input.corners,
    font: input.font,
    avatar: input.avatar,
    wishes: input.wishes,
    settingsVersion: input.settingsVersion
  };
}
