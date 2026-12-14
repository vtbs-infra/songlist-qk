<script lang="ts">
  import { enhance } from '$app/forms';
  import { SONG_LANGUAGES } from '$lib/types';

  export interface WishlistActionResult {
    kind?: 'submitted' | 'error';
    error?: string;
    songTitle?: string;
    values?: {
      songTitle: string;
      artist: string;
      language: string;
      message: string;
      requesterName: string;
    };
  }

  let {
    prefillTitle = '',
    onDone
  }: {
    prefillTitle?: string;
    onDone: () => void;
  } = $props();

  let pending = $state(false);
  let submittedTitle = $state('');
  let errorMsg = $state('');

  let songTitle = $state('');
  let artist = $state('');
  let language = $state('中文');
  let message = $state('');
  let requesterName = $state('');

  $effect(() => {
    songTitle = prefillTitle;
  });

  const resetForAnother = () => {
    submittedTitle = '';
    errorMsg = '';
    songTitle = '';
    artist = '';
    language = '中文';
    message = '';
    requesterName = '';
  };
</script>

{#if submittedTitle}
  <div class="reveal py-4">
    <p class="font-display text-xl font-medium text-[var(--text-primary)]">愿望已送达</p>
    <p class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
      《{submittedTitle}》已加入主播的愿望单。
    </p>

    <div class="mt-7 flex items-center justify-end gap-4">
      <button type="button" class="btn-link text-xs" onclick={resetForAnother}>再写一首</button>
      <button type="button" class="btn btn-primary btn-sm" onclick={onDone}>完成</button>
    </div>
  </div>
{:else}
  {#if errorMsg}
    <div class="alert alert-danger mb-5">{errorMsg}</div>
  {/if}

  <form
    method="POST"
    action="?/submitRequest"
    class="space-y-5"
    use:enhance={() => {
      pending = true;
      errorMsg = '';
      return async ({ result }) => {
        pending = false;
        if (result.type === 'success') {
          const data = result.data as WishlistActionResult | undefined;
          submittedTitle = data?.songTitle ?? songTitle.trim();
        } else if (result.type === 'failure') {
          const data = result.data as WishlistActionResult | undefined;
          errorMsg = data?.error ?? '提交失败，请稍后重试。';
        } else {
          errorMsg = '网络异常，请稍后重试。';
        }
      };
    }}
  >
    <label class="field">
      <span class="field-label">歌名</span>
      <input
        name="songTitle"
        bind:value={songTitle}
        required
        maxlength="120"
        class="input-underline"
        placeholder="例如：小半"
      />
    </label>

    <div class="grid gap-5 sm:grid-cols-[1fr_120px]">
      <label class="field">
        <span class="field-label">原唱（可选）</span>
        <input
          name="artist"
          bind:value={artist}
          maxlength="120"
          class="input-underline"
          placeholder="例如：陈粒"
        />
      </label>

      <label class="field">
        <span class="field-label">语种</span>
        <select
          name="language"
          bind:value={language}
          class="select h-[44px] rounded-none border-0 border-b border-[var(--border-hairline)] bg-transparent pl-0"
        >
          {#each SONG_LANGUAGES as lang}
            <option value={lang}>{lang}</option>
          {/each}
        </select>
      </label>
    </div>

    <label class="field">
      <span class="field-label">留言（可选）</span>
      <textarea
        name="message"
        bind:value={message}
        maxlength="400"
        rows="2"
        class="textarea rounded-none border-0 border-b border-[var(--border-hairline)] bg-transparent px-0"
        placeholder="写一句想听的理由，或留给主播的话。"
      ></textarea>
    </label>

    <label class="field">
      <span class="field-label">昵称（留空即匿名）</span>
      <input
        name="requesterName"
        bind:value={requesterName}
        maxlength="40"
        class="input-underline"
        placeholder="你的名字"
      />
    </label>

    <div class="flex justify-end pt-2">
      <button type="submit" class="btn btn-primary" disabled={pending} data-loading={pending}>
        送出愿望
      </button>
    </div>
  </form>
{/if}
