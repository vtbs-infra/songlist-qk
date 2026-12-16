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
  import Icon from './Icon.svelte';
  import Dialog from './Dialog.svelte';
  import SongRow from './SongRow.svelte';
  import InlineSelect from './InlineSelect.svelte';
  import Tab from './Tab.svelte';
  import Mark from './Mark.svelte';
  import Status from './Status.svelte';
  let { songs, template, wish }: { songs: Song[]; template: string; wish?: (name: string) => void } =
    $props();
  let query = $state('');
  let language = $state('');
  let status = $state('');
  let tag = $state('');
  let page = $state(1);
  let random = $state.raw<Song>();
  let tools: HTMLDivElement;
  let filters: Dialog;
  let manual: Dialog;
  let fallback: HTMLInputElement;
  let more = $state(false);
  let copied = $state('');
  let done = $state.raw<Song>();
  let hide: ReturnType<typeof setTimeout>;
  const available = $derived(languages.filter((code) => songs.some((s) => s.language === code)));
  const tags = $derived(tagCounts(songs));
  const index = $derived(songs.map((s) => searchKey(s) + '\n' + normalize(s.tags.join('\n'))));
  const term = $derived(normalize(query));
  const active = $derived(!!(language || status || tag || query));
  const filtered = $derived([language, status, tag].filter(Boolean).length);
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
      done = song;
      clearTimeout(hide);
      hide = setTimeout(() => {
        copied = '';
        done = undefined;
      }, 2500);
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

