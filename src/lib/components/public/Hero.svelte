<script lang="ts">
  import ArtistArtwork from '$lib/components/identity/ArtistArtwork.svelte';
  import FermataMark from '$lib/components/identity/FermataMark.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import type { SiteSettings } from '$lib/types';

  let {
    settings,
    totalCount,
    learningCount,
    onOpenWishlist,
    preview = false
  }: {
    settings: SiteSettings;
    totalCount: number;
    learningCount: number;
    onOpenWishlist?: () => void;
    preview?: boolean;
  } = $props();

  let mobileAvatarBroken = $state(false);

  $effect(() => {
    void settings.avatarUrl;
    mobileAvatarBroken = false;
  });

  const isLongTitle = $derived(settings.heroTitle.trim().length > 10);
  const hasAvatar = $derived(Boolean(settings.avatarUrl.trim()) && !mobileAvatarBroken);
</script>

<section class="theme-hero-surface relative overflow-hidden border-b border-[var(--border-hairline)]">
  <div class="theme-hero-art pointer-events-none absolute inset-0" aria-hidden="true"></div>
  <div class="relative z-10 {preview ? 'px-5 py-6' : 'container-pub py-8 md:py-11'}">
    <div
      class="grid items-center gap-8 {preview
        ? 'grid-cols-1 sm:grid-cols-[7fr_5fr] sm:gap-5'
        : 'grid-cols-1 md:grid-cols-12 md:gap-8'}"
    >
      <!-- Left Identity Territory (7 cols) -->
      <div class="{preview ? '' : 'md:col-span-7'} min-w-0">
        {#if settings.announcement.trim()}
          <p class="mb-3 inline-flex items-center gap-2 text-xs font-medium text-[var(--accent)]">
            <span class="h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--accent)]" aria-hidden="true"></span>
            <span>{settings.announcement}</span>
          </p>
        {/if}

        <div class="flex items-center justify-between gap-4">
          <h1
            class="font-display font-semibold tracking-tight text-[var(--text-primary)] {preview
              ? isLongTitle
                ? 'text-2xl leading-snug'
                : 'text-3xl leading-tight'
              : isLongTitle
                ? 'text-[34px] leading-[1.2] md:text-[46px] md:leading-[1.18]'
                : 'text-[40px] leading-[1.2] md:text-[62px] md:leading-[1.16]'}"
          >
            {settings.heroTitle || '想听哪首？'}
          </h1>

          {#if !preview && hasAvatar}
            <!-- Mobile compact avatar next to title -->
            <div
              class="h-16 w-16 shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 md:hidden"
            >
              <img
                src={settings.avatarUrl}
                alt="{settings.heroTitle}头像"
                width="64"
                height="64"
                decoding="async"
                onerror={() => (mobileAvatarBroken = true)}
                class="h-full w-full rounded-full object-cover"
              />
            </div>
          {:else if !preview && !hasAvatar}
            <div class="mt-2 shrink-0 md:hidden">
              <FermataMark variant="accent" />
            </div>
          {/if}
        </div>

        {#if settings.tagline}
          <p class="mt-3.5 max-w-lg text-[15px] leading-relaxed text-[var(--text-secondary)]">
            {settings.tagline}
          </p>
        {/if}

        <p class="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-muted)]">
          <span>
            <strong class="font-mono-num font-medium text-[var(--text-primary)]">{totalCount}</strong> 首曲目
          </span>
          {#if learningCount > 0}
            <span aria-hidden="true">·</span>
            <span>
              <strong class="font-mono-num font-medium text-[var(--accent)]">{learningCount}</strong> 首学习中
            </span>
          {/if}
        </p>

        <div class="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          {#if settings.streamUrl}
            {#if preview}
              <span class="btn btn-primary pointer-events-none">
                <span>{settings.streamLabel || '前往直播间'}</span>
                <Icon name="arrow-up-right" size={14} />
              </span>
            {:else}
              <a href={settings.streamUrl} target="_blank" rel="noreferrer" class="btn btn-primary">
                <span>{settings.streamLabel || '前往直播间'}</span>
                <Icon name="arrow-up-right" size={14} />
              </a>
            {/if}

            <button
              type="button"
              class="btn-link"
              disabled={preview}
              onclick={() => onOpenWishlist?.()}
            >
              写下愿望
            </button>
          {:else}
            <button
              type="button"
              class="btn btn-primary"
              disabled={preview}
              onclick={() => onOpenWishlist?.()}
            >
              写下愿望
            </button>
          {/if}
        </div>

        {#if settings.extraLinks.length > 0}
          <div class="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-secondary)]">
            {#each settings.extraLinks as link, idx (idx)}
              {#if idx > 0}
                <span class="text-[var(--border-hairline)]" aria-hidden="true">/</span>
              {/if}
              {#if preview}
                <span class="inline-flex items-center gap-0.5">{link.label}</span>
              {:else}
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  class="inline-flex items-center gap-0.5 transition-colors hover:text-[var(--accent)]"
                >
                  <span>{link.label}</span>
                  <Icon name="arrow-up-right" size={12} />
                </a>
              {/if}
            {/each}
          </div>
        {/if}
      </div>

      <!-- Right Visual Territory (5 cols): Streamer Avatar OR Default Fermata Mark -->
      <div class="{preview ? '' : 'hidden md:col-span-5 md:block'}">
        <ArtistArtwork
          avatarUrl={settings.avatarUrl}
          altTitle={settings.heroTitle}
          compact={preview}
        />
      </div>
    </div>
  </div>
</section>
