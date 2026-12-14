<script lang="ts">
  import { enhance } from '$app/forms';
  import { beforeNavigate } from '$app/navigation';
  import { SvelteSet } from 'svelte/reactivity';
  import ImportModal from '$lib/components/admin/ImportModal.svelte';
  import RequestInbox from '$lib/components/admin/RequestInbox.svelte';
  import SiteSettingsPanel from '$lib/components/admin/SiteSettings.svelte';
  import SongEditor from '$lib/components/admin/SongEditor.svelte';
  import ConfirmDialog from '$lib/components/ui/ConfirmDialog.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Pagination from '$lib/components/ui/Pagination.svelte';
  import SongStatusBadge from '$lib/components/ui/SongStatus.svelte';
  import { toast } from '$lib/toast.svelte';
  import { SONG_STATUS_LABELS, type Song, type SongStatus } from '$lib/types';
  import { matchesSongKeyword, normalizeSongKey } from '$lib/utils';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  type AdminTab = 'songs' | 'requests' | 'settings';
  let activeTab = $state<AdminTab>('songs');
  let settingsDirty = $state(false);

  const previewPublicSongs = $derived(
    data.dashboard.songs.filter((s) => s.isPublic).slice(0, 2)
  );

  const handleBeforeUnload = (e: BeforeUnloadEvent) => {
    if (!settingsDirty) return;
    e.preventDefault();
    e.returnValue = '';
  };

  beforeNavigate(({ cancel }) => {
    if (!settingsDirty) return;
    if (!confirm('页面设置还有未保存的修改，确定要离开当前页面吗？')) {
      cancel();
    }
  });

  let search = $state('');
  let statusFilter = $state<'all' | SongStatus>('all');
  let visibilityFilter = $state<'all' | 'public' | 'private'>('all');
  let currentPage = $state(1);

  let editorOpen = $state(false);
  let editorSeed = $state(0);
  let editingSong = $state<Song | null>(null);
  let importOpen = $state(false);

  let bulkStatusTarget = $state<SongStatus>('ready');
  let bulkBusy = $state<string | null>(null);
  let confirmBulkDeleteOpen = $state(false);
  let bulkDeleteFormEl = $state<HTMLFormElement | null>(null);

  const selectedIds = new SvelteSet<string>();
  const PAGE_SIZE = 25;

  const filteredSongs = $derived(
    data.dashboard.songs.filter((song) => {
      if (statusFilter !== 'all' && song.status !== statusFilter) return false;
      if (visibilityFilter === 'public' && !song.isPublic) return false;
      if (visibilityFilter === 'private' && song.isPublic) return false;
      return matchesSongKeyword(song, search);
    })
  );

  const totalPages = $derived(Math.max(1, Math.ceil(filteredSongs.length / PAGE_SIZE)));
  const safePage = $derived(Math.min(currentPage, totalPages));
  const pagedSongs = $derived(filteredSongs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE));
  const allOnPageSelected = $derived(pagedSongs.length > 0 && pagedSongs.every((s) => selectedIds.has(s.id)));

  const existingSongKeys = $derived(
    new Set(data.dashboard.songs.map((s) => normalizeSongKey(s.title, s.artist)))
  );

  const selectedOutsideCurrentFilter = $derived.by(() => {
    if (selectedIds.size === 0) return 0;
    const filteredSet = new Set(filteredSongs.map((s) => s.id));
    let hidden = 0;
    for (const id of selectedIds) {
      if (!filteredSet.has(id)) hidden++;
    }
    return hidden;
  });

  $effect(() => {
    void search;
    void statusFilter;
    void visibilityFilter;
    currentPage = 1;
  });

  $effect(() => {
    const valid = new Set(data.dashboard.songs.map((s) => s.id));
    for (const id of [...selectedIds]) {
      if (!valid.has(id)) selectedIds.delete(id);
    }
  });

  const openAddSong = () => {
    editingSong = null;
    editorSeed += 1;
    editorOpen = true;
  };

  const openEditSong = (song: Song) => {
    editingSong = song;
    editorSeed += 1;
    editorOpen = true;
  };

  const toggleRow = (id: string) => {
    if (selectedIds.has(id)) selectedIds.delete(id);
    else selectedIds.add(id);
  };

  const toggleAllOnPage = () => {
    if (allOnPageSelected) {
      pagedSongs.forEach((s) => selectedIds.delete(s.id));
    } else {
      pagedSongs.forEach((s) => selectedIds.add(s.id));
    }
  };
