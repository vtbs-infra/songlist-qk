<script lang="ts">
  import { languageName, type Song } from '#lib/domain/catalog';
  let { song }: { song: Song } = $props();
</script>

<div>
  <strong>{song.title}</strong>
  {#if song.version}<span class="version">{song.version}</span>{/if}
  <p class="md:hidden text-secondary text-sm">{song.artist || '佚名'} · {languageName(song.language)}</p>
  {#if song.tags.length}<p class="text-muted text-sm">{song.tags.join(' · ')}</p>{/if}
</div>

<style>
  div {
    overflow-wrap: anywhere;
  }
  strong {
    font-size: 17px;
    color: var(--text-primary);
    font-weight: 600;
  }
  .version {
    font-size: 13px;
    border-left: 1px solid var(--border-input);
    padding-left: 8px;
    margin-left: 8px;
    color: var(--text-muted);
  }
  p {
    margin-top: 3px;
  }
  @media (max-width: 767px) {
    strong {
      font-size: 16px;
    }
  }
</style>
