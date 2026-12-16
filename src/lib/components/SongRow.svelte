<script lang="ts">
  import type { Snippet } from 'svelte';

  /** The list around the rows sets the grid columns in --song-columns, and in --song-columns-narrow for phones. */
  let {
    heading = false,
    children
  }: {
    /** The column labels above the rows. Hidden on phones. */
    heading?: boolean;
    children: Snippet;
  } = $props();
</script>

<div class={['song-row', heading && 'heading']}>
  {@render children()}
</div>

<style>
  @layer components {
    .song-row {
      display: grid;
      grid-template-columns: var(--song-columns);
      align-items: center;
      gap: 16px;
      min-height: 60px;
      padding: 12px 8px;
      border-bottom: 1px solid var(--border-hairline);
      color: var(--text-secondary);
      overflow-wrap: anywhere;
      transition: background-color 120ms ease;
    }
    .heading {
      min-height: 0;
      font-size: 12px;
      color: var(--text-muted);
    }
    .song-row:not(.heading):hover {
      background: var(--bg-subtle);
    }
    @media (max-width: 767px) {
      .song-row {
        grid-template-columns: var(--song-columns-narrow);
        gap: 6px 10px;
        align-items: start;
        padding: 14px 0;
      }
      .heading {
        display: none;
      }
    }
  }
</style>
