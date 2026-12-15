<script lang="ts">
  import '../lib/styles/app.css';
  import Mark from '../lib/components/Mark.svelte';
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
    <div class="wrap flex items-center gap-4">
      <a class="brand" data-sveltekit-reload href={resolve('/')}><Mark small /><span>{name}</span></a>
      {#if admin}<span class="text-muted text-sm">/&emsp;管理</span>{/if}
      <div class="ml-auto flex items-center gap-4 shrink-0">
        {#if admin}<a class="text-secondary text-sm" data-sveltekit-reload href={resolve('/')}>
            公开歌单 ↗
          </a>{/if}
        <button type="button" class="mode" aria-label="切换明暗模式" onclick={flip}>
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path class="moon" d="M20.8 14.2A9 9 0 0 1 9.8 3.1a9.1 9.1 0 1 0 11 11.1Z" />
            <g class="sun">
              <circle cx="12" cy="12" r="4" /><path
                d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"
              />
            </g>
          </svg>
        </button>
      </div>
    </div>
  </header>
  {@render children()}
  <footer class="wrap text-muted text-sm">
    <span>© {new Date().getFullYear()} {name}</span>
    {#if !admin}<a data-sveltekit-reload href={resolve('/admin')}>管理入口</a>{/if}
  </footer>
</div>

<style>
  header {
    position: sticky;
    top: 0;
    z-index: 5;
    border-bottom: 1px solid var(--border-hairline);
    background: var(--bg-sticky);
    backdrop-filter: blur(12px);
  }
  header > div {
    height: 62px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 18px;
    min-width: 0;
  }
  .brand span {
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
  .brand :global(svg) {
    flex-shrink: 0;
  }
  .mode {
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    margin-right: -10px;
    border-radius: 50%;
  }
  .mode:hover {
    background: var(--bg-subtle);
  }
  .sun,
  :global([data-mode='dark']) .moon {
    display: none;
  }
  :global([data-mode='dark']) .sun {
    display: inline;
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    border-top: 1px solid var(--border-hairline);
    padding-block: 22px;
    overflow-wrap: anywhere;
  }
  footer a {
    flex-shrink: 0;
  }
  @media (max-width: 767px) {
    header > div {
      height: 56px;
    }
    .brand {
      font-size: 16px;
    }
  }
</style>
