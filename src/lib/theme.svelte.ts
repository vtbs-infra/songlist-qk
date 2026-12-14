import { browser } from '$app/environment';
import type { DefaultColorMode } from '$lib/types';

export const THEME_STORAGE_KEY = 'fermata-theme';

export const THEME_COLORS = {
  light: '#f8f5ef',
  dark: '#191816'
} as const;

let isDarkState = $state(false);

const syncMetaColor = (dark: boolean) => {
  const bg = browser ? getComputedStyle(document.documentElement).getPropertyValue('--bg-canvas').trim() : '';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', bg || (dark ? THEME_COLORS.dark : THEME_COLORS.light));
};

export const theme = {
  get isDark() {
    return isDarkState;
  },
  init(defaultMode: DefaultColorMode = 'system') {
    if (!browser) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      saved = null;
    }

    if (saved === 'dark' || saved === 'light') {
      isDarkState = saved === 'dark';
    } else if (defaultMode === 'dark') {
      isDarkState = true;
    } else if (defaultMode === 'light') {
      isDarkState = false;
    } else {
      isDarkState = window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    document.documentElement.classList.toggle('dark', isDarkState);
    syncMetaColor(isDarkState);
  },
  set(dark: boolean) {
    isDarkState = dark;
    if (!browser) return;
    document.documentElement.classList.toggle('dark', dark);
    syncMetaColor(dark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  },
  toggle() {
    this.set(!isDarkState);
  }
};