<div class="song-tools scroll-mt-16" bind:this={tools}>
  <div class="bar">
    <SongSearch
      value={query}
      change={(v) => {
        query = v;
        reset();
      }}
    />
    <button
      class="btn-secondary btn-sm md:hidden"
      class:filtered
      aria-label={'打开筛选' + (filtered ? '，已选 ' + filtered + ' 项' : '')}
      onclick={() => filters.showModal()}
    >
      <Icon name="sliders" size={14} />筛选{filtered ? ' ' + filtered : ''}
    </button>
    <button
      class="btn-ghost btn-sm px-2 md:hidden"
      disabled={!playable}
      onclick={() => (random = pickSong(matched, random))}
    >
      随机
    </button>
    <button
      class="btn-link shrink-0 max-md:hidden"
      disabled={!playable}
      onclick={() => (random = pickSong(matched, random))}
    >
      <Icon name="shuffle" size={14} />随机一首
    </button>
  </div>
  <div class="max-md:hidden flex items-center justify-between gap-4 mt-3">
    <div class="flex items-center flex-wrap gap-x-5">
      <Tab
        pressed={!language}
        onclick={() => {
          language = '';
          reset();
        }}
      >
        全部
      </Tab>
      {#each available as code (code)}
        <Tab
          pressed={language === code}
          onclick={() => {
            language = code;
            reset();
          }}
        >
          {languageName(code)}
        </Tab>
      {/each}
    </div>
    <div class="flex items-center gap-4 pb-1.5 shrink-0">
      <InlineSelect active={!!status} label="按状态筛选" bind:value={status} onchange={reset}>
        <option value="">全部状态</option>
        {#each statuses as code (code)}<option value={code}>{statusNames[code]}</option>{/each}
      </InlineSelect>
      {#if tags.length}
        <InlineSelect
          class="max-w-36"
          active={!!tag}
          label="按标签筛选"
          bind:value={tag}
          onchange={reset}
        >
          <option value="">全部标签</option>
          {#each tags as label (label)}<option value={label}>{label}</option>{/each}
        </InlineSelect>
      {/if}
      <span class="font-mono text-xs text-muted">{matched.length}</span>
      {#if active}<button class="text-xs text-accent hover:opacity-80" onclick={clear}>
          清除筛选
        </button>{/if}
    </div>
  </div>
  {#if active}<div class="md:hidden flex justify-between pb-3 text-xs text-muted">
      <span>匹配 <span class="font-mono">{matched.length}</span> 首</span><button
        class="text-accent"
        onclick={clear}
      >
        清除筛选
      </button>
    </div>{/if}
</div>
{#if random}
  <div class="draw" aria-live="polite">
    <div class="flex items-start gap-4 min-w-0">
      <span class="pt-1.5 shrink-0"><Mark small /></span>
      <div class="min-w-0">
        <p class="text-xs text-accent">这一首？</p>
        <h3>
          {random.title}{#if random.version}<span class="text-muted text-sm font-normal">
              &ensp;{random.version}
            </span>{/if}
        </h3>
        <p class="mt-1 text-sm text-secondary">
          {random.artist || '佚名'} · {languageName(random.language)}
        </p>
      </div>
    </div>
    <div class="flex items-center gap-4 shrink-0 pl-10 sm:pl-0">
      <button class="btn-primary btn-sm" onclick={() => random && copy(random)}>
        <Icon name="copy" size={14} />复制点歌
      </button>
      <button class="btn-link text-xs" onclick={() => (random = pickSong(matched, random))}>
        换一首
      </button>
      <button aria-label="关闭随机结果" class="btn-icon" onclick={() => (random = undefined)}>
        <Icon name="close" size={15} />
      </button>
    </div>
  </div>
{/if}
{#if matched.length}
  <div class="songs mt-2">
    <SongRow heading>
      <span>#</span><span>曲目</span><span>歌手</span><span>语种</span><span>状态</span><span></span>
    </SongRow>
    {#each matched.slice(start, start + pageSize) as song, i (song)}
      <SongRow>
        <span class="number font-mono">{String(start + i + 1).padStart(3, '0')}</span>
        <SongTitle {song} />
        <span class="max-md:hidden text-sm">{song.artist || '佚名'}</span>
        <span class="max-md:hidden text-xs text-muted">{languageName(song.language)}</span>
        <Status status={song.status} class="max-md:pt-0.75" />
        <button
          class="btn-icon copy"
          class:done={done === song}
          disabled={song.status !== 'ready'}
          aria-label={'复制点歌 ' + song.title + ' ' + song.version}
          title={song.status === 'ready' ? '复制点歌' : statusNames[song.status]}
          onclick={() => copy(song)}
        >
          <Icon name={done === song ? 'check' : 'copy'} size={15} />
        </button>
      </SongRow>
    {/each}
    <Pager {page} count={matched.length} change={flip} />
  </div>
{:else}
  <div class="py-20 text-center border-b border-hairline">
    <h2 class="text-xl">没有找到匹配的曲目</h2>
    <p class="text-secondary text-sm mt-2 mb-6">试试其他歌名、歌手或标签，或直接向主播写下愿望。</p>
    <div class="flex flex-wrap items-center justify-center gap-4">
      <button class="btn-secondary btn-sm" onclick={clear}>清除筛选</button>
      {#if wish}<button
          class="btn-primary btn-sm max-w-full break-all"
          onclick={() => wish?.(query.trim())}
        >
          {query.trim() ? '许愿《' + query.trim() + '》' : '写下愿望'}
        </button>{/if}
    </div>
  </div>
{/if}
<Dialog
  bind:this={filters}
  title="筛选曲库"
  description={'当前共匹配 ' + matched.length + ' 首曲目'}
  closeLabel="关闭筛选"
>
  <h3 class="label">语种</h3>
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
  <h3 class="label">状态</h3>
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
    <h3 class="label">标签</h3>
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
  <div class="flex justify-between items-center gap-3 mt-6 pt-4 border-t border-hairline">
    <button class="btn-ghost btn-sm" disabled={!active} onclick={clear}>清除筛选</button><button
      class="btn-primary btn-sm"
      onclick={() => filters.close()}
    >
      查看 {matched.length} 首曲目
    </button>
  </div>
</Dialog>
<Dialog
  bind:this={manual}
  title="手动复制点歌"
  description="浏览器不允许自动复制，请复制下方文字发到直播间。"
  size="narrow"
>
  <input
    class="text-center"
    aria-label="点歌内容"
    readonly
    bind:this={fallback}
    onclick={() => fallback.select()}
  />
  <div class="flex justify-end mt-4">
    <button class="btn-primary btn-sm" onclick={() => manual.close()}>完成</button>
  </div>
</Dialog>
<div role="status">
  {#if copied}<p class="toast"><Icon name="check" size={14} />已复制「{copied}」</p>{/if}
</div>

<style>
  .songs {
    --song-columns: 48px minmax(0, 2.2fr) minmax(0, 1.5fr) 64px 96px 36px;
    --song-columns-narrow: 30px minmax(0, 1fr) auto 32px;
  }
  .toast {
    position: fixed;
    right: 16px;
    bottom: 20px;
    z-index: 60;
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: min(384px, 100% - 32px);
    padding: 10px 14px;
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    background: var(--ink-bg);
    color: var(--ink-fg);
    font-size: 12px;
    font-weight: 500;
    box-shadow: var(--shadow-dialog);
    overflow-wrap: anywhere;
    animation: reveal 160ms ease-out;
  }
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .choices button {
    min-height: 36px;
    padding: 4px 14px;
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    font-size: 13px;
    font-weight: 500;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
  }
  .choices button:hover {
    border-color: var(--border-strong);
    background: var(--bg-subtle);
  }
  .choices button[aria-pressed='true'] {
    border-color: var(--ink-bg);
    background: var(--ink-bg);
    color: var(--ink-fg);
  }
  .song-tools {
    padding-top: 16px;
    border-bottom: 1px solid var(--border-hairline);
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 24px;
  }
  .filtered {
    border-color: var(--accent);
    color: var(--accent);
  }
  .number {
    font-size: 12px;
    color: var(--text-muted);
    transition: color 120ms ease;
  }
  :global(.song-row:hover) .number {
    color: var(--accent);
  }
  .copy {
    justify-self: end;
  }
  .copy.done {
    color: var(--accent);
  }
  .copy:disabled {
    opacity: 0.25;
  }
  @media (min-width: 768px) {
    .copy:enabled:not(.done) {
      opacity: 0.4;
    }
    :global(.song-row:hover) .copy:enabled,
    .copy:focus-visible {
      opacity: 1;
    }
  }
  .draw {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 24px 16px;
    border-bottom: 1px solid var(--border-hairline);
    background: var(--bg-surface);
    overflow-wrap: anywhere;
    animation: reveal 160ms ease-out;
  }
  .draw h3 {
    margin-top: 4px;
    font-size: 24px;
    line-height: 1.25;
  }
  .label {
    margin-bottom: 10px;
    font-family: inherit;
    font-size: 12.5px;
    color: var(--text-secondary);
  }
  .choices + .label {
    margin-top: 20px;
  }
  @media (min-width: 640px) {
    .draw h3 {
      font-size: 28px;
    }
  }
  @media (max-width: 767px) {
    .song-tools {
      padding: 0;
    }
    .bar {
      gap: 10px;
      min-height: 56px;
    }
    .number {
      font-size: 11px;
      padding-top: 5px;
    }
    .copy {
      width: 32px;
      height: 32px;
      margin-top: -4px;
    }
  }
</style>