</script>

<svelte:window onbeforeunload={handleBeforeUnload} />

<svelte:head>
  <title>曲库管理 · {data.dashboard.settings.siteName}</title>
</svelte:head>

<div class="container-pub py-8 pb-20 md:py-10">
  {#if data.dashboard.usingMemoryDevFallback}
    <div class="alert alert-danger mb-6">
      本地开发当前未连接 D1 模拟器，暂用内存数据（重启开发服务会重置）。生产部署请按 README 绑定 Cloudflare D1。
    </div>
  {/if}

  <!-- Clean Editorial Admin Header -->
  <div class="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
    <h1 class="font-display text-2xl font-medium text-[var(--text-primary)] sm:text-[30px]">
      {activeTab === 'songs' ? '曲库管理' : activeTab === 'requests' ? '愿望单' : '页面设置'}
    </h1>

    <div class="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        class="btn btn-secondary btn-sm"
        onclick={() => (activeTab = 'settings')}
        title="前往上传或更换主播头像"
      >
        {#if data.dashboard.settings.avatarUrl}
          <img
            src={data.dashboard.settings.avatarUrl}
            alt=""
            class="h-5 w-5 rounded-full border border-[var(--border-hairline)] object-cover"
          />
          <span>更换头像</span>
        {:else}
          <Icon name="plus" size={13} />
          <span>上传头像</span>
        {/if}
      </button>

      <button type="button" class="btn btn-primary btn-sm" onclick={openAddSong}>
        <Icon name="plus" size={14} />
        <span>添加曲目</span>
      </button>

      <button type="button" class="btn btn-secondary btn-sm" onclick={() => (importOpen = true)}>
        <Icon name="import" size={14} />
        <span>导入歌单</span>
      </button>

      <form method="POST" action="?/logout" use:enhance>
        <button type="submit" class="btn btn-ghost btn-sm" title="退出管理登录">
          <Icon name="logout" size={14} />
          <span>退出</span>
        </button>
      </form>
    </div>
  </div>

  <!-- 3 Clean Underlined Tabs -->
  <nav class="mt-7 flex items-center gap-7 border-b border-[var(--border-hairline)]" aria-label="后台栏目">
    <button
      type="button"
      class="relative pb-3 text-sm transition-colors {activeTab === 'songs'
        ? 'font-medium text-[var(--text-primary)]'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      onclick={() => (activeTab = 'songs')}
    >
      <span>曲库</span>
      <span class="font-mono-num ml-1.5 text-xs text-[var(--text-muted)]">{data.dashboard.stats.totalSongs}</span>
      {#if activeTab === 'songs'}
        <span class="absolute right-0 bottom-0 left-0 h-[2px] bg-[var(--accent)]"></span>
      {/if}
    </button>

    <button
      type="button"
      class="relative pb-3 text-sm transition-colors {activeTab === 'requests'
        ? 'font-medium text-[var(--text-primary)]'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      onclick={() => (activeTab = 'requests')}
    >
      <span>愿望单</span>
      <span
        class="font-mono-num ml-1.5 text-xs {data.dashboard.stats.pendingRequests > 0
          ? 'font-medium text-[var(--accent)]'
          : 'text-[var(--text-muted)]'}"
      >
        {data.dashboard.stats.pendingRequests}
      </span>
      {#if activeTab === 'requests'}
        <span class="absolute right-0 bottom-0 left-0 h-[2px] bg-[var(--accent)]"></span>
      {/if}
    </button>

    <button
      type="button"
      class="relative pb-3 text-sm transition-colors {activeTab === 'settings'
        ? 'font-medium text-[var(--text-primary)]'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      onclick={() => (activeTab = 'settings')}
    >
      <span class="inline-flex items-center gap-1.5">
        <span>页面设置</span>
        {#if settingsDirty}
          <span
            class="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
            title="有未保存的页面修改"
            aria-label="有未保存的修改"
          ></span>
        {/if}
      </span>
      {#if activeTab === 'settings'}
        <span class="absolute right-0 bottom-0 left-0 h-[2px] bg-[var(--accent)]"></span>
      {/if}
    </button>
  </nav>

  <!-- TAB 1: REPERTOIRE -->
  {#if activeTab === 'songs'}
    <section class="mt-6">
      <!-- Toolbar transforms cleanly into Selection Toolbar when rows are selected -->
      {#if selectedIds.size > 0}
        <div
          class="reveal flex min-h-[48px] flex-wrap items-center justify-between gap-3 border-b border-[var(--accent)] bg-[var(--bg-subtle)] px-4 py-2.5"
        >
          <div class="flex flex-wrap items-center gap-3 text-xs">
            <span class="font-medium text-[var(--text-primary)]">
              已选 <span class="font-mono-num">{selectedIds.size}</span> 首
              {#if selectedOutsideCurrentFilter > 0}
                <span class="text-[var(--text-muted)]">（含当前筛选外 {selectedOutsideCurrentFilter} 首）</span>
              {/if}
            </span>

            {#if selectedIds.size < filteredSongs.length}
              <button
                type="button"
                class="text-[var(--accent)] hover:underline"
                onclick={() => filteredSongs.forEach((s) => selectedIds.add(s.id))}
              >
                全选筛选结果（{filteredSongs.length}）
              </button>
            {/if}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            {#each [
              { key: 'setPublic', label: '公开' },
              { key: 'setPrivate', label: '隐藏' }
            ] as act}
              <form
                method="POST"
                action="?/bulkUpdateSongs"
                use:enhance={() => {
                  bulkBusy = act.key;
                  return async ({ result, update }) => {
                    bulkBusy = null;
                    if (result.type === 'success') {
                      toast.success((result.data as { message?: string } | undefined)?.message ?? '已更新');
                      selectedIds.clear();
                      await update();
                    } else if (result.type === 'failure') {
                      toast.error((result.data as { error?: string } | undefined)?.error ?? '操作失败');
                    } else {
                      await update();
                    }
                  };
                }}
              >
                {#each [...selectedIds] as id}
                  <input type="hidden" name="id" value={id} />
                {/each}
                <input type="hidden" name="bulkAction" value={act.key} />
                <button
                  type="submit"
                  class="btn btn-secondary btn-sm h-8"
                  disabled={bulkBusy !== null}
                  data-loading={bulkBusy === act.key}
                >
                  {act.label}
                </button>
              </form>
            {/each}

            <!-- All three availability states supported cleanly -->
            <form
              method="POST"
              action="?/bulkUpdateSongs"
              class="inline-flex items-center gap-1.5"
              use:enhance={() => {
                bulkBusy = 'status';
                return async ({ result, update }) => {
                  bulkBusy = null;
                  if (result.type === 'success') {
                    toast.success((result.data as { message?: string } | undefined)?.message ?? '已修改状态');
                    selectedIds.clear();
                    await update();
                  } else if (result.type === 'failure') {
                    toast.error((result.data as { error?: string } | undefined)?.error ?? '操作失败');
                  } else {
                    await update();
                  }
                };
              }}
            >
              {#each [...selectedIds] as id}
                <input type="hidden" name="id" value={id} />
              {/each}
              <input
                type="hidden"
                name="bulkAction"
                value={bulkStatusTarget === 'ready'
                  ? 'setReady'
                  : bulkStatusTarget === 'learning'
                    ? 'setLearning'
                    : 'setResting'}
              />
              <select bind:value={bulkStatusTarget} aria-label="目标状态" class="select h-8 w-auto text-xs">
                <option value="ready">{SONG_STATUS_LABELS.ready}</option>
                <option value="learning">{SONG_STATUS_LABELS.learning}</option>
                <option value="resting">{SONG_STATUS_LABELS.resting}</option>
              </select>
              <button
                type="submit"
                class="btn btn-secondary btn-sm h-8"
                disabled={bulkBusy !== null}
                data-loading={bulkBusy === 'status'}
              >
                改状态
              </button>
            </form>

            <button
              type="button"
              class="btn btn-danger btn-sm h-8"
              disabled={bulkBusy !== null}
              onclick={() => (confirmBulkDeleteOpen = true)}
            >
              删除
            </button>

            <button
              type="button"
              class="btn btn-ghost btn-icon h-8 w-8"
              onclick={() => selectedIds.clear()}
              aria-label="取消选择"
              title="取消选择"
            >
              <Icon name="close" size={14} />
            </button>

            <form
              bind:this={bulkDeleteFormEl}
              method="POST"
              action="?/bulkUpdateSongs"
              class="hidden"
              use:enhance={() => {
                bulkBusy = 'delete';
                return async ({ result, update }) => {
                  bulkBusy = null;
                  if (result.type === 'success') {
                    toast.success((result.data as { message?: string } | undefined)?.message ?? '已删除');
                    selectedIds.clear();
                    await update();
                  } else if (result.type === 'failure') {
                    toast.error((result.data as { error?: string } | undefined)?.error ?? '删除失败');
                  } else {
                    await update();
                  }
                };
              }}
            >
              {#each [...selectedIds] as id}
                <input type="hidden" name="id" value={id} />
              {/each}
              <input type="hidden" name="bulkAction" value="delete" />
            </form>
          </div>
        </div>
      {:else}
        <div class="flex flex-wrap items-center gap-4 border-b border-[var(--border-hairline)] pb-3">
          <div class="relative min-w-[200px] flex-1">
            <span class="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 text-[var(--text-muted)]">
              <Icon name="search" size={15} />
            </span>
            <input
              type="search"
              bind:value={search}
              placeholder="搜索曲名、歌手或标签…"
              class="input-underline h-9 border-0 pl-6 text-sm"
            />
          </div>

          <div class="flex items-center gap-3">
            <select
              bind:value={statusFilter}
              aria-label="按状态筛选"
              class="select select-inline text-[var(--text-secondary)]"
            >
              <option value="all">全部状态</option>
              <option value="ready">可唱</option>
              <option value="learning">学习中</option>
              <option value="resting">暂不开放</option>
            </select>

            <select
              bind:value={visibilityFilter}
              aria-label="按可见性筛选"
              class="select select-inline text-[var(--text-secondary)]"
            >
              <option value="all">全部可见性</option>
              <option value="public">公开（{data.dashboard.stats.publicSongs}）</option>
              <option value="private">隐藏</option>
            </select>

            <span class="font-mono-num text-xs text-[var(--text-muted)]">{filteredSongs.length}</span>
          </div>
        </div>
      {/if}

      {#if pagedSongs.length === 0}
        <div class="border-b border-[var(--border-hairline)] py-20 text-center">
          <p class="font-display text-lg text-[var(--text-primary)]">
            {data.dashboard.songs.length === 0 ? '曲库目前为空' : '没有符合条件的曲目'}
          </p>
          <p class="mt-2 text-xs text-[var(--text-secondary)]">
            {data.dashboard.songs.length === 0
              ? '可以从右上角「导入歌单」一键解析网易云 / QQ 音乐歌单，或在「页面设置」中载入示例曲目。'
              : '试试更换关键词或重置筛选'}
          </p>
          {#if data.dashboard.songs.length === 0}
            <div class="mt-5 flex justify-center gap-3">
              <button type="button" class="btn btn-primary btn-sm" onclick={() => (importOpen = true)}>
                导入歌单
              </button>
              <button type="button" class="btn btn-secondary btn-sm" onclick={openAddSong}>手动添加</button>
            </div>
          {/if}
        </div>
      {:else}
        <div class="overflow-x-auto">
          <table class="w-full min-w-[660px] border-collapse text-left">
            <thead class="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
              <tr>
                <th class="w-10 px-2 py-3">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onchange={toggleAllOnPage}
                    class="h-4 w-4 accent-[var(--accent)]"
                    aria-label="本页全选"
                  />
                </th>
                <th class="px-2 py-3 font-normal">歌曲名</th>
                <th class="px-2 py-3 font-normal">原唱</th>
                <th class="w-16 px-2 py-3 font-normal">语种</th>
                <th class="w-24 px-2 py-3 font-normal">状态</th>
                <th class="w-20 px-2 py-3 font-normal">可见性</th>
                <th class="w-16 px-2 py-3 text-right font-normal">编辑</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border-hairline)]">
              {#each pagedSongs as song (song.id)}
                <tr class="group transition-colors hover:bg-[var(--bg-subtle)]">
                  <td class="px-2 py-3.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(song.id)}
                      onchange={() => toggleRow(song.id)}
                      class="h-4 w-4 accent-[var(--accent)]"
                      aria-label="选择 {song.title}"
                    />
                  </td>
                  <td class="max-w-[260px] px-2 py-3.5">
                    <button type="button" onclick={() => openEditSong(song)} class="block w-full text-left">
                      <span class="block truncate text-[15px] font-medium text-[var(--text-primary)]">{song.title}</span>
                      {#if song.tags.length > 0 || song.note}
                        <span class="mt-0.5 block truncate text-xs text-[var(--text-muted)]">
                          {song.tags.join(' · ')}{#if song.tags.length > 0 && song.note} — {/if}{song.note}
                        </span>
                      {/if}
                    </button>
                  </td>
                  <td class="max-w-[180px] truncate px-2 py-3.5 text-sm text-[var(--text-secondary)]">
                    {song.artist || '未知原唱'}
                  </td>
                  <td class="px-2 py-3.5 text-xs text-[var(--text-muted)]">{song.language}</td>
                  <td class="px-2 py-3.5">
                    <SongStatusBadge status={song.status} />
                  </td>
                  <td class="px-2 py-3.5 text-xs {song.isPublic ? 'text-[var(--text-secondary)]' : 'text-[var(--text-muted)]'}">
                    {song.isPublic ? '公开' : '隐藏'}
                  </td>
                  <td class="px-2 py-3.5 text-right">
                    <button
                      type="button"
                      class="btn btn-ghost btn-icon"
                      onclick={() => openEditSong(song)}
                      aria-label="编辑 {song.title}"
                    >
                      <Icon name="edit" size={14} />
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        <Pagination current={safePage} total={totalPages} onChange={(p) => (currentPage = p)} />
      {/if}
    </section>

  <!-- TAB 2: WISHLIST INBOX -->
  {:else if activeTab === 'requests'}
    <section class="mt-6">
      <RequestInbox requests={data.dashboard.requests} songs={data.dashboard.songs} />
    </section>
  {/if}

  <!-- TAB 3: SITE SETTINGS (Kept mounted while switching tabs so unsaved drafts are never lost) -->
  <section class="mt-6" class:hidden={activeTab !== 'settings'}>
    <SiteSettingsPanel
      settings={data.dashboard.settings}
      totalCount={data.dashboard.stats.publicSongs}
      learningCount={data.dashboard.stats.learningSongs}
      previewSongs={previewPublicSongs}
      bind:dirty={settingsDirty}
    />
  </section>
</div>

<SongEditor bind:open={editorOpen} openSeed={editorSeed} song={editingSong} />
<ImportModal bind:open={importOpen} {existingSongKeys} />

<ConfirmDialog
  bind:open={confirmBulkDeleteOpen}
  title="确认删除已选的 {selectedIds.size} 首曲目？"
  description="删除后无法恢复。"
  confirmLabel="确认删除"
  danger
  onConfirm={() => bulkDeleteFormEl?.requestSubmit()}
/>
