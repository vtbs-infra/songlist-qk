<script lang="ts">
  import { pageSize } from '#lib/domain/catalog';
  import Icon from './Icon.svelte';
  let {
    page,
    count,
    change,
    label = '曲库分页'
  }: { label?: string; page: number; count: number; change: (page: number) => void } = $props();
  const pages = $derived(Math.ceil(count / pageSize));
  // First, last and the neighbours of the current page; 0 marks a gap.
  const items = $derived.by(() => {
    const list: number[] = [];
    for (let n = 1; n <= pages; n++) {
      if (n === 1 || n === pages || Math.abs(n - page) <= 1) list.push(n);
      else if (list.at(-1) !== 0) list.push(0);
    }
    return list;
  });
</script>

{#if pages > 1}
  <nav aria-label={label} class="flex justify-center items-center gap-1 pt-8">
    <button class="icon-btn" aria-label="上一页" disabled={page <= 1} onclick={() => change(page - 1)}>
      <Icon name="chevron-left" size={15} />
    </button>
    {#each items as n, i (i)}
      {#if n}
        <button
          class="font-mono"
          aria-label={'第 ' + n + ' 页'}
          aria-current={n === page ? 'page' : undefined}
          onclick={() => change(n)}
        >
          {n}
        </button>
      {:else}<span class="px-1.5 text-xs text-muted" aria-hidden="true">…</span>{/if}
    {/each}
    <button
      class="icon-btn"
      aria-label="下一页"
      disabled={page >= pages}
      onclick={() => change(page + 1)}
    >
      <Icon name="chevron-right" size={15} />
    </button>
  </nav>
{/if}

<style>
  .font-mono {
    min-width: 36px;
    height: 36px;
    padding-inline: 8px;
    border-radius: var(--control);
    font-size: 12px;
    color: var(--text-secondary);
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }
  .font-mono:hover {
    background: var(--bg-subtle);
    color: var(--text-primary);
  }
  .font-mono[aria-current='page'] {
    background: var(--ink-bg);
    color: var(--ink-fg);
    font-weight: 500;
  }
</style>
