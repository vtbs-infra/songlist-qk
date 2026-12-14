import type { DefaultColorMode, FontStyle, RadiusStyle, ThemePreset } from '$lib/types';

export interface ThemePresetMeta {
  id: ThemePreset;
  name: string;
  mood: string;
  patterned: boolean;
  previewBg: string;
  previewHero: string;
  previewSurface: string;
  previewBorder: string;
  previewText: string;
  previewBtn: string;
  previewDarkBg: string;
  previewDarkBtn: string;
  previewPattern: string;
  previewPatternSize: string;
}

export const THEME_PRESET_LIST: ThemePresetMeta[] = [
  {
    id: 'vermilion',
    name: '宣纸朱砂',
    mood: '极简 · 温纸朱红',
    patterned: false,
    previewBg: '#f6f0e4',
    previewHero: '#f1e3ce',
    previewSurface: '#fffcf6',
    previewBorder: '#d8cbb8',
    previewText: '#231b15',
    previewBtn: '#a63222',
    previewDarkBg: '#1a1512',
    previewDarkBtn: '#ee7e63',
    previewPattern: 'none',
    previewPatternSize: 'auto'
  },
  {
    id: 'mono',
    name: '极简黑白',
    mood: '极简 · 纯白锐墨',
    patterned: false,
    previewBg: '#ffffff',
    previewHero: '#f4f4f5',
    previewSurface: '#f7f7f7',
    previewBorder: '#dcdcdc',
    previewText: '#111111',
    previewBtn: '#111111',
    previewDarkBg: '#0a0a0b',
    previewDarkBtn: '#f5f5f5',
    previewPattern: 'none',
    previewPatternSize: 'auto'
  },
  {
    id: 'sage',
    name: '青苔林间',
    mood: '墨韵枝叶 · 林影',
    patterned: true,
    previewBg: '#e7f0e9',
    previewHero: '#d4e7db',
    previewSurface: '#f6fbf7',
    previewBorder: '#bfd4c6',
    previewText: '#13261d',
    previewBtn: '#1b5e41',
    previewDarkBg: '#0f1a15',
    previewDarkBtn: '#64d19d',
    previewPattern: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 76' preserveAspectRatio='xMaxYMid slice'%3E%3Cg fill='none' stroke='%231b5e41' stroke-linecap='round' opacity='0.34'%3E%3Cpath d='M164 -2 C134 16, 112 24, 82 44' stroke-width='1.3'/%3E%3Cpath d='M128 16 C120 32, 108 46, 94 60' stroke-width='0.95'/%3E%3C/g%3E%3Cg fill='%231b5e41' opacity='0.24'%3E%3Cpath d='M132 14 C140 2, 152 6, 146 18 C140 24, 134 20, 132 14 Z'/%3E%3Cpath d='M110 24 C102 12, 110 4, 118 12 C122 18, 116 24, 110 24 Z'/%3E%3Cpath d='M106 44 C116 46, 120 56, 110 60 C102 60, 100 50, 106 44 Z'/%3E%3Cpath d='M88 38 C78 34, 72 44, 80 50 C86 52, 92 44, 88 38 Z'/%3E%3C/g%3E%3C/svg%3E\")",
    previewPatternSize: 'cover'
  },
  {
    id: 'indigo',
    name: '晴空靛蓝',
    mood: '流云潮汐 · 星轨',
    patterned: true,
    previewBg: '#e7effa',
    previewHero: '#d4e4fa',
    previewSurface: '#f7faff',
    previewBorder: '#bfd0ea',
    previewText: '#121f38',
    previewBtn: '#1f4fa3',
    previewDarkBg: '#0e1524',
    previewDarkBtn: '#72a8ff',
    previewPattern: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 76' preserveAspectRatio='xMaxYMid slice'%3E%3Cg fill='none' stroke='%231f4fa3' stroke-linecap='round'%3E%3Cpath d='M-6 64 C36 48, 72 68, 114 44 C134 32, 148 22, 166 26' stroke-width='1.25' opacity='0.34'/%3E%3Cpath d='M44 78 C84 56, 122 46, 166 50' stroke-width='0.95' opacity='0.24'/%3E%3Cpath d='M94 76 A56 56 0 0 1 158 10' stroke-width='0.9' stroke-dasharray='2.5 4.5' opacity='0.32'/%3E%3C/g%3E%3Cg fill='%231f4fa3' opacity='0.36'%3E%3Cpath d='M116 14 Q116 20 122 20 Q116 20 116 26 Q116 20 110 20 Q116 20 116 14 Z'/%3E%3Cpath d='M142 36 Q142 40 146 40 Q142 40 142 44 Q142 40 138 40 Q142 40 142 36 Z'/%3E%3Ccircle cx='94' cy='24' r='1.5'/%3E%3Ccircle cx='134' cy='56' r='1.4'/%3E%3C/g%3E%3C/svg%3E\")",
    previewPatternSize: 'cover'
  },
  {
    id: 'plum',
    name: '樱雾绯梅',
    mood: '落樱掠影 · 梅枝',
    patterned: true,
    previewBg: '#faecf0',
    previewHero: '#f5d8e3',
    previewSurface: '#fff8fa',
    previewBorder: '#e3c3cf',
    previewText: '#2d1520',
    previewBtn: '#9e2a5b',
    previewDarkBg: '#1e1118',
    previewDarkBtn: '#f082ae',
    previewPattern: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 76' preserveAspectRatio='xMaxYMid slice'%3E%3Cg fill='none' stroke='%239e2a5b' stroke-linecap='round' opacity='0.32'%3E%3Cpath d='M58 78 C86 54, 120 46, 164 16' stroke-width='1.1'/%3E%3Cpath d='M164 8 C144 16, 126 16, 106 6' stroke-width='1.05'/%3E%3C/g%3E%3Cg fill='%239e2a5b' opacity='0.26'%3E%3Cpath d='M0 0 C-5.5 -7.5, -3 -13.5, 0 -10.5 C3 -13.5, 5.5 -7.5, 0 0 Z' transform='translate(132 24) rotate(36)'/%3E%3Cpath d='M0 0 C-5.5 -7.5, -3 -13.5, 0 -10.5 C3 -13.5, 5.5 -7.5, 0 0 Z' transform='translate(106 42) rotate(-28) scale(1.12)'/%3E%3Cpath d='M0 0 C-5.5 -7.5, -3 -13.5, 0 -10.5 C3 -13.5, 5.5 -7.5, 0 0 Z' transform='translate(144 48) rotate(-42) scale(0.95)'/%3E%3Cpath d='M0 0 C-5.5 -7.5, -3 -13.5, 0 -10.5 C3 -13.5, 5.5 -7.5, 0 0 Z' transform='translate(82 62) rotate(50) scale(0.92)'/%3E%3Cpath d='M120 10 Q120 14.5 124.5 14.5 Q120 14.5 120 19 Q120 14.5 115.5 14.5 Q120 14.5 120 10 Z' opacity='1'/%3E%3C/g%3E%3C/svg%3E\")",
    previewPatternSize: 'cover'
  }
];

export const FONT_STYLE_LIST: Array<{ id: FontStyle; label: string; hint: string }> = [
  { id: 'serif', label: '典雅宋体', hint: '出版物气质' },
  { id: 'sans', label: '现代无衬线', hint: '干净轻快' }
];

export const RADIUS_STYLE_LIST: Array<{ id: RadiusStyle; label: string; hint: string }> = [
  { id: 'sharp', label: '利落', hint: '2px' },
  { id: 'balanced', label: '均衡', hint: '6px' },
  { id: 'soft', label: '圆润', hint: '12px' }
];

export const COLOR_MODE_LIST: Array<{ id: DefaultColorMode; label: string }> = [
  { id: 'system', label: '跟随系统' },
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' }
];

/** Strip any closing </style> breakout sequences before rendering admin-authored custom CSS. */
export const sanitizeCustomCss = (css: string): string => css.replace(/<\/style/gi, '<\\/style').trim();
