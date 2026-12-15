<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity';
  import { onMount, tick } from 'svelte';
  import { languages, statuses, parseTags } from '#lib/domain/options';
  import {
    type Draft,
    type Listing,
    type Operation,
    type RecordSong,
    languageName,
    statusNames,
    pageSize,
    validateDraft
  } from '#lib/domain/catalog';
  import Pager from './Pager.svelte';
  import SongTitle from './SongTitle.svelte';
  import SongSearch from './SongSearch.svelte';
  import Icon from './Icon.svelte';
  import Status from './Status.svelte';

  let { total = $bindable(), available = $bindable() }: { total: number; available: boolean } = $props();
  let result = $state.raw<Listing>();
  let page = $state(1);
  let busy = $state(false);
  let loading = $state(true);
  let message = $state('');
  let hint = $state('');
  let problem = $state('');
  let term = $state('');
  let status = $state('');
  let visibility = $state('');
  let selected = $state.raw(new Set<string>());
  let toolbar: HTMLDivElement;
  let editor: HTMLDialogElement;
  let batch: HTMLDialogElement;
  let draft = $state<Draft>(blank());
  let warning = $state('');
  let action = $state<Operation>('show');
  let targets = $state.raw<string[]>([]);
  let value = $state('');
  const labels = {
    show: '公开',
    hide: '隐藏',
    status: '改状态',
    delete: '删除',
    addTags: '加标签',
    removeTags: '去标签'
  };
  const operations = Object.keys(labels) as Operation[];
  const all = $derived(!!result?.songs.length && result.songs.every((s) => selected.has(s.id)));
  const some = $derived(result?.songs.some((s) => selected.has(s.id)) ?? false);
  const url = $derived(
    '/api/admin/songs?' + new URLSearchParams({ page: String(page), q: term, status, visibility })
  );
  let timer: ReturnType<typeof setTimeout>;
  let requestId = 0;
  $effect(() => {
    available = !!result && !busy && !loading && !message;
  });
  const stale = '曲库已变更，请刷新后重试。';
  function blank(): Draft {
    return {
      title: '',
      artist: '',
      version: '',
      language: 'zh',
      status: 'ready',
      isPublic: true,
      tags: '',
      notes: ''
    };
  }
  function toggle(ids: string[], checked: boolean) {
    const next = new SvelteSet(selected);
    for (const id of ids)
      if (checked) next.add(id);
      else next.delete(id);
    selected = next;
  }

  async function request(path: string, body?: object) {
    const res = await fetch(
      path,
      body
        ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
        : {}
    );
    if (res.status === 401) {
      location.replace('/admin');
      throw new Error('请重新登录');
    }
    const data = (await res.json()) as Listing & { message?: string; ids: string[] };
    if (!res.ok) {
      if (res.status === 422 && data.message) {
        warning = data.message;
        return;
      }
      throw new Error(data.message || '请求失败，请刷新后重试。');
    }
    return data;
  }

  async function load() {
    const id = ++requestId;
    loading = true;
    message = '';
    try {
      const next = await request(url);
      if (id !== requestId || !next) return;
      if (result && next.revision !== result.revision && selected.size) {
        selected = new Set();
        hint = '曲库已更新，请重新选择曲目。';
      }
      result = next;
      total = next.total;
      if (page > 1 && !next.songs.length) {
        page = Math.max(1, Math.ceil(next.count / pageSize));
        await load();
      }
    } catch (e) {
      if (id === requestId) message = (e as Error).message;
    } finally {
      if (id === requestId) loading = false;
    }
  }
  onMount(() => {
    void load();
    return () => {
      clearTimeout(timer);
      requestId++;
    };
  });
  function filter() {
    page = 1;
    selected = new Set();
    hint = '';
    loading = true;
    requestId++;
    clearTimeout(timer);
    timer = setTimeout(load, 200);
  }
  function flip(n: number) {
    page = n;
    void load();
    toolbar.scrollIntoView({ block: 'start' });
  }
  async function selectAll() {
    busy = true;
    try {
      const next = await request(url + '&ids=1');
      if (!next || next.revision !== result?.revision) throw new Error(stale);
      selected = new Set(next.ids);
    } catch (e) {
      message = (e as Error).message;
    } finally {
      busy = false;
    }
  }
  export function reload() {
    term = status = visibility = '';
    page = 1;
    selected = new Set();
    clearTimeout(timer);
    void load();
  }
  export function open(song?: RecordSong) {
    if (busy || loading || message || !result) return;
    draft = song ? { ...song, tags: song.tags.join('，') } : blank();
    problem = warning = '';
    editor.showModal();
  }
  function confirm(op: Operation, ids = [...selected]) {
    action = op;
    targets = ids;
    problem = '';
    value = op === 'status' ? 'ready' : '';
    batch.showModal();
  }
  async function submit(bulk: boolean) {
    if (busy || !result) return;
    busy = true;
    problem = '';
    try {
      if (!bulk) validateDraft(draft);
      else if ((action === 'addTags' || action === 'removeTags') && !parseTags(value).length)
        throw new Error('请填写标签');
      const mutation = bulk
        ? { action, ids: targets, value }
        : { action: 'save', song: draft, confirmed: !!warning };
      const saved = await request('/api/admin/songs', { ...mutation, revision: result.revision });
      if (!saved) return;
      batch.close();
      editor.close();
      selected = new Set();
      hint = '已保存，公开歌单已更新。';
      await load();
    } catch (e) {
      problem = (e as Error).message;
    } finally {
      busy = false;
    }
  }
  async function retry() {
    batch.close();
    editor.close();
    selected = new Set();
    await tick();
    await load();
  }
