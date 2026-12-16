<script lang="ts">
  import Icon from './Icon.svelte';
  import { onMount } from 'svelte';
  import { languageName, pageSize, type Listing } from '#lib/domain/catalog';
  import { wishStatuses, type Inbox, type Wish, type WishFilter, type Match } from '#lib/domain/wishes';
  import Pager from './Pager.svelte';

  let {
    enabled,
    settings,
    count,
    added
  }: { enabled: boolean; settings: () => void; count: (n: number) => void; added: () => void } =
    $props();
  const api = '/api/admin/wishes';
  const filters = Object.keys(wishStatuses) as WishFilter[];
  let filter = $state<WishFilter>('pending');
  let page = $state(1);
  let result = $state.raw<Inbox>();
  let busy = $state(false);
  let problem = $state('');
  let notice = $state('');
  let dialog: HTMLDialogElement;
  let active = $state.raw<Wish>();
  let mode = $state<'delete' | 'choose' | 'link'>('choose');
  let choices = $state.raw<Match[]>([]);
  let query = $state('');
  let searchPage = $state(1);
  let searchTotal = $state(0);
  const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' });
  async function request<T>(path: string, body?: object): Promise<T> {
    const r = await fetch(
      path,
      body
        ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
        : {}
    );
    if (r.status === 401) {
      location.replace('/admin');
      throw new Error('请重新登录');
    }
    const data = (await r.json().catch(() => null)) as (T & { message?: string }) | null;
    if (!r.ok || !data) throw new Error(data?.message || '请求失败，请刷新后重试');
    return data;
  }
  async function load(next = filter, n = page) {
    if (busy) return;
    busy = true;
    problem = '';
    try {
      let data: Inbox = await request(api + '?status=' + next + '&page=' + n);
      if (n > 1 && !data.rows.length) {
        n = Math.max(1, Math.ceil(data.counts[next] / pageSize));
        data = await request(api + '?status=' + next + '&page=' + n);
      }
      filter = next;
      page = n;
      result = data;
      count(data.counts.pending);
    } catch (e) {
      problem = (e as Error).message;
    } finally {
      busy = false;
    }
  }
  onMount(() => {
    void load();
  });
  function show(wish: Wish, action: typeof mode, matches: Match[] = []) {
    active = wish;
    mode = action;
    choices = matches;
    query = wish.title;
    searchTotal = 0;
    searchPage = 1;
    notice = problem = '';
    dialog.showModal();
    if (action === 'link') void search();
  }
  async function search(n = 1) {
    if (busy) return;
    busy = true;
    problem = '';
    try {
      const data: Listing = await request(
        '/api/admin/songs?' + new URLSearchParams({ q: query, page: String(n) })
      );
      mode = 'link';
      choices = data.songs;
      searchTotal = data.count;
      searchPage = n;
      dialog.scrollTop = 0;
    } catch (e) {
      problem = (e as Error).message;
    } finally {
      busy = false;
    }
  }
  async function review(wish: Wish, action: 'accept' | 'refuse' | 'delete' | 'link', songId?: string) {
    if (busy) return;
    busy = true;
    notice = problem = '';
    try {
      const data = await request<{ result: string; matches?: Match[] }>(api, {
        id: wish.id,
        action,
        songId,
        confirmed: action === 'accept' && dialog.open
      });
      if (data.result === 'choose') {
        show(wish, 'choose', data.matches);
        return;
      }
      dialog.close();
      if (data.result === 'created') added();
      notice =
        data.result === 'created'
          ? '已接受，曲目已公开并标为学习中。'
          : data.result === 'linked'
            ? '已关联已有曲目，原状态和公开性保持不变。'
            : action === 'delete'
              ? '已删除愿望。'
              : '已标为暂不采纳。';
    } catch (e) {
      problem = (e as Error).message;
      return;
    } finally {
      busy = false;
    }
    await load();
  }
</script>

