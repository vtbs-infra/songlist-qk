<script lang="ts">
  import { resolve } from '$app/paths';
  import { onMount, tick } from 'svelte';
  import { download, type Song } from '#lib/domain/catalog';
  import Audience from '../lib/components/Audience.svelte';
  import WishForm from '../lib/components/WishForm.svelte';
  let wishes = $state<WishForm>();
  function openWish(name = '') {
    void wishes?.open(name);
  }
  import Hero from '../lib/components/Hero.svelte';
  import Icon from '../lib/components/Icon.svelte';
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  let songs = $state.raw<Song[]>([]);
  let failed = $state(false);
  const catalog = $derived(data.site?.catalog);
  const learning = $derived(songs.filter((s) => s.status === 'learning').length);
  onMount(async () => {
    const prefetched = window.__songlist_parts;
    delete window.__songlist_parts;
    if (!catalog?.count) return;
    try {
      songs = await download(catalog, (input, init) => {
        const index =
          input === '/s/' + catalog.revision ? 0 : input === '/s/' + catalog.revision + '/1' ? 1 : -1;
        return prefetched?.[index] ?? fetch(input, init);
      });
    } catch {
      failed = true;
      return;
    }
    await tick();
    performance.mark('songlist-searchable');
  });
</script>

{#snippet setup()}
  <a class="btn-primary" data-sveltekit-reload href={resolve('/admin')}>
    初始化歌单<Icon name="chevron-right" size={14} />
  </a>
{/snippet}

<svelte:head><title>{data.site?.name ?? 'songlist-qk'}</title></svelte:head>
<main class="grow">
  <Hero
    name={data.site?.name ?? ''}
    title={data.site?.title ?? '你的第一份歌单'}
    announcement={data.site?.announcement}
    description={data.site
      ? data.site.description || '这里会收录可以点唱的歌曲。'
      : '先为歌单取个名字，设置管理密码。'}
    link={data.site?.link}
    linkText={data.site?.linkText}
    avatar={data.site?.avatar ? '/avatar/' + data.site.avatar : ''}
    count={catalog?.count}
    {learning}
    wish={data.site?.wishes ? () => openWish() : undefined}
    extra={data.site ? undefined : setup}
  />
  {#if catalog?.count}
    <section class="page-width pb-16" aria-label="曲库">
      {#if failed}
        <div class="empty">
          <h2>曲库暂时无法加载</h2>
          <p class="text-secondary text-sm mt-2">歌单可能已更新，请刷新后重试。</p>
          <button class="btn-secondary btn-sm mt-6" onclick={() => location.reload()}>刷新歌单</button>
        </div>
      {:else if songs.length}
        <Audience
          {songs}
          wish={data.site?.wishes ? openWish : undefined}
          template={data.site?.template || '点歌 {歌名}'}
        />
      {:else}<p class="empty text-secondary text-sm" role="status">正在加载曲库…</p>{/if}
    </section>
  {:else}
    <section class="page-width empty">
      <p class="text-accent font-mono text-xs mb-4" aria-hidden="true">—&emsp;00&emsp;—</p>
      <h2>{data.site ? '还没有收录歌曲' : '歌单尚未开放'}</h2>
      <p class="text-secondary text-sm mt-2">
        {data.site ? '歌单更新后，曲目将在这里显示。' : '如果你来点歌，请稍后再来。'}
      </p>
    </section>
  {/if}
  {#if data.site?.wishes}
    <section class="invite">
      <div class="page-width flex flex-col sm:flex-row items-start sm:items-end justify-between gap-5">
        <div>
          <h2>还没找到想听的那一首？</h2>
          <p class="text-secondary text-sm mt-2">可以匿名写下歌名和留言，留给主播慢慢看。</p>
        </div>
        <button class="btn-link shrink-0" onclick={() => openWish()}>写下愿望</button>
      </div>
    </section>
    <WishForm bind:this={wishes} />
  {/if}
</main>

<style>
  .empty {
    text-align: center;
    padding-block: clamp(70px, 12vh, 150px);
  }
  .empty h2 {
    font-size: 20px;
  }
  .invite {
    padding-block: 56px;
    border-top: 1px solid var(--border-hairline);
  }
  @media (min-width: 640px) {
    .invite h2 {
      font-size: 30px;
      line-height: 1.25;
    }
  }
</style>
