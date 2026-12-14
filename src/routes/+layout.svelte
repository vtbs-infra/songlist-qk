<script lang="ts">
  import '../app.css';
  import { browser } from '$app/environment';
  import { page } from '$app/state';
  import { onMount, type Snippet } from 'svelte';
  import Header from '$lib/components/Header.svelte';
  import ToastContainer from '$lib/components/ui/ToastContainer.svelte';
  import { sanitizeCustomCss } from '$lib/theme-presets';
  import { theme } from '$lib/theme.svelte';
  import { getCurrentYear } from '$lib/utils';
  import type { LayoutData } from './$types';

  let { data, children }: { data: LayoutData; children: Snippet } = $props();
  const year = getCurrentYear();
  const isAdminPage = $derived(page.url.pathname.startsWith('/admin'));

  const customStyleTag = $derived.by(() => {
    // Strictly isolate admin-authored custom CSS to the public homepage '/' (never admin, login, or 404 pages)
    if (page.route.id !== '/') return '';
    const customCss = sanitizeCustomCss(data.settings.customCss);
    if (!customCss) return '';
    return `<style id="fermata-custom-theme">${customCss}</style>`;
  });

  // Sync preset, font and radius attributes to <html> immediately on client updates
  $effect(() => {
    if (!browser) return;
    const root = document.documentElement;
    root.dataset.preset = data.settings.themePreset;
    root.dataset.font = data.settings.fontStyle;
    root.dataset.radius = data.settings.radiusStyle;
  });

  onMount(() => {
    theme.init(data.settings.defaultColorMode);
  });
</script>

<svelte:head>
  <title>{data.settings.heroTitle} · {data.settings.siteName}</title>
  <meta name="description" content="{data.settings.heroTitle} — {data.settings.tagline || '个人公开歌单与点歌愿望单'}" />
  {#if customStyleTag}
    {@html customStyleTag}
  {/if}
</svelte:head>

<div
  class="flex min-h-screen flex-col text-[var(--text-primary)] {isAdminPage
    ? 'bg-[var(--bg-canvas)]'
    : 'theme-canvas-surface'}"
  data-preset={data.settings.themePreset}
  data-font={data.settings.fontStyle}
  data-radius={data.settings.radiusStyle}
>
  <Header isAdmin={data.isAdmin} siteName={data.settings.siteName} />

  {#if data.dbError}
    <div class="container-pub pt-6">
      <div class="alert alert-danger">{data.dbError}</div>
    </div>
  {/if}

  <main class="flex-1">
    {@render children()}
  </main>

  <footer class="mt-auto border-t border-[var(--border-hairline)] py-6 text-xs text-[var(--text-muted)]">
    <div class="container-pub flex flex-wrap items-center justify-between gap-3">
      <span class="font-mono-num">© {year} {data.settings.siteName}</span>
      <a
        href={data.isAdmin ? '/admin' : '/admin/login'}
        class="transition-colors hover:text-[var(--text-primary)]"
      >
        {data.isAdmin ? '管理后台' : '管理入口'}
      </a>
    </div>
  </footer>
</div>

<ToastContainer />
