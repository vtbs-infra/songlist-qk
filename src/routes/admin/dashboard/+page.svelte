<script lang="ts">
  import Inbox from '../../../lib/components/Inbox.svelte';
  import SettingsPanel from '../../../lib/components/SettingsPanel.svelte';
  import Transfer from '../../../lib/components/Transfer.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import { latestTag, compareTags } from '#lib/domain/releases';
  import Library from '../../../lib/components/Library.svelte';
  let library = $state<Library>();
  let available = $state(false);
  let total = $state(0);
  let tab = $state('library');
  let welcome = $state(false);
  let transfer = $state<Transfer>();
  import Confirm from '../../../lib/components/Confirm.svelte';
  import AutoUpdate from '../../../lib/components/AutoUpdate.svelte';
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  let pendingCount = $state<number>();
  let latest = $state('检查中…');
  let outdated = $state(false);
  function enterLibrary() {
    if (tab === 'start') {
      void goto(resolve('/admin/dashboard'), { state: page.state, shallow: true, replace: true });
    }
    tab = 'library';
  }
  onMount(() => {
    const params = page.url.searchParams;
    if (data.settings && (params.has('welcome') || params.has('start'))) {
      welcome = params.has('welcome');
      tab = welcome ? 'settings' : 'start';
    }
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
  <div class="flex flex-wrap justify-between items-center gap-3 mb-6">
    <h1 class="grow">
      {tab === 'settings'
        ? welcome
          ? '初始化歌单'
          : '页面设置'
        : tab === 'management'
          ? '自动更新与登录'
          : tab === 'start'
            ? '准备曲库'
            : tab === 'wishes'
              ? '愿望单'
              : '曲库管理'}
    </h1>
    {#if !data.pending && tab === 'library'}
      <button class="primary" disabled={!available} onclick={() => library?.open()}>＋ 添加曲目</button>
      <button class="outline" disabled={!available} onclick={() => transfer?.open()}>导入歌单</button>
      <button class="outline" disabled={!available} onclick={() => transfer?.open(true)}>
        导出 CSV
      </button>
    {/if}
    <form method="POST" action="/api/admin/logout"><button class="outline">退出</button></form>
  </div>
  {#if !data.pending}
    {#if !welcome && tab !== 'start'}
      <div class="flex flex-wrap gap-x-4 gap-y-1 md:gap-5 border-b border-hairline mb-6">
        <button class="tab" aria-pressed={tab === 'library'} onclick={() => (tab = 'library')}>
          曲库 <span class="font-mono text-sm">{total}</span>
        </button>
        <button class="tab" aria-pressed={tab === 'wishes'} onclick={() => (tab = 'wishes')}>
          愿望单 <span class="text-accent font-mono text-sm">{pendingCount ?? data.pendingWishes}</span>
        </button>
        <button class="tab" aria-pressed={tab === 'settings'} onclick={() => (tab = 'settings')}>
          页面设置
        </button>
        <button class="tab" aria-pressed={tab === 'management'} onclick={() => (tab = 'management')}>
          自动更新与登录
        </button>
      </div>
    {/if}
    {#if tab === 'start'}
      <section class="card">
        <span class="font-mono text-accent text-sm">03 / 03</span>
        <h2 class="mt-2">开始收录歌曲</h2>
        <p class="text-secondary mt-2">可以从表格粘贴、上传 CSV，或逐首添加。稍后也能在曲库中导入。</p>
        <div class="flex flex-wrap gap-4 mt-6">
          <button class="primary" disabled={!available} onclick={() => transfer?.open()}>
            导入歌单
          </button>
          <button class="outline" onclick={enterLibrary}>进入曲库</button>
        </div>
      </section>
      <AutoUpdate file={data.updateFile} development={data.version.includes('-')} />
    {/if}
    <div hidden={tab !== 'library'}><Library bind:this={library} bind:total bind:available /></div>
    {#if tab === 'wishes'}
      <Inbox
        enabled={!!data.settings?.wishes}
        settings={() => (tab = 'settings')}
        count={(n) => (pendingCount = n)}
        added={() => library?.reload()}
      />
    {/if}
    <Transfer
      bind:this={transfer}
      complete={() => {
        library?.reload();
        enterLibrary();
      }}
    />
    {#if data.settings}
      <div hidden={tab !== 'settings'}>
        <SettingsPanel
          initial={data.settings}
          {welcome}
          finish={() => location.replace('/admin/dashboard?start=1')}
        />
      </div>
    {/if}
  {/if}
  <div hidden={tab !== 'management' && !data.pending}>
    <section class="card">
      <h2>{data.site?.name}</h2>
      {#if data.pending}
        <p role="alert" class="mt-3">数据库需要升级，请退出后重新登录。升级完成前，公开页面保持只读。</p>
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
  </div>
</main>

<style>
  h1 {
    font-size: clamp(22px, 3vw, 34px);
  }
  @media (max-width: 550px) {
    .primary,
    .outline {
      padding: 8px 10px;
      font-size: 14px;
    }
  }
</style>
