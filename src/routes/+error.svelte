<script lang="ts">
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
</script>

<svelte:head><title>{page.status} · songlist-qk</title></svelte:head>
<main class="page-width grow py-24">
  <p class="text-accent font-mono">{page.status}</p>
  <h1 class="mt-4">{page.status === 404 ? '找不到这个页面' : '暂时无法打开页面'}</h1>
  <a class="btn-secondary mt-8" data-sveltekit-reload href={resolve('/')}>返回歌单</a>
</main>
