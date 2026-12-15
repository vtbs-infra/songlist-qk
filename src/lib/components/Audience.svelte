<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { languages, statuses } from '#lib/domain/options';
  import {
    languageName,
    statusNames,
    normalize,
    searchKey,
    tagCounts,
    pageSize,
    pickSong,
    pointText,
    type Song
  } from '#lib/domain/catalog';
  import SongTitle from './SongTitle.svelte';
  import SongSearch from './SongSearch.svelte';
  import Pager from './Pager.svelte';
  let { songs, template, wish }: { songs: Song[]; template: string; wish?: (name: string) => void } =
    $props();
  let query = $state('');
  let language = $state('');
  let status = $state('');
  let tag = $state('');
  let page = $state(1);
  let random = $state.raw<Song>();
  let tools: HTMLDivElement;
  let filters: HTMLDialogElement;
  let manual: HTMLDialogElement;
  let fallback: HTMLInputElement;
  let more = $state(false);
  let copied = $state('');
  let hide: ReturnType<typeof setTimeout>;
  const available = $derived(languages.filter((code) => songs.some((s) => s.language === code)));
  const tags = $derived(tagCounts(songs));
  const index = $derived(songs.map((s) => searchKey(s) + '\n' + normalize(s.tags.join('\n'))));
  const term = $derived(normalize(query));
  const active = $derived(!!(language || status || tag || query));
  const matched = $derived(
    songs.filter(
      (song, i) =>
        (!language || language === song.language) &&
        (!status || status === song.status) &&
        (!tag || song.tags.includes(tag)) &&
        (!term || index[i].includes(term))
    )
  );
  const start = $derived((page - 1) * pageSize);
  const playable = $derived(matched.some((s) => s.status === 'ready'));
  function reset() {
    page = 1;
    random = undefined;
  }
  function clear() {
    query = language = status = tag = '';
    reset();
  }
  function flip(n: number) {
    page = n;
    tools.scrollIntoView({ block: 'start' });
  }
  async function copy(song: Song) {
    const text = pointText(song, template);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      copied = text;
      clearTimeout(hide);
      hide = setTimeout(() => (copied = ''), 2500);
    } catch {
      fallback.value = text;
      manual.showModal();
      await tick();
      fallback.focus();
      fallback.select();
      fallback.setSelectionRange(0, text.length);
    }
  }
  onDestroy(() => clearTimeout(hide));
</script>

