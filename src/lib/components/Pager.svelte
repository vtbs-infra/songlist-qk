<script lang="ts">
  import { pageSize } from '#lib/domain/catalog';
  let { page, count, change }: { page: number; count: number; change: (page: number) => void } =
    $props();
  const pages = $derived(Math.ceil(count / pageSize));
</script>

{#if pages > 1}
  <nav aria-label="曲库分页" class="flex justify-center items-center gap-4 mt-7 text-sm">
    <button class="outline" disabled={page <= 1} onclick={() => change(page - 1)}>上一页</button>
    <span class="font-mono">{page} / {pages}</span>
    <button class="outline" disabled={page >= pages} onclick={() => change(page + 1)}>下一页</button>
  </nav>
{/if}
