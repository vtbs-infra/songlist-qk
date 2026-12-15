<script lang="ts">
  import { onMount } from 'svelte';
  import { latestTag, compareTags } from '#lib/domain/releases';
  import Confirm from '../../../lib/components/Confirm.svelte';
  import AutoUpdate from '../../../lib/components/AutoUpdate.svelte';
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  let latest = $state('检查中…');
  let outdated = $state(false);
  onMount(() => {
    latestTag(fetch)
      .then((tag) => {
        latest = tag || '暂无正式版本';
        outdated = !!tag && !data.version.includes('-') && compareTags(tag, 'v' + data.version) > 0;
      })
      .catch(() => (latest = '暂时无法检查'));
  });
</script>

<svelte:head>
  <title>站点管理 · {data.site?.name}</title><meta name="robots" content="noindex" />
</svelte:head>
<main class="wrap grow py-12">
  <div class="flex justify-between items-center gap-4 mb-9">
    <h1>站点管理</h1>
    <form method="POST" action="/api/admin/logout"><button class="outline">退出</button></form>
  </div>
  <section class="card">
    <h2>{data.site?.name}</h2>
    {#if data.pending}
      <p role="alert" class="mt-3">数据库需要升级，请退出后重新登录。升级完成前，公开页面保持只读。</p>
    {:else}
      <p class="text-secondary mt-3">歌单已初始化。当前版本提供站点与登录管理。</p>
    {/if}
    <p class="text-muted mt-6 text-sm">
      当前版本 <span class="font-mono">{data.version}</span>&emsp;数据库版本
      <span class="font-mono">{data.schema}</span>
    </p>
    <p class="text-muted text-sm">上游最新版本 {latest}</p>
    {#if outdated}
      <p class="text-accent mt-3">
        有新版本可用。{data.updateFile
          ? '请检查 GitHub Actions 的「自动更新歌单」任务和 Cloudflare 部署记录。'
          : '可以在下方开启自动更新。'}
      </p>
    {/if}
  </section>
  <AutoUpdate file={data.updateFile} development={data.version.includes('-')} />
  <section class="card mt-6 flex flex-wrap items-center justify-between gap-5">
    <div>
      <h2>登录设备</h2>
      <p class="text-secondary mt-2">在其他设备上登录过？可一次结束所有会话。</p>
    </div>
    <Confirm
      action="/api/admin/logout?all=1"
      label="退出所有设备"
      description="包括当前浏览器在内，所有设备都需要重新登录。"
    />
  </section>
</main>