<div class="song-tools" bind:this={tools}>
  <div class="flex items-center gap-3 md:gap-7">
    <SongSearch
      value={query}
      change={(v) => {
        query = v;
        reset();
      }}
    />
    <button class="md:hidden filter" aria-label="打开筛选" onclick={() => filters.showModal()}>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        aria-hidden="true"
      >
        <path d="M3 7h5m4 0h9M3 17h10m4 0h4" /><circle cx="10" cy="7" r="2" /><circle
          cx="15"
          cy="17"
          r="2"
        />
      </svg>
      筛选{language || status || tag ? ' •' : ''}
    </button>
    <button class="shuffle" disabled={!playable} onclick={() => (random = pickSong(matched, random))}>
      <svg
        class="hidden md:block"
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        aria-hidden="true"
      >
        <path
          d="M2 6h3c6 0 7 12 13 12h4m-4-4 4 4-4 4M2 18h3c2 0 3-1 5-3m4-6c1-2 2-3 4-3h4m-4-4 4 4-4 4"
        />
      </svg>
      <span>随机<span class="hidden md:inline">一首</span></span>
    </button>
  </div>
  <div class="hidden md:flex items-center flex-wrap gap-5 py-3 border-b border-hairline">
    <button
      class="tab"
      aria-pressed={!language}
      onclick={() => {
        language = '';
        reset();
      }}
    >
      全部
    </button>
    {#each available as code (code)}
      <button
        class="tab"
        aria-pressed={language === code}
        onclick={() => {
          language = code;
          reset();
        }}
      >
        {languageName(code)}
      </button>
    {/each}
    <div class="ml-auto flex items-center gap-4 text-sm">
      {#if active}<button class="text-accent" onclick={clear}>清除筛选</button>{/if}
      <select aria-label="状态" bind:value={status} onchange={reset}>
        <option value="">全部状态</option>
        {#each statuses as code (code)}<option value={code}>{statusNames[code]}</option>{/each}
      </select>
      <select aria-label="标签" bind:value={tag} onchange={reset}>
        <option value="">全部标签</option>
        {#each tags as label (label)}<option value={label}>{label}</option>{/each}
      </select>
      <span class="font-mono text-muted">{matched.length}</span>
    </div>
  </div>
  {#if active}<div class="md:hidden flex justify-between text-sm py-2 text-muted">
      <span>匹配 {matched.length} 首</span><button class="text-accent" onclick={clear}>清除筛选</button>
    </div>{/if}
</div>
{#if random}
  <div class="draw flex flex-wrap items-center gap-3 my-4 p-4" aria-live="polite">
    <div class="grow">
      <span class="text-accent text-sm">随机一首</span><SongTitle song={random} /><span
        class="hidden md:block"
      >
        {random.artist}
      </span>
    </div>
    <button class="primary" onclick={() => random && copy(random)}>复制点歌</button>
    <button onclick={() => (random = pickSong(matched, random))}>换一首</button>
    <button aria-label="关闭随机结果" class="icon-btn" onclick={() => (random = undefined)}>×</button>
  </div>
{/if}
{#if matched.length}
  <div class="song-row heading">
    <span>#</span><span>曲目</span><span>歌手</span><span>语种</span><span>状态</span><span></span>
  </div>
  {#each matched.slice(start, start + pageSize) as song, i (song)}
    <div class="song-row">
      <span class="font-mono text-xs text-muted pt-1">{String(start + i + 1).padStart(3, '0')}</span>
      <SongTitle {song} />
      <span class="hidden md:block">{song.artist || '佚名'}</span>
      <span class="hidden md:block">{languageName(song.language)}</span>
      <span class="state" class:learning={song.status === 'learning'}>
        {song.status === 'learning' ? '• ' : song.status === 'paused' ? '– ' : ''}{statusNames[
          song.status
        ]}
      </span>
      <button
        class="icon-btn"
        disabled={song.status !== 'ready'}
        aria-label={'复制点歌 ' + song.title + ' ' + song.version}
        title={song.status === 'ready' ? '复制点歌' : statusNames[song.status]}
        onclick={() => copy(song)}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          stroke="currentColor"
          fill="none"
          stroke-width="1.5"
          aria-hidden="true"
        >
          <rect x="8" y="8" width="13" height="13" rx="2" /><path
            d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"
          />
        </svg>
      </button>
    </div>
  {/each}
  <Pager {page} count={matched.length} change={flip} />
{:else}
  <div class="py-20 text-center">
    <h2>没有找到匹配的曲目</h2>
    <p class="text-muted mt-2 mb-6">试试其他歌名、歌手或标签。</p>
    <div class="flex flex-wrap items-center justify-center gap-4">
      <button class="outline" onclick={clear}>清除筛选</button>
      {#if wish}<button class="primary max-w-full break-all" onclick={() => wish?.(query.trim())}>
          {query.trim() ? '许愿《' + query.trim() + '》' : '写下愿望'}
        </button>{/if}
    </div>
  </div>
{/if}
<dialog class="modal sheet" bind:this={filters} aria-labelledby="filter-heading">
  <div class="flex justify-between items-center pb-4 border-b border-hairline">
    <div>
      <h2 id="filter-heading">筛选曲库</h2>
      <p class="text-secondary">当前共匹配 {matched.length} 首曲目</p>
    </div>
    <button class="icon-btn" aria-label="关闭筛选" onclick={() => filters.close()}>×</button>
  </div>
  <h3>语种</h3>
  <div class="choices">
    <button
      aria-pressed={!language}
      onclick={() => {
        language = '';
        reset();
      }}
    >
      全部
    </button>
    {#each available as code (code)}<button
        aria-pressed={language === code}
        onclick={() => {
          language = code;
          reset();
        }}
      >
        {languageName(code)}
      </button>{/each}
  </div>
  <h3>状态</h3>
  <div class="choices">
    <button
      aria-pressed={!status}
      onclick={() => {
        status = '';
        reset();
      }}
    >
      全部状态
    </button>
    {#each statuses as code (code)}<button
        aria-pressed={status === code}
        onclick={() => {
          status = code;
          reset();
        }}
      >
        {statusNames[code]}
      </button>{/each}
  </div>
  {#if tags.length}
    <h3>标签</h3>
    <div class="choices">
      <button
        aria-pressed={!tag}
        onclick={() => {
          tag = '';
          reset();
        }}
      >
        全部标签
      </button>
      {#each more ? tags : tags.slice(0, 12) as label (label)}<button
          aria-pressed={tag === label}
          onclick={() => {
            tag = label;
            reset();
          }}
        >
          {label}
        </button>{/each}
      {#if tags.length > 12}<button onclick={() => (more = !more)}>{more ? '收起' : '更多'}</button>{/if}
    </div>
  {/if}
  <div class="flex justify-between gap-2 mt-6 pt-4 border-t border-hairline">
    <button disabled={!active} onclick={clear}>清除筛选</button><button
      class="primary"
      onclick={() => filters.close()}
    >
      查看 {matched.length} 首曲目
    </button>
  </div>
</dialog>
<dialog class="modal sheet" aria-labelledby="manual-heading" bind:this={manual}>
  <h2 id="manual-heading">手动复制点歌</h2>
  <p class="text-secondary my-4">浏览器不允许自动复制，请复制下方文字发到直播间。</p>
  <input aria-label="点歌内容" readonly bind:this={fallback} onclick={() => fallback.select()} />
  <button class="primary mt-5 float-right" onclick={() => manual.close()}>完成</button>
</dialog>
<div role="status">
  {#if copied}<p class="toast">已复制「{copied}」</p>{/if}
</div>

<style>
  .song-row {
    grid-template-columns: 52px minmax(0, 1.5fr) minmax(0, 1fr) 72px 90px 40px;
  }
  .state {
    font-size: 14px;
  }
  .learning {
    color: var(--accent);
    font-weight: 600;
  }
  .shuffle,
  .filter {
    align-items: center;
    gap: 6px;
    font-weight: 600;
    min-height: 40px;
  }
  .shuffle {
    display: flex;
    border-bottom: 1px solid var(--border-input);
  }
  .filter {
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    padding-inline: 11px;
    font-size: 14px;
  }
  .draw {
    background: var(--bg-subtle);
    border-radius: var(--panel);
    overflow-wrap: anywhere;
  }
  select {
    background: transparent;
    border: 0;
    padding: 6px 0;
    font-size: 14px;
    max-width: 160px;
  }
  option {
    background: var(--bg-surface);
  }
  h3 {
    margin: 20px 0 10px;
    font-size: 14px;
    font-weight: 600;
  }
  .choices {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .choices button {
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    padding: 8px 12px;
  }
  .choices button[aria-pressed='true'] {
    background: var(--ink-bg);
    color: var(--ink-fg);
    border-color: var(--ink-bg);
  }
  .toast {
    position: fixed;
    bottom: 32px;
    left: 50%;
    transform: translateX(-50%);
    max-width: 90%;
    width: max-content;
    overflow-wrap: anywhere;
    background: var(--text-primary);
    color: var(--bg-canvas);
    padding: 12px 20px;
    border-radius: var(--control);
    box-shadow: var(--shadow-dialog);
  }
  @media (max-width: 767px) {
    .filter {
      display: flex;
    }
    .shuffle {
      border: 0;
      font-size: 14px;
    }
    .song-row {
      grid-template-columns: 32px minmax(0, 1fr) auto 32px;
    }
    .song-row .icon-btn {
      margin-top: -9px;
      margin-left: -4px;
    }
    .state {
      font-size: 12px;
      padding-top: 3px;
    }
  }
</style>
