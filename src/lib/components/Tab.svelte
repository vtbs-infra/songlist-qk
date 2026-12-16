<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    pressed,
    count,
    highlight = false,
    disabled = false,
    onclick,
    class: className,
    children
  }: {
    pressed: boolean;
    count?: number | string;
    /** Draws attention to the count, such as unread wishes. */
    highlight?: boolean;
    disabled?: boolean;
    onclick: () => void;
    class?: string;
    children: Snippet;
  } = $props();
</script>

<button class={['tab', className]} aria-pressed={pressed} {disabled} {onclick}>
  {@render children()}{#if count !== undefined}<span class={['count', highlight && 'highlight']}>
      {count}
    </span>{/if}
</button>

<style>
  /* Layered, so callers can resize a tab with utility classes. */
  @layer components {
    .tab {
      padding-bottom: 8px;
      border-bottom: 2px solid transparent;
      margin-bottom: -1px;
      font-size: 14px;
      color: var(--text-secondary);
      transition: color 120ms ease;
    }
    .tab:hover:enabled {
      color: var(--text-primary);
    }
    .tab[aria-pressed='true'] {
      border-color: var(--accent);
      font-weight: 500;
      color: var(--text-primary);
    }
    .count {
      margin-left: 6px;
      font-family: var(--font-mono);
      font-size: 12px;
      font-weight: 400;
      color: var(--text-muted);
    }
    .highlight {
      color: var(--accent);
      font-weight: 500;
    }
  }
</style>
