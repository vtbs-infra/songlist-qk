<script lang="ts">
  import FermataMark from '$lib/components/identity/FermataMark.svelte';

  let {
    avatarUrl = '',
    altTitle = '',
    compact = false
  }: {
    avatarUrl?: string;
    altTitle?: string;
    compact?: boolean;
  } = $props();

  let avatarBroken = $state(false);

  $effect(() => {
    void avatarUrl;
    avatarBroken = false;
  });

  const hasAvatar = $derived(Boolean(avatarUrl.trim()) && !avatarBroken);
</script>

{#if hasAvatar}
  <!-- Streamer Avatar replacing the right-side hero logo -->
  <div class="flex w-full items-center justify-center py-1 md:justify-end">
    <div
      class="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 shadow-xs {compact
        ? 'h-[126px] w-[126px]'
        : 'h-[168px] w-[168px] lg:h-[196px] lg:w-[196px]'}"
    >
      <img
        src={avatarUrl}
        alt={altTitle ? `${altTitle}头像` : '主播头像'}
        width="196"
        height="196"
        decoding="async"
        fetchpriority="high"
        onerror={() => (avatarBroken = true)}
        class="h-full w-full rounded-full object-cover"
      />
    </div>
  </div>
{:else}
  <!-- Default Fermata mark when no avatar is configured -->
  <div class="flex w-full items-center justify-end py-2">
    <div class="w-full {compact ? 'max-w-[210px]' : 'max-w-[360px]'}">
      <FermataMark variant="hero" />
    </div>
  </div>
{/if}
