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
  import Mark from '../lib/components/Mark.svelte';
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

<svelte:head><title>{data.site?.name ?? 'songlist-qk'}</title></svelte:head>
<main class="grow">
  <section class="hero">
    <div class="wrap">
      <div>
        {#if data.site?.announcement}<p class="text-accent mb-3">●&emsp;{data.site.announcement}</p>{/if}
        <h1>{data.site?.title ?? '你的第一份歌单'}</h1>
        <p class="text-secondary mt-4">
          {data.site
            ? data.site.description || '这里会收录可以点唱的歌曲。'
            : '先为歌单取个名字，设置管理密码。'}
        </p>
        {#if catalog?.count}
          <p class="text-secondary mt-5 text-sm">
            <span class="font-mono">{catalog.count}</span> 首曲目{#if learning}&emsp;·&emsp;<span
                class="font-mono"
              >
                {learning}
              </span> 首学习中{/if}
          </p>
        {/if}
        <div class="flex items-center flex-wrap gap-x-6">
          {#if data.site?.link && /^https?:\/\//i.test(data.site.link)}
            <a
              class="primary mt-6"
              target="_blank"
              rel="external noopener noreferrer"
              href={data.site.link}
            >
              {data.site.linkText || '前往直播间'} ↗
            </a>
          {/if}
          {#if data.site?.wishes}<button class="text-accent mt-6 min-h-11" onclick={() => openWish()}>
              写下愿望 <span aria-hidden="true">↗</span>
            </button>{/if}
        </div>
        {#if !data.site}<a class="primary mt-7" data-sveltekit-reload href={resolve('/admin')}>
            初始化歌单 <span aria-hidden="true">→</span>
          </a>{/if}
      </div>
      <div class="symbol">
        {#if data.site?.avatar}<img
            src={'/avatar/' + data.site.avatar}
            width="192"
            height="192"
            alt={data.site.name + '头像'}
          />{:else}<Mark />{/if}
      </div>
    </div>
  </section>
  {#if catalog?.count}
    <section class="wrap pt-5 pb-14" aria-label="曲库">
      {#if failed}
        <div class="empty">
          <h2>曲库暂时无法加载</h2>
          <p class="text-muted mt-3">歌单可能已更新，请刷新后重试。</p>
          <button class="outline mt-5" onclick={() => location.reload()}>刷新歌单</button>
        </div>
      {:else if songs.length}
        <Audience
          {songs}
          wish={data.site?.wishes ? openWish : undefined}
          template={data.site?.template || '点歌 {歌名}'}
        />
      {:else}<p class="empty text-secondary" role="status">正在加载曲库…</p>{/if}
    </section>
  {:else}
    <section class="wrap empty">
      <p class="text-accent font-mono text-sm mb-5" aria-hidden="true">—&emsp;00&emsp;—</p>
      <h2>{data.site ? '还没有收录歌曲' : '歌单尚未开放'}</h2>
      <p class="text-muted mt-2">
        {data.site ? '歌单更新后，曲目将在这里显示。' : '如果你来点歌，请稍后再来。'}
      </p>
    </section>
  {/if}
  {#if data.site?.wishes}
    <section
      class="wrap flex justify-center items-center flex-wrap gap-x-6 gap-y-3 py-10 border-t border-hairline"
    >
      <h2>还没找到想听的那一首？</h2>
      <button class="outline" onclick={() => openWish()}>写下愿望</button>
    </section>
    <WishForm bind:this={wishes} />
  {/if}
</main>

<style>
  .hero {
    background:
      var(--pattern, none) right center / cover no-repeat,
      var(--bg-hero);
    border-bottom: 1px solid var(--border-hairline);
  }
  .hero .wrap {
    display: grid;
    grid-template-columns: 1fr 32%;
    gap: 20px;
    align-items: center;
    padding-block: clamp(40px, 4vw, 56px);
    overflow-wrap: anywhere;
  }
  .symbol img {
    width: min(192px, 100%);
    aspect-ratio: 1;
    object-fit: cover;
    margin: auto;
    border-radius: 50%;
    border: 6px solid var(--bg-surface);
    box-shadow: 0 0 0 1px var(--border-hairline);
  }
  .empty {
    text-align: center;
    padding-block: clamp(70px, 12vh, 150px);
  }
  @media (max-width: 767px) {
    .hero .wrap {
      grid-template-columns: minmax(0, 1fr) 21%;
      gap: 8px;
    }
    .symbol {
      align-self: start;
      padding-top: 4px;
    }
  }
</style>