</script>

<div class="song-tools" bind:this={toolbar}>
  <div class="flex items-center flex-wrap gap-x-4 gap-y-1 pb-1 border-b border-hairline">
    <div class="grow basis-52 min-w-0">
      <SongSearch
        disabled={busy}
        value={term}
        change={(v) => {
          term = v;
          filter();
        }}
      />
    </div>
    <div class="flex items-center gap-3">
      <select
        class="inline-select"
        class:active={status}
        aria-label="按状态筛选"
        bind:value={status}
        onchange={filter}
        disabled={busy}
      >
        <option value="">全部状态</option>
        {#each statuses as code (code)}<option value={code}>{statusNames[code]}</option>{/each}
      </select>
      <select
        class="inline-select"
        class:active={visibility}
        aria-label="按可见性筛选"
        bind:value={visibility}
        onchange={filter}
        disabled={busy}
      >
        <option value="">全部可见性</option><option value="public">公开</option><option value="hidden">
          隐藏
        </option>
      </select>
      <span class="font-mono text-xs text-muted">{result?.count ?? 0}</span>
    </div>
  </div>
  {#if hint}<p role="status" class="text-accent mt-3 text-sm">{hint}</p>{/if}
  {#if message}
    <div class="mt-4 flex flex-wrap items-center gap-3">
      <p role="alert" class="grow">{message}</p>
      <button class="secondary small" onclick={retry}>重新加载</button>
    </div>
  {:else if loading}<p role="status" class="text-muted text-sm py-6">正在读取曲库…</p>
  {:else if result}
    {#if selected.size}
      <div class="bulk">
        <div class="flex flex-wrap items-center gap-3 text-xs">
          <span class="font-medium text-primary">
            已选 <span class="font-mono">{selected.size}</span> 首
          </span>
          {#if selected.size !== result.count}<button
              disabled={busy}
              class="text-accent hover:underline"
              onclick={selectAll}
            >
              全选筛选结果（{result.count}）
            </button>{/if}
        </div>
        <div class="flex flex-wrap items-center gap-2">
          {#each operations as op (op)}
            <button
              disabled={busy}
              class={op === 'delete' ? 'danger small' : 'secondary small'}
              onclick={() => confirm(op)}
            >
              {labels[op]}
            </button>
          {/each}
          <button
            aria-label="取消选择"
            class="icon-btn"
            disabled={busy}
            onclick={() => (selected = new Set())}
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      </div>
    {/if}
    {#if result.songs.length}
      <div class="song-row heading">
        <input
          type="checkbox"
          aria-label="全选本页"
          checked={all}
          indeterminate={some && !all}
          onchange={(e) =>
            toggle(
              result!.songs.map((s) => s.id),
              e.currentTarget.checked
            )}
        />
        <span>歌曲名</span><span>原唱</span><span>语种</span><span>状态</span><span>可见性</span><span
          class="text-right"
        >
          编辑
        </span>
      </div>
      {#each result.songs as song (song.id)}
        <div class="song-row">
          <input
            type="checkbox"
            aria-label={'选择 ' + song.title + ' ' + song.version}
            checked={selected.has(song.id)}
            onchange={(e) => toggle([song.id], e.currentTarget.checked)}
          />
          <SongTitle {song} />
          <span class="max-md:hidden text-sm">{song.artist || '佚名'}</span><span
            class="max-md:hidden text-xs text-muted"
          >
            {languageName(song.language)}
          </span>
          <span>
            <Status status={song.status} /><span class="md:hidden block text-xs text-muted">
              {song.isPublic ? '公开' : '隐藏'}
            </span>
          </span>
          <span class="max-md:hidden text-xs" class:text-muted={!song.isPublic}>
            {song.isPublic ? '公开' : '隐藏'}
          </span>
          <button
            class="icon-btn justify-self-end"
            aria-label={'编辑 ' + song.title + ' ' + song.version}
            disabled={busy}
            onclick={() => open(song)}
          >
            <Icon name="edit" size={14} />
          </button>
        </div>
      {/each}
      <Pager {page} count={result.count} change={flip} />
    {:else}
      <div class="text-center py-20 border-b border-hairline">
        <h3 class="text-lg">{result.total ? '没有符合条件的曲目' : '曲库还是空的'}</h3>
        {#if result.total}<button
            class="secondary small mt-5"
            onclick={() => {
              term = status = visibility = '';
              filter();
            }}
          >
            清除筛选
          </button>
        {:else}<p class="mt-2 text-xs text-secondary">
            添加第一首曲目，保存后观众就能在公开歌单里查歌。
          </p>{/if}
      </div>
    {/if}
  {/if}
</div>

{#snippet feedback()}
  {#if problem}<p role="alert">
      {problem}
      {#if problem === stale}<button class="underline" onclick={retry}>刷新曲库</button>{/if}
    </p>{/if}
{/snippet}

<dialog
  class="modal editor"
  bind:this={editor}
  aria-labelledby="edit-heading"
  oncancel={(e) => {
    if (busy) e.preventDefault();
  }}
>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      void submit(false);
    }}
    oninput={() => {
      warning = problem = '';
    }}
  >
    <div class="modal-head">
      <div>
        <h2 id="edit-heading">{draft.id ? '编辑曲目' : '添加曲目'}</h2>
        <p>保存后自动更新公开歌单</p>
      </div>
      <button
        type="button"
        class="icon-btn"
        aria-label="关闭编辑"
        disabled={busy}
        onclick={() => editor.close()}
      >
        <Icon name="close" size={16} />
      </button>
    </div>
    <fieldset disabled={busy} class="grid gap-4 min-w-0">
      <label>歌曲名 *<input required maxlength="256" bind:value={draft.title} /></label>
      <label>原唱<input maxlength="256" bind:value={draft.artist} /></label>
      <label>
        版本<input maxlength="128" placeholder="例如：现场版、钢琴版" bind:value={draft.version} />
      </label>
      <div class="grid grid-cols-2 gap-4">
        <label>
          语种<select bind:value={draft.language}>
            {#each languages as code (code)}<option value={code}>{languageName(code)}</option>{/each}
          </select>
        </label>
        <label>
          状态<select bind:value={draft.status}>
            {#each statuses as code (code)}<option value={code}>{statusNames[code]}</option>{/each}
          </select>
        </label>
      </div>
      <label>
        标签（最多 8 个，每个最多 12 个字）<input
          maxlength="1024"
          placeholder="用逗号、顿号或分号分隔"
          bind:value={draft.tags}
        />
      </label>
      <label>
        备注（仅管理员可见）<textarea maxlength="1000" rows="2" bind:value={draft.notes}></textarea>
      </label>
      <label class="visibility">
        <span>
          <span class="block text-primary text-sm">公开展示</span>
          <span class="block text-muted text-xs font-normal">
            关闭后只在后台可见，不出现在公开歌单中
          </span>
        </span>
        <input type="checkbox" bind:checked={draft.isPublic} />
      </label>
    </fieldset>
    <div class="grow"></div>
    {@render feedback()}
    {#if warning}<p role="status" class="text-accent text-sm">{warning}</p>{/if}
    <div class="flex gap-3 justify-end">
      <button type="button" class="secondary small" disabled={busy} onclick={() => editor.close()}>
        取消
      </button>
      <button class="primary small" disabled={busy}>
        {busy ? '保存中…' : warning ? '确认保存' : '保存曲目'}
      </button>
    </div>
    {#if draft.id}
      <div class="border-t border-hairline pt-4 flex items-center justify-between text-muted text-xs">
        永久移出曲库
        <button
          type="button"
          class="danger small"
          disabled={busy}
          onclick={() => confirm('delete', [draft.id!])}
        >
          删除曲目
        </button>
      </div>
    {/if}
  </form>
</dialog>
<dialog
  class="modal"
  bind:this={batch}
  aria-labelledby="batch-heading"
  oncancel={(e) => {
    if (busy) e.preventDefault();
  }}
>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      void submit(true);
    }}
  >
    <div class="modal-head">
      <div>
        <h2 id="batch-heading">{labels[action]}</h2>
        <p>{targets.length} 首曲目</p>
      </div>
      <button
        type="button"
        class="icon-btn"
        aria-label="关闭"
        disabled={busy}
        onclick={() => {
          batch.close();
          problem = '';
        }}
      >
        <Icon name="close" size={16} />
      </button>
    </div>
    <div class="grid gap-5">
      {#if action === 'status'}
        <label>
          演唱状态<select bind:value>
            {#each statuses as code (code)}<option value={code}>{statusNames[code]}</option>{/each}
          </select>
        </label>
      {:else if action === 'addTags' || action === 'removeTags'}
        <label>
          标签<input required maxlength="1024" bind:value placeholder="用逗号、顿号或分号分隔" />
        </label>
      {:else}
        <p class="text-secondary text-sm">
          {action === 'delete'
            ? '将永久删除所选曲目，此操作无法撤销。'
            : action === 'show'
              ? '所选曲目将出现在公开歌单中。'
              : '所选曲目将从公开歌单中隐藏。'}
        </p>
      {/if}
      {@render feedback()}
      <div class="flex gap-3 justify-end">
        <button
          type="button"
          class="secondary small"
          disabled={busy}
          onclick={() => {
            batch.close();
            problem = '';
          }}
        >
          取消
        </button>
        <button class={action === 'delete' ? 'danger small' : 'primary small'} disabled={busy}>
          {busy ? '保存中…' : '确认' + labels[action]}
        </button>
      </div>
    </div>
  </form>
</dialog>

<style>
  .editor {
    width: min(440px, 100%);
    height: 100dvh;
    max-width: 100%;
    max-height: 100dvh;
    margin: 0 0 0 auto;
    border-width: 0 0 0 1px;
    border-radius: 0;
  }
  .editor[open] {
    animation: slide 170ms ease-out;
  }
  @keyframes slide {
    from {
      transform: translateX(100%);
    }
  }
  .editor form {
    display: flex;
    flex-direction: column;
    min-height: 100%;
    gap: 18px;
  }
  .editor .modal-head {
    margin-bottom: 2px;
  }
  .visibility {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 12px;
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    background: var(--bg-canvas);
  }
  .song-row {
    grid-template-columns: 24px minmax(0, 1.4fr) minmax(0, 1fr) 56px 72px 60px 36px;
  }
  .bulk {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 48px;
    padding: 8px 16px;
    border-bottom: 1px solid var(--accent);
    background: var(--bg-subtle);
    animation: reveal 160ms ease-out;
  }
  .bulk .small {
    min-height: 32px;
    padding: 2px 12px;
    font-size: 12px;
  }
  .bulk .secondary {
    background: var(--bg-surface);
  }
  @media (max-width: 767px) {
    .editor {
      width: 100%;
      height: auto;
      max-height: 88dvh;
      margin: auto 0 0;
      border-width: 1px 0 0;
      border-radius: var(--panel) var(--panel) 0 0;
    }
    .editor[open] {
      animation: reveal 160ms ease-out;
    }
    .editor form {
      min-height: 0;
    }
    .song-row {
      grid-template-columns: 22px minmax(0, 1fr) auto 36px;
    }
    input[type='checkbox'] {
      margin-top: 4px;
    }
  }
</style>
