<script lang="ts">
  import { resolve } from '$app/paths';
  import Mark from '../lib/components/Mark.svelte';
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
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
        {#if !data.site}<a class="primary mt-7" data-sveltekit-reload href={resolve('/admin')}>
            初始化歌单 <span aria-hidden="true">→</span>
          </a>{/if}
      </div>
      <div class="symbol"><Mark /></div>
    </div>
  </section>
  <section class="wrap empty">
    <p class="text-accent font-mono text-sm mb-5" aria-hidden="true">—&emsp;00&emsp;—</p>
    <h2>{data.site ? '还没有收录歌曲' : '歌单尚未开放'}</h2>
    <p class="text-muted mt-2">
      {data.site ? '歌单更新后，曲目将在这里显示。' : '如果你来点歌，请稍后再来。'}
    </p>
  </section>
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
    padding-block: clamp(44px, 6vw, 76px);
    overflow-wrap: anywhere;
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
