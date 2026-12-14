<script lang="ts">
  import { SONG_STATUS_LABELS, type SongStatus } from '$lib/types';

  let { status }: { status: SongStatus } = $props();
</script>

{#if status === 'ready'}
  <span class="text-xs whitespace-nowrap text-[var(--text-secondary)]">
    {SONG_STATUS_LABELS.ready}
  </span>
{:else if status === 'learning'}
  <span class="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap text-[var(--accent)]">
    <span class="h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--accent)]" aria-hidden="true"></span>
    <span>{SONG_STATUS_LABELS.learning}</span>
  </span>
{:else}
  <span class="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-[var(--text-muted)]">
    <span class="h-[1px] w-2 shrink-0 bg-[var(--text-muted)]" aria-hidden="true"></span>
    <span>{SONG_STATUS_LABELS.resting}</span>
  </span>
{/if}
