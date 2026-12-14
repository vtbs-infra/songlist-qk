<script lang="ts">
  import RandomSelection from '$lib/components/public/RandomSelection.svelte';
  import Dialog from '$lib/components/ui/Dialog.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Pagination from '$lib/components/ui/Pagination.svelte';
  import Sheet from '$lib/components/ui/Sheet.svelte';
  import SongStatusBadge from '$lib/components/ui/SongStatus.svelte';
  import { copyTextToClipboard } from '$lib/clipboard';
  import { toast } from '$lib/toast.svelte';
  import {
    SONG_LANGUAGES,
    SONG_STATUS_LABELS,
    type PublicSong,
    type SongLanguage,
    type SongStatus
  } from '$lib/types';
  import { buildSearchIndex, formatCopyRequest, normalizeText } from '$lib/utils';

  let {
    songs,
    tags,
    copyPrefix,
    onWishQuery
  }: {
    songs: PublicSong[];
    tags: string[];
    copyPrefix: string;
    onWishQuery: (keyword: string) => void;
  } = $props();

  let query = $state('');
  let language = $state<'all' | SongLanguage>('all');
  let status = $state<'all' | SongStatus>('all');
  let tag = $state<string>('all');
  let currentPage = $state(1);

  let copiedId = $state<string | null>(null);
  let copyTimer: ReturnType<typeof setTimeout> | null = null;
  let manualCopyText = $state('');
  let manualCopyOpen = $state(false);

  let randomPick = $state<PublicSong | null>(null);
  let mobileFiltersOpen = $state(false);
  let searchInputEl = $state<HTMLInputElement | null>(null);
  let mobileSearchInputEl = $state<HTMLInputElement | null>(null);
  let catalogTopEl = $state<HTMLElement | null>(null);

  const LANGUAGE_OPTIONS: Array<'all' | SongLanguage> = ['all', ...SONG_LANGUAGES];

  const PAGE_SIZE = 30;

  // Precompute normalized search strings when the catalog updates
  const indexedSongs = $derived(songs.map((song) => ({ song, searchText: buildSearchIndex(song) })));

  const filteredSongs = $derived.by(() => {
    const kw = normalizeText(query);
    return indexedSongs
      .filter(({ song, searchText }) => {
        if (language !== 'all' && song.language !== language) return false;
        if (status !== 'all' && song.status !== status) return false;
        if (tag !== 'all' && !song.tags.includes(tag)) return false;
        if (kw && !searchText.includes(kw)) return false;
        return true;
      })
      .map((entry) => entry.song);
  });

  const totalPages = $derived(Math.max(1, Math.ceil(filteredSongs.length / PAGE_SIZE)));
  const safePage = $derived(Math.min(currentPage, totalPages));
  const pagedSongs = $derived(filteredSongs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE));

  const activeFilterCount = $derived(
    (language !== 'all' ? 1 : 0) + (status !== 'all' ? 1 : 0) + (tag !== 'all' ? 1 : 0)
  );
  const hasAnyFilter = $derived(query.trim() !== '' || activeFilterCount > 0);

  // Eligible random selection pool:
  // Prioritizes ready songs by default; allows learning songs when explicitly filtered to learning; never picks resting songs.
  const eligibleRandomPool = $derived.by(() => {
    if (status === 'learning') {
      return filteredSongs.filter((s) => s.status === 'learning');
    }
    return filteredSongs.filter((s) => s.status === 'ready');
  });

  $effect(() => {
    void query;
    void language;
    void status;
    void tag;
    currentPage = 1;
  });

  // Invalidate previous random pick if filters make it ineligible
  $effect(() => {
    if (randomPick && !eligibleRandomPool.some((s) => s.id === randomPick?.id)) {
      randomPick = null;
    }
  });

  const resetFilters = () => {
    query = '';
    language = 'all';
    status = 'all';
    tag = 'all';
  };

  const handlePageChange = (page: number) => {
    currentPage = page;
    if (catalogTopEl) {
      const y = catalogTopEl.getBoundingClientRect().top + window.scrollY - 12;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  };

  const handleCopySong = async (song: PublicSong) => {
    const text = formatCopyRequest(song.title, copyPrefix);
    const ok = await copyTextToClipboard(text);

    if (!ok) {
      manualCopyText = text;
      manualCopyOpen = true;
      return;
    }

    copiedId = song.id;
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copiedId = null;
    }, 1400);

    if (song.status === 'resting') {
      toast.copied(`已复制「${text}」（当前暂不开放）`);
    } else {
      toast.copied(`已复制「${text}」`);
    }
  };

  const handleRandomPick = () => {
    if (eligibleRandomPool.length === 0) {
      if (status === 'resting') {
        toast.show('暂不开放的曲目不参与随机抽歌', 'random');
      } else {
        toast.show('当前筛选下没有可随机抽取的曲目', 'random');
      }
      return;
    }

    if (eligibleRandomPool.length === 1) {
      randomPick = eligibleRandomPool[0];
      return;
    }

    const candidates = randomPick
      ? eligibleRandomPool.filter((s) => s.id !== randomPick?.id)
      : eligibleRandomPool;
    randomPick = candidates[Math.floor(Math.random() * candidates.length)];

    if (catalogTopEl && catalogTopEl.getBoundingClientRect().top < 0) {
      const y = catalogTopEl.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  };

  const toggleTag = (selectedTag: string) => {
    tag = tag === selectedTag ? 'all' : selectedTag;
  };

  const handleGlobalKeydown = (e: KeyboardEvent) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    if (document.querySelector('dialog[open]')) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    e.preventDefault();
    const visibleInput =
      searchInputEl && searchInputEl.offsetParent !== null ? searchInputEl : mobileSearchInputEl;
    visibleInput?.focus();
  };

  const handleLanguageKeydown = (e: KeyboardEvent, idx: number) => {
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % LANGUAGE_OPTIONS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + LANGUAGE_OPTIONS.length) % LANGUAGE_OPTIONS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = LANGUAGE_OPTIONS.length - 1;
    if (nextIdx === -1) return;

    e.preventDefault();
    language = LANGUAGE_OPTIONS[nextIdx];
    const tablist = (e.currentTarget as HTMLElement).closest('[role="tablist"]');
    const tabs = tablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[nextIdx]?.focus();
  };

  const statusOptions: Array<{ value: 'all' | SongStatus; label: string }> = [
    { value: 'all', label: '全部状态' },
    { value: 'ready', label: SONG_STATUS_LABELS.ready },
    { value: 'learning', label: SONG_STATUS_LABELS.learning },
    { value: 'resting', label: SONG_STATUS_LABELS.resting }
  ];
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<section bind:this={catalogTopEl} class="container-pub pb-16" aria-label="公开曲库">
  <!-- Single Compact Sticky Catalog Toolbar -->
  <div
    class="sticky top-0 z-20 -mx-5 border-b border-[var(--border-hairline)] bg-[var(--bg-sticky)] px-5 backdrop-blur-md md:-mx-8 md:px-8"
  >
    <!-- Desktop Toolbar -->
    <div class="hidden pt-4 pb-3 md:block">
      <div class="flex items-center gap-6">
        <div class="relative flex-1">
          <span class="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 text-[var(--text-muted)]">
            <Icon name="search" size={16} />
          </span>
          <input
            bind:this={searchInputEl}
            bind:value={query}
            type="search"
            aria-label="搜索歌名、歌手或标签"
            placeholder="搜索歌名、歌手或标签…"
            class="input-underline pr-12 pl-7"
            autocomplete="off"
          />
          {#if query}
            <button
              type="button"
              class="absolute top-1/2 right-0 -translate-y-1/2 p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              onclick={() => (query = '')}
              aria-label="清空搜索"
            >
              <Icon name="close" size={14} />
            </button>
          {:else}
            <kbd
              class="font-mono-num pointer-events-none absolute top-1/2 right-1 -translate-y-1/2 rounded-[var(--radius-art)] border border-[var(--border-hairline)] px-1.5 py-0.5 text-[11px] text-[var(--text-muted)]"
            >
              /
            </kbd>
          {/if}
        </div>

        <button type="button" class="btn-link shrink-0" onclick={handleRandomPick}>
          <Icon name="shuffle" size={14} />
          <span>随机一首</span>
        </button>
      </div>

      <div class="mt-3 flex items-center justify-between gap-4">
        <!-- Language Text Tabs with 2px Vermilion Underline -->
        <div class="flex items-center gap-5" role="tablist" aria-label="按语种筛选">
          {#each LANGUAGE_OPTIONS as opt, idx}
            {@const isSelected = language === opt}
            <button
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabindex={isSelected ? 0 : -1}
              class="relative pb-2 text-sm transition-colors {isSelected
                ? 'font-medium text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
              onclick={() => (language = opt)}
              onkeydown={(e) => handleLanguageKeydown(e, idx)}
            >
              {opt === 'all' ? '全部' : opt}
              {#if isSelected}
                <span class="absolute right-0 bottom-0 left-0 h-[2px] bg-[var(--accent)]"></span>
              {/if}
            </button>
          {/each}
        </div>

        <!-- Secondary Disclosures + Tabular Count -->
        <div class="flex items-center gap-4 pb-1.5">
          <select
            bind:value={status}
            aria-label="按状态筛选"
            class="select select-inline text-[var(--text-secondary)] {status !== 'all'
              ? 'font-medium text-[var(--accent)]'
              : ''}"
          >
            {#each statusOptions as opt}
              <option value={opt.value}>{opt.label}</option>
            {/each}
          </select>

          {#if tags.length > 0}
            <select
              bind:value={tag}
              aria-label="按标签筛选"
              class="select select-inline max-w-[140px] text-[var(--text-secondary)] {tag !== 'all'
                ? 'font-medium text-[var(--accent)]'
                : ''}"
            >
              <option value="all">全部标签</option>
              {#each tags as item}
                <option value={item}>{item}</option>
              {/each}
            </select>
          {/if}

          <span class="font-mono-num text-xs text-[var(--text-muted)]">
            {filteredSongs.length}
          </span>

          {#if hasAnyFilter}
            <button
              type="button"
              class="text-xs text-[var(--accent)] transition-opacity hover:opacity-80"
              onclick={resetFilters}
            >
              清除筛选
            </button>
          {/if}
        </div>
      </div>
    </div>

    <!-- Compact Mobile Sticky Row (56-64px) -->
    <div class="flex h-14 items-center gap-2.5 md:hidden">
      <div class="relative min-w-0 flex-1">
        <span class="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 text-[var(--text-muted)]">
          <Icon name="search" size={15} />
        </span>
        <input
          bind:this={mobileSearchInputEl}
          bind:value={query}
          type="search"
          aria-label="搜索歌曲"
          placeholder="搜索歌曲…"
          class="input-underline h-10 pr-7 pl-6 text-base"
          autocomplete="off"
        />
        {#if query}
          <button
            type="button"
            class="absolute top-1/2 right-0 -translate-y-1/2 p-1 text-[var(--text-muted)]"
            onclick={() => (query = '')}
            aria-label="清空搜索"
          >
            <Icon name="close" size={14} />
          </button>
        {/if}
      </div>

      <button
        type="button"
        class="btn btn-secondary btn-sm shrink-0 {activeFilterCount > 0
          ? 'border-[var(--accent)] text-[var(--accent)]'
          : ''}"
        onclick={() => (mobileFiltersOpen = true)}
      >
        <Icon name="sliders" size={14} />
        <span>筛选{#if activeFilterCount > 0} {activeFilterCount}{/if}</span>
      </button>

      <button type="button" class="btn btn-ghost btn-sm shrink-0 px-2" onclick={handleRandomPick}>
        随机
      </button>
    </div>
  </div>

  <!-- Editorial Random Selection Result Band -->
  {#if randomPick}
    <RandomSelection
      song={randomPick}
      onCopy={handleCopySong}
      onReroll={handleRandomPick}
      onClose={() => (randomPick = null)}
    />
  {/if}

  <!-- Printed Repertoire Tracklist -->
  {#if pagedSongs.length > 0}
    <div class="mt-2">
      <!-- Desktop Column Head -->
      <div
        class="hidden grid-cols-[48px_minmax(0,2.2fr)_minmax(0,1.5fr)_64px_96px_44px] gap-4 border-b border-[var(--border-hairline)] px-2 py-3 text-xs text-[var(--text-muted)] md:grid"
      >
        <div class="font-mono-num">#</div>
        <div>曲目</div>
        <div>歌手</div>
        <div>语种</div>
        <div>状态</div>
        <div></div>
      </div>

      <ol class="m-0 list-none p-0">
        {#each pagedSongs as song, idx (song.id)}
          {@const rowNum = String((safePage - 1) * PAGE_SIZE + idx + 1).padStart(3, '0')}
          {@const isCopied = copiedId === song.id}
          {@const formattedCopy = formatCopyRequest(song.title, copyPrefix)}

          <li
            class="group border-b border-[var(--border-hairline)] transition-colors duration-120 hover:bg-[var(--bg-subtle)]"
          >
            <!-- Desktop Track Row -->
            <div
              class="hidden min-h-[60px] grid-cols-[48px_minmax(0,2.2fr)_minmax(0,1.5fr)_64px_96px_44px] items-center gap-4 px-2 py-3 md:grid"
            >
              <span
                class="font-mono-num text-xs transition-colors duration-120 {isCopied
                  ? 'font-medium text-[var(--accent)]'
                  : 'text-[var(--text-muted)] group-hover:text-[var(--accent)]'}"
              >
                {rowNum}
              </span>

              <div class="min-w-0">
                <button
                  type="button"
                  onclick={() => handleCopySong(song)}
                  title="复制「{formattedCopy}」"
                  class="block w-full truncate text-left text-base font-medium text-[var(--text-primary)]"
                >
                  {song.title}
                </button>

                {#if song.tags.length > 0 || song.note}
                  <div class="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--text-muted)]">
                    {#each song.tags as t, tIdx}
                      {#if tIdx > 0}
                        <span aria-hidden="true">·</span>
                      {/if}
                      <button
                        type="button"
                        onclick={() => toggleTag(t)}
                        class="transition-colors hover:text-[var(--text-primary)] {tag === t
                          ? 'font-medium text-[var(--accent)]'
                          : ''}"
                      >
                        {t}
                      </button>
                    {/each}
                    {#if song.note}
                      {#if song.tags.length > 0}
                        <span aria-hidden="true">—</span>
                      {/if}
                      <span class="truncate">{song.note}</span>
                    {/if}
                  </div>
                {/if}
              </div>

              <p class="truncate text-sm text-[var(--text-secondary)]">
                {song.artist || '未知原唱'}
              </p>

              <span class="text-xs text-[var(--text-muted)]">{song.language}</span>

              <div>
                <SongStatusBadge status={song.status} />
              </div>

              <div class="flex justify-end">
                <button
                  type="button"
                  onclick={() => handleCopySong(song)}
                  aria-label="复制点歌：{formattedCopy}"
                  title="复制「{formattedCopy}」"
                  class="btn btn-ghost btn-icon transition-opacity duration-120 {isCopied
                    ? 'text-[var(--accent)] opacity-100'
                    : 'text-[var(--text-muted)] opacity-40 group-hover:opacity-100 focus-visible:opacity-100'}"
                >
                  <Icon name={isCopied ? 'check' : 'copy'} size={15} />
                </button>
              </div>
            </div>

            <!-- Mobile Track Row (min 76px) -->
            <div class="flex min-h-[76px] flex-col justify-center gap-1.5 py-3.5 md:hidden">
              <div class="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onclick={() => handleCopySong(song)}
                  class="min-w-0 flex-1 text-left"
                >
                  <div class="flex items-baseline gap-2.5">
                    <span
                      class="font-mono-num text-[11px] {isCopied ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}"
                    >
                      {rowNum}
                    </span>
                    <span class="truncate text-base font-medium text-[var(--text-primary)]">{song.title}</span>
                  </div>
                  <p class="mt-0.5 pl-[30px] truncate text-sm text-[var(--text-secondary)]">
                    {song.artist || '未知原唱'} · {song.language}
                  </p>
                </button>

                <div class="flex shrink-0 items-center gap-2 pt-0.5">
                  <SongStatusBadge status={song.status} />
                  <button
                    type="button"
                    onclick={() => handleCopySong(song)}
                    aria-label="复制点歌：{formattedCopy}"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-ctrl)] text-[var(--text-muted)] active:bg-[var(--bg-subtle)] {isCopied
                      ? 'text-[var(--accent)]'
                      : ''}"
                  >
                    <Icon name={isCopied ? 'check' : 'copy'} size={15} />
                  </button>
                </div>
              </div>

              {#if song.tags.length > 0 || song.note}
                <div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pl-[30px] text-xs text-[var(--text-muted)]">
                  {#each song.tags as t, tIdx}
                    {#if tIdx > 0}
                      <span aria-hidden="true">·</span>
                    {/if}
                    <button
                      type="button"
                      onclick={() => toggleTag(t)}
                      class={tag === t ? 'font-medium text-[var(--accent)]' : ''}
                    >
                      {t}
                    </button>
                  {/each}
                  {#if song.note}
                    {#if song.tags.length > 0}
                      <span aria-hidden="true">—</span>
                    {/if}
                    <span>{song.note}</span>
                  {/if}
                </div>
              {/if}
            </div>
          </li>
        {/each}
      </ol>

      <Pagination current={safePage} total={totalPages} onChange={handlePageChange} />
    </div>
  {:else}
    <div class="border-b border-[var(--border-hairline)] py-20 text-center">
      <p class="font-display text-xl text-[var(--text-primary)]">
        {songs.length === 0 ? '曲库正在整理中' : '没有找到匹配的曲目'}
      </p>
      <p class="mt-2 text-sm text-[var(--text-secondary)]">
        {songs.length === 0
          ? '主播很快就会把歌单放上来，也可以先留下一首你想听的歌。'
          : '试试放宽筛选条件，或直接向主播写下愿望。'}
      </p>

      <div class="mt-6 flex flex-wrap items-center justify-center gap-4">
        {#if hasAnyFilter}
          <button type="button" class="btn btn-secondary btn-sm" onclick={resetFilters}>清除筛选</button>
        {/if}
        {#if query.trim()}
          <button type="button" class="btn btn-primary btn-sm" onclick={() => onWishQuery(query.trim())}>
            许愿《{query.trim().slice(0, 18)}》
          </button>
        {:else if songs.length === 0}
          <button type="button" class="btn btn-primary btn-sm" onclick={() => onWishQuery('')}>写下愿望</button>
        {/if}
      </div>
    </div>
  {/if}
</section>

<!-- Mobile Filter Bottom Sheet -->
<Sheet bind:open={mobileFiltersOpen} title="筛选曲库" description="当前共匹配 {filteredSongs.length} 首曲目">
  <div class="space-y-6">
    <div>
      <p class="field-label mb-2.5">语种</p>
      <div class="flex flex-wrap gap-2">
        {#each ['all', ...SONG_LANGUAGES] as opt}
          <button
            type="button"
            class="btn btn-sm {language === opt ? 'btn-primary' : 'btn-secondary'}"
            onclick={() => (language = opt as 'all' | SongLanguage)}
          >
            {opt === 'all' ? '全部' : opt}
          </button>
        {/each}
      </div>
    </div>

    <div>
      <p class="field-label mb-2.5">状态</p>
      <div class="flex flex-wrap gap-2">
        {#each statusOptions as opt}
          <button
            type="button"
            class="btn btn-sm {status === opt.value ? 'btn-primary' : 'btn-secondary'}"
            onclick={() => (status = opt.value)}
          >
            {opt.label}
          </button>
        {/each}
      </div>
    </div>

    {#if tags.length > 0}
      <div>
        <p class="field-label mb-2.5">标签</p>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="btn btn-sm {tag === 'all' ? 'btn-primary' : 'btn-secondary'}"
            onclick={() => (tag = 'all')}
          >
            全部标签
          </button>
          {#each tags as item}
            <button
              type="button"
              class="btn btn-sm {tag === item ? 'btn-primary' : 'btn-secondary'}"
              onclick={() => (tag = item)}
            >
              {item}
            </button>
          {/each}
        </div>
      </div>
    {/if}

    <div class="flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
      <button type="button" class="btn btn-ghost btn-sm" onclick={resetFilters} disabled={!hasAnyFilter}>
        清除筛选
      </button>
      <button type="button" class="btn btn-primary btn-sm" onclick={() => (mobileFiltersOpen = false)}>
        查看 {filteredSongs.length} 首曲目
      </button>
    </div>
  </div>
</Sheet>

<!-- Manual Copy Fallback Dialog (shown only when browser blocks clipboard access) -->
<Dialog
  bind:open={manualCopyOpen}
  size="sm"
  title="手动复制点歌"
  description="浏览器限制了自动剪贴板写入，请全选复制下方内容。"
>
  <input
    readonly
    value={manualCopyText}
    class="input font-mono-num text-center"
    onclick={(e) => (e.currentTarget as HTMLInputElement).select()}
  />
  <div class="mt-4 flex justify-end">
    <button type="button" class="btn btn-primary btn-sm" onclick={() => (manualCopyOpen = false)}>完成</button>
  </div>
</Dialog>
