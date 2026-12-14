<script lang="ts">
  import { page } from '$app/state';
  import FermataMark from '$lib/components/identity/FermataMark.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { theme } from '$lib/theme.svelte';

  let {
    isAdmin,
    siteName
  }: {
    isAdmin: boolean;
    siteName: string;
  } = $props();

  const isAdminPage = $derived(page.url.pathname.startsWith('/admin'));
</script>

<header class="border-b border-[var(--border-hairline)]">
  <div class="container-pub flex h-12 items-center justify-between gap-4 md:h-[52px]">
    <div class="flex min-w-0 items-center gap-2.5">
      <a
        href="/"
        class="inline-flex min-w-0 items-center gap-2.5 text-[var(--text-primary)] transition-opacity hover:opacity-80"
      >
        <FermataMark variant="nav" />
        <span class="truncate text-sm font-medium tracking-wide">{siteName}</span>
      </a>

      {#if isAdminPage}
        <span class="text-xs text-[var(--text-muted)]" aria-hidden="true">/</span>
        <span class="text-xs text-[var(--text-secondary)]">管理</span>
      {/if}
    </div>

    <nav class="flex items-center gap-2" aria-label="顶部导航">
      {#if isAdminPage}
        <a
          href="/"
          class="inline-flex items-center gap-1 px-2 py-1 text-xs text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <span>公开歌单</span>
          <Icon name="arrow-up-right" size={13} />
        </a>
      {:else if isAdmin}
        <a
          href="/admin"
          class="inline-flex items-center px-2 py-1 text-xs text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          管理
        </a>
      {/if}

      <button
        type="button"
        class="btn btn-ghost btn-icon"
        onclick={() => theme.toggle()}
        aria-pressed={theme.isDark}
        aria-label={theme.isDark ? '切换到浅色外观' : '切换到深色外观'}
        title={theme.isDark ? '切换到浅色外观' : '切换到深色外观'}
      >
        <Icon name={theme.isDark ? 'sun' : 'moon'} size={15} />
      </button>
    </nav>
  </div>
</header>
