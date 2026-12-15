<script lang="ts">
  import { languageName, type Song } from '#lib/domain/catalog';
  let { song }: { song: Song } = $props();
</script>

<div>
  <strong>{song.title}</strong>
  {#if song.version}<span class="version">{song.version}</span>{/if}
  <p class="md:hidden artist">{song.artist || '佚名'} · {languageName(song.language)}</p>
  {#if song.tags.length}<p class="tags">{song.tags.join(' · ')}</p>{/if}
</div>

<style>
  div {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  strong {
    font-size: 16px;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-primary);
  }
  .version {
    margin-left: 8px;
    padding-left: 8px;
    border-left: 1px solid var(--border-hairline);
    font-size: 12px;
    color: var(--text-muted);
  }
  .artist {
    margin-top: 2px;
    font-size: 14px;
    line-height: 1.45;
    color: var(--text-secondary);
  }
  .tags {
    margin-top: 2px;
    font-size: 12px;
    line-height: 1.35;
    color: var(--text-muted);
  }
</style>
