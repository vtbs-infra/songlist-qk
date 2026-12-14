<script lang="ts">
  import Hero from '$lib/components/public/Hero.svelte';
  import SongCatalog from '$lib/components/public/SongCatalog.svelte';
  import WishlistForm from '$lib/components/public/WishlistForm.svelte';
  import Dialog from '$lib/components/ui/Dialog.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  let wishlistOpen = $state(false);
  let wishlistOpenSeed = $state(0);
  let prefillTitle = $state('');

  const learningCount = $derived(data.catalog.songs.filter((s) => s.status === 'learning').length);

  const openWishlist = (keyword = '') => {
    prefillTitle = keyword;
    wishlistOpenSeed += 1;
    wishlistOpen = true;
  };
</script>

<svelte:head>
  <title>{data.catalog.settings.heroTitle} · {data.catalog.settings.siteName}</title>
</svelte:head>

<Hero
  settings={data.catalog.settings}
  totalCount={data.catalog.songs.length}
  {learningCount}
  onOpenWishlist={() => openWishlist()}
/>

<SongCatalog
  songs={data.catalog.songs}
  tags={data.catalog.tags}
  copyPrefix={data.catalog.settings.copyPrefix}
  onWishQuery={(kw) => openWishlist(kw)}
/>

<!-- Quiet editorial invitation at the end of the repertoire -->
<section class="border-t border-[var(--border-hairline)] py-14">
  <div class="container-pub flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-end">
    <div>
      <h2 class="font-display text-2xl font-medium text-[var(--text-primary)] sm:text-[30px] sm:leading-tight">
        还没找到想听的那一首？
      </h2>
      <p class="mt-2 text-sm text-[var(--text-secondary)]">可以匿名写下歌名和留言，留给主播慢慢看。</p>
    </div>

    <button type="button" class="btn-link shrink-0" onclick={() => openWishlist()}>写下愿望</button>
  </div>
</section>

<Dialog
  bind:open={wishlistOpen}
  title="想听哪一首？"
  description="可以匿名，写下你期待的歌。"
>
  {#key wishlistOpenSeed}
    <WishlistForm {prefillTitle} onDone={() => (wishlistOpen = false)} />
  {/key}
</Dialog>
