<script lang="ts">
  import Icon from './Icon.svelte';
  import { tick } from 'svelte';
  import { languages, languageNames } from '#lib/domain/options';
  import { cleanWish } from '#lib/domain/wishes';

  let dialog: HTMLDialogElement;
  let form = $state<HTMLFormElement>();
  let title = $state<HTMLInputElement>();
  let busy = $state(false);
  let sent = $state(false);
  let problem = $state('');
  export async function open(name = '') {
    sent = false;
    problem = '';
    await tick();
    if (!form || !title) return;
    form.reset();
    title.value = name.trim();
    dialog.showModal();
    dialog.scrollTop = 0;
    title.focus();
  }
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = '';
    try {
      const wish = cleanWish(Object.fromEntries(new FormData(form)));
      const response = await fetch('/api/wishes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(wish)
      });
      if (response.status !== 204) {
        const data = (await response.json().catch(() => null)) as { message?: string } | null;
        problem = data?.message || '暂时无法送出，请稍后再试';
        return;
      }
      sent = true;
      await tick();
      dialog.scrollTop = 0;
    } catch (e) {
      problem = e instanceof TypeError ? '网络连接中断，暂时无法确认是否送达' : (e as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

<dialog
  class="modal"
  bind:this={dialog}
  aria-labelledby="wish-title"
  oncancel={(e) => {
    if (busy) e.preventDefault();
  }}
>
  <div class="modal-head">
    <div>
      <h2 id="wish-title">{sent ? '愿望已送出' : '想听哪一首？'}</h2>
      <p>{sent ? '谢谢你的推荐，主播会在后台看到。' : '可以匿名，写下你期待的歌。'}</p>
    </div>
    <button
      type="button"
      class="icon-btn"
      aria-label="关闭愿望单"
      disabled={busy}
      onclick={() => dialog.close()}
    >
      <Icon name="close" size={16} />
    </button>
  </div>
  {#if sent}
    <div class="flex justify-end">
      <button class="primary" onclick={() => dialog.close()}>回到歌单</button>
    </div>
  {:else}
    <form bind:this={form} onsubmit={submit}>
      <fieldset class="grid gap-4 min-w-0" disabled={busy}>
        <label>
          歌名<input name="title" bind:this={title} required maxlength="256" placeholder="例如：小半" />
        </label>
        <label>原唱（可选）<input name="artist" maxlength="256" placeholder="例如：陈粒" /></label>
        <label>
          语种（可选）<select name="language">
            <option value="">不确定</option>
            {#each languages as code, i (code)}<option value={code}>{languageNames[i]}</option>{/each}
          </select>
        </label>
        <label>
          留言（可选）<textarea
            name="message"
            maxlength="300"
            rows="2"
            placeholder="写一句想听的理由，或留给主播的话。"></textarea>
        </label>
        <label>昵称（留空即匿名）<input name="nickname" maxlength="40" placeholder="你的名字" /></label>
      </fieldset>
      {#if problem}<p class="mt-4" role="alert">{problem}</p>{/if}
      <div class="mt-6 flex items-center justify-between gap-3">
        <span class="text-muted text-xs">昵称和留言仅主播可见</span>
        <button class="primary shrink-0" disabled={busy}>{busy ? '正在送出…' : '送出愿望'}</button>
      </div>
    </form>
  {/if}
</dialog>

<style>
  input,
  select,
  textarea {
    min-width: 0;
    border: 0;
    border-bottom: 1px solid var(--border-input);
    border-radius: 0;
    padding-inline: 0;
    background-color: transparent;
  }
  select {
    background-position: right 0 center;
  }
  input:focus,
  select:focus,
  textarea:focus {
    outline: none;
  }
  textarea {
    min-height: 64px;
  }
  label {
    min-width: 0;
  }
</style>