<div class="flex items-center flex-wrap gap-x-5 border-b border-hairline">
  {#each filters as current (current)}
    <button
      class="tab text-xs"
      disabled={busy}
      aria-pressed={filter === current}
      onclick={() => {
        notice = '';
        void load(current, 1);
      }}
    >
      {wishStatuses[current]}<span class="count">{result?.counts[current] ?? '–'}</span>
    </button>
  {/each}
  <button
    class="ml-auto pb-2 text-xs text-accent hover:opacity-80"
    disabled={busy}
    onclick={() => {
      notice = '';
      void load();
    }}
  >
    刷新
  </button>
</div>
{#if !enabled}<p class="mt-5 text-secondary text-sm">
    愿望单已关闭，仍可处理已有愿望。<button class="text-accent" onclick={settings}>前往页面设置</button>
  </p>{/if}
{#if result?.rows.some((wish) => wish.status === 'pending')}<p class="text-muted text-xs mt-4">
    接受新歌后会公开显示为「学习中」。已收录的曲目只做关联，保留原有状态。
  </p>{/if}
{#if problem}<p class="mt-4" role="alert">{problem}</p>{/if}
{#if notice}<p class="mt-4 text-accent text-sm" role="status">{notice}</p>{/if}
{#if result}
  {#each result.rows as wish (wish.id)}
    <article
      class="flex flex-col sm:flex-row sm:items-start justify-between gap-4 py-5 border-b border-hairline"
    >
      <div class="copy grow">
        <div class="flex items-baseline flex-wrap gap-x-2.5 gap-y-1">
          <h3>{wish.title}</h3>
          <span class="text-secondary text-xs">
            {[wish.artist, wish.language ? languageName(wish.language) : ''].filter(Boolean).join(' · ')}
          </span>
          <span class="text-xs state" data-status={wish.status}>{wishStatuses[wish.status]}</span>
        </div>
        {#if wish.message}<p class="mt-1.5 max-w-2xl text-sm text-secondary whitespace-pre-wrap">
            {wish.message}
          </p>{/if}
        <p class="flex flex-wrap gap-x-3 text-muted text-xs mt-1.5">
          <span>{wish.nickname || '匿名'}</span><span aria-hidden="true">·</span><time
            class="font-mono"
            datetime={new Date(wish.createdAt * 1000).toISOString()}
          >
            {date.format(wish.createdAt * 1000)}
          </time>
        </p>
        {#if wish.status === 'accepted'}<p class="mt-1.5 text-secondary text-xs">
            {wish.songTitle
              ? '已关联 ' +
                [wish.songTitle, wish.songArtist, wish.songVersion].filter(Boolean).join(' · ')
              : '原关联曲目已删除'}
          </p>{/if}
      </div>
      <div class="flex flex-wrap items-center gap-2 shrink-0">
        {#if wish.status === 'pending'}
          <button class="primary small" disabled={busy} onclick={() => review(wish, 'accept')}>
            <Icon name="check" size={14} />接受并加入学习中
          </button>
          <button class="secondary small" disabled={busy} onclick={() => show(wish, 'link')}>
            关联已有
          </button>
          <button class="secondary small" disabled={busy} onclick={() => review(wish, 'refuse')}>
            暂不采纳
          </button>
        {/if}
        <button
          class="icon-btn delete"
          disabled={busy}
          aria-label={'删除愿望 ' + wish.title}
          title="删除愿望"
          onclick={() => show(wish, 'delete')}
        >
          <Icon name="trash" size={15} />
        </button>
      </div>
    </article>
  {:else}
    <div class="text-center py-16 border-b border-hairline">
      <h3 class="empty">
        {filter === 'all' ? '还没有收到愿望' : '暂无' + wishStatuses[filter] + '的愿望'}
      </h3>
      <p class="mt-1.5 text-xs text-muted">观众在公开页面写下的愿望会出现在这里。</p>
    </div>
  {/each}
  <Pager {page} count={result.counts[filter]} label="愿望单分页" change={(n) => load(filter, n)} />
{:else if busy}<p class="py-10 text-center text-secondary text-sm" role="status">正在读取愿望…</p>{/if}

<dialog
  class="modal"
  bind:this={dialog}
  aria-labelledby="review-title"
  oncancel={(e) => {
    if (busy) e.preventDefault();
  }}
>
  <div class="modal-head">
    <div>
      <h2 id="review-title">
        {mode === 'delete' ? '删除愿望？' : mode === 'choose' ? '曲库里有相似的歌' : '关联已有曲目'}
      </h2>
      {#if active}<p>《{active.title}》{active.artist}</p>{/if}
    </div>
    <button class="icon-btn" disabled={busy} aria-label="关闭" onclick={() => dialog.close()}>
      <Icon name="close" size={16} />
    </button>
  </div>
  {#if active}
    {@const selected = active}
    {#if mode === 'delete'}
      <p class="text-secondary">删除后无法恢复。已关联的曲目会保留。</p>
      <div class="mt-6 flex justify-end gap-3">
        <button class="secondary small" disabled={busy} onclick={() => dialog.close()}>取消</button>
        <button class="danger small" disabled={busy} onclick={() => review(selected, 'delete')}>
          确认删除
        </button>
      </div>
    {:else}
      <p class="text-secondary text-sm">选中曲目即可关联，不会改变它的公开性或演唱状态。</p>
      <form
        class="flex gap-2 my-4"
        onsubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <input
          bind:value={query}
          aria-label="搜索已有曲目"
          placeholder="歌名、原唱或版本"
          maxlength="256"
          disabled={busy}
        />
        <button class="secondary shrink-0 min-h-10" disabled={busy}>搜索</button>
      </form>
      {#each choices as song (song.id)}
        <button
          class="match w-full py-3 flex gap-2 items-center justify-between border-b border-hairline text-left"
          disabled={busy}
          onclick={() => review(selected, 'link', song.id)}
        >
          <span>
            {[song.title, song.artist, song.version].filter(Boolean).join(' · ')}{song.isPublic
              ? ''
              : '（隐藏）'}
          </span>
          <span class="text-accent text-xs shrink-0">关联</span>
        </button>
      {:else}{#if !busy}<p class="text-muted my-5">未找到匹配的曲目</p>{/if}{/each}
      {#if mode === 'link'}<Pager
          page={searchPage}
          count={searchTotal}
          label="关联曲目分页"
          change={search}
        />{/if}
      {#if mode === 'choose'}<button
          class="secondary small mt-6 w-full"
          disabled={busy}
          onclick={() => review(selected, 'accept')}
        >
          仍要新建并加入学习中
        </button>{/if}
    {/if}
  {/if}
  {#if problem}<p class="mt-4" role="alert">{problem}</p>{/if}
</dialog>

<style>
  .copy {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  h3 {
    font-family: inherit;
    font-size: 16px;
  }
  .empty {
    font-family: var(--title);
    font-size: 18px;
  }
  .state {
    color: var(--text-muted);
  }
  .state[data-status='pending'] {
    color: var(--accent);
    font-weight: 500;
  }
  .state[data-status='accepted'] {
    color: var(--success);
  }
  .delete:hover:enabled {
    color: var(--danger);
  }
  .match {
    font-size: 14px;
    transition: background-color 120ms ease;
  }
  .match:hover {
    background: var(--bg-subtle);
  }
</style>
