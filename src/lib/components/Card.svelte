<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    labelledby,
    class: className,
    children
  }: { labelledby?: string; class?: string; children: Snippet } = $props();
</script>

<section class={['card', className]} aria-labelledby={labelledby}>{@render children()}</section>

<style>
  /* Layered, so callers can lay a card out with utility classes. */
  @layer components {
    .card {
      padding: 20px;
      border: 1px solid var(--border-hairline);
      border-radius: var(--control);
      background: var(--bg-surface);
    }
  }
</style>
