<script lang="ts">
  import '../lib/styles/app.css';
  import Mark from '../lib/components/Mark.svelte';
  import Icon from '../lib/components/Icon.svelte';
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import type { LayoutProps } from './$types';

  let { children }: LayoutProps = $props();
  const site = $derived(page.data.site);
  const admin = $derived(page.url.pathname.startsWith('/admin'));
  const name = $derived(site?.name || 'songlist-qk');
  const style = $derived(
    site ? [site.theme, site.mode, site.corners, site.font].join(' ') : 'vermilion system balanced serif'
  );

  $effect(() => {
    if (style) window.dispatchEvent(new Event('songlist-style'));
    // app.html has just applied the style. Serif titles need their own stylesheet.
    if (document.documentElement.dataset.font !== 'sans') void import('../lib/styles/serif.css');
  });
  function flip() {
    const root = document.documentElement;
    const next = root.dataset.mode === 'dark' ? 'light' : 'dark';
    root.dataset.mode = next;
    try {
      localStorage.setItem('songlist-mode', next);
    } catch {
      /* Session-only override */
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg-canvas').trim());
  }
</script>

<svelte:head><meta name="site-style" content={style} /></svelte:head>
<div class="shell">
  <header>
    <div class="page-width flex items-center gap-4">
      <div class="flex items-center gap-2.5 min-w-0">
        <a class="brand" data-sveltekit-reload href={resolve('/')}><Mark small /><span>{name}</span></a>
        {#if admin}<span class="text-xs text-muted" aria-hidden="true">/</span><span
            class="text-xs text-secondary shrink-0"
          >
            管理
          </span>{/if}
      </div>
      <nav class="ml-auto flex items-center gap-2 shrink-0" aria-label="顶部导航">
        {#if admin}<a
            class="inline-flex items-center gap-1 px-2 py-1 text-xs text-secondary"
            data-sveltekit-reload
            href={resolve('/')}
          >
            公开歌单<Icon name="arrow-up-right" size={13} />
          </a>{/if}
        <button type="button" class="btn-icon mode" aria-label="切换明暗模式" onclick={flip}>
          <Icon name="moon" size={15} class="moon" /><Icon name="sun" size={15} class="sun" />
        </button>
      </nav>
    </div>
  </header>
  {@render children()}
  <footer class="page-width text-muted text-xs">
    <span>© <span class="font-mono">{new Date().getFullYear()}</span> {name}</span>
    {#if !admin}<a data-sveltekit-reload href={resolve('/admin')}>管理入口</a>{/if}
  </footer>
</div>

<style>
  .shell {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 5;
    border-bottom: 1px solid var(--border-hairline);
    background: var(--bg-sticky);
    backdrop-filter: blur(12px);
  }
  header > div {
    height: 52px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    font-size: 14px;
    font-weight: 500;
    letter-spacing: 0.025em;
    color: var(--text-primary);
    transition: opacity 120ms ease;
  }
  .brand:hover {
    color: var(--text-primary);
    opacity: 0.8;
  }
  .brand span {
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
  .brand :global(svg) {
    flex-shrink: 0;
  }
  nav a:hover {
    color: var(--text-primary);
  }
  .mode {
    margin-right: -8px;
    color: var(--text-secondary);
  }
  .mode :global(.sun),
  :global([data-mode='dark']) .mode :global(.moon) {
    display: none;
  }
  :global([data-mode='dark']) .mode :global(.sun) {
    display: inline;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-top: 1px solid var(--border-hairline);
    padding-block: 24px;
    overflow-wrap: anywhere;
  }
  footer a {
    flex-shrink: 0;
    transition: color 120ms ease;
  }
  footer a:hover {
    color: var(--text-primary);
  }
  @media (max-width: 767px) {
    header > div {
      height: 48px;
    }
  }
</style>
