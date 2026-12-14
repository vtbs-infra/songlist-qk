<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';

  let {
    current,
    total,
    onChange
  }: {
    current: number;
    total: number;
    onChange: (page: number) => void;
  } = $props();

  const pages = $derived.by(() => {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const list: Array<number | 'gap'> = [1];
    if (current > 3) list.push('gap');
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let p = start; p <= end; p++) list.push(p);
    if (current < total - 2) list.push('gap');
    list.push(total);
    return list;
  });
</script>

{#if total > 1}
  <nav class="flex items-center justify-center gap-1 pt-8" aria-label="分页导航">
    <button
      type="button"
      class="btn btn-ghost btn-icon"
      disabled={current <= 1}
      onclick={() => onChange(current - 1)}
      aria-label="上一页"
    >
      <Icon name="chevron-left" size={15} />
    </button>

    {#each pages as item, idx (idx)}
      {#if item === 'gap'}
        <span class="px-1.5 text-xs text-[var(--text-muted)]">…</span>
      {:else}
        <button
          type="button"
          class="font-mono-num inline-flex h-9 min-w-9 items-center justify-center rounded-[var(--radius-ctrl)] px-2 text-xs transition-colors {item ===
          current
            ? 'bg-[var(--ink-bg)] font-medium text-[var(--ink-fg)]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'}"
          aria-current={item === current ? 'page' : undefined}
          onclick={() => onChange(item)}
        >
          {item}
        </button>
      {/if}
    {/each}

    <button
      type="button"
      class="btn btn-ghost btn-icon"
      disabled={current >= total}
      onclick={() => onChange(current + 1)}
      aria-label="下一页"
    >
      <Icon name="chevron-right" size={15} />
    </button>
  </nav>
{/if}
