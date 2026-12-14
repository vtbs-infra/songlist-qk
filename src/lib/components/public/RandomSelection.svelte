<script lang="ts">
  import FermataMark from '$lib/components/identity/FermataMark.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import type { PublicSong } from '$lib/types';

  let {
    song,
    onCopy,
    onReroll,
    onClose
  }: {
    song: PublicSong;
    onCopy: (song: PublicSong) => void;
    onReroll: () => void;
    onClose: () => void;
  } = $props();
</script>

<div
  class="reveal border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] py-6"
  role="region"
  aria-live="polite"
  aria-label="随机推荐曲目"
>
  <div class="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
    <div class="flex min-w-0 items-start gap-4">
      <div class="pt-1.5">
        <FermataMark variant="accent" />
      </div>
      <div class="min-w-0">
        <p class="text-xs text-[var(--accent)]">这一首？</p>
        <h3 class="font-display mt-1 text-2xl font-medium text-[var(--text-primary)] sm:text-[28px] sm:leading-tight">
          {song.title}
        </h3>
        <p class="mt-1 text-sm text-[var(--text-secondary)]">
          {song.artist || '未知原唱'} · {song.language}{#if song.note} · {song.note}{/if}
        </p>
      </div>
    </div>

    <div class="flex shrink-0 items-center gap-4 pl-10 sm:pl-0">
      <button type="button" class="btn btn-primary btn-sm" onclick={() => onCopy(song)}>
        <Icon name="copy" size={14} />
        <span>复制点歌</span>
      </button>
      <button type="button" class="btn-link text-xs" onclick={onReroll}>换一首</button>
      <button type="button" class="btn btn-ghost btn-icon" onclick={onClose} aria-label="收起随机推荐">
        <Icon name="close" size={15} />
      </button>
    </div>
  </div>
</div>
