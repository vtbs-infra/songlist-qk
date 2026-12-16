<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title,
    note,
    eyebrow,
    id
  }: { title: string; note?: string | Snippet; eyebrow?: string; id?: string } = $props();
</script>

<div>
  {#if eyebrow}<span class="font-mono text-accent text-xs">{eyebrow}</span>{/if}
  <h3 {id} class={{ 'mt-1': eyebrow }}>{title}</h3>
  {#if typeof note === 'function'}<p class="note">{@render note()}</p>
  {:else if note}<p class="note">{note}</p>{/if}
</div>

<style>
  @layer components {
    .note {
      margin-top: 2px;
      font-size: 12px;
      color: var(--text-secondary);
    }
  }
</style>
