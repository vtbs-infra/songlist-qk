<script lang="ts">
  import { deriveCredential } from '#lib/domain/password';
  import Mark from '../../lib/components/Mark.svelte';
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  let busy = $state(false);
  let message = $state('');
  let password: HTMLInputElement;
  let confirm = $state<HTMLInputElement>();
  let credential: HTMLInputElement;

  async function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    const node = event.currentTarget;
    if (busy) return;
    if (confirm && password.value !== confirm.value) {
      message = '两次输入的密码不一致';
      confirm.focus();
      return;
    }
    if (data.setup && password.value.trim().length < 12) {
      message = '密码至少需要 12 个字符，首尾空格不计入长度';
      password.focus();
      return;
    }
    busy = true;
    message = '';
    try {
      credential.value = await deriveCredential(password.value, data.salt);
      password.value = '';
      if (confirm) confirm.value = '';
      node.submit();
    } catch {
      busy = false;
      message = '无法验证密码，请通过 HTTPS 使用支持 Web Crypto 的浏览器。';
    }
  }
</script>

<svelte:head>
  <title>{data.setup ? '初始化歌单' : '进入管理后台'} · {data.site?.name || 'songlist-qk'}</title>
  <meta name="robots" content="noindex" />
</svelte:head>
<main class="grow grid place-items-center px-5 py-12">
  <section>
    <Mark small />
    <h1>{data.setup ? (data.site ? '重设管理密码' : '初始化歌单') : '进入管理后台'}</h1>
    <p class="text-secondary mt-3">
      {data.setup ? '请妥善保管密码，今后管理歌单时需要使用。' : '仅限管理员。请使用设置的密码登录。'}
    </p>
    <noscript>请启用 JavaScript 后再登录。</noscript>
    <form method="POST" onsubmit={submit} class="grid gap-5 mt-8">
      <input type="hidden" name="action" value={data.setup ? 'setup' : 'login'} />
      <input type="hidden" name="salt" value={data.salt} />
      <input type="hidden" name="credential" bind:this={credential} />
      {#if data.setup}
        <label>
          站名<input
            name="name"
            value={data.site?.name || ''}
            readonly={!!data.site}
            maxlength="256"
            required
            placeholder="给歌单取个名字"
            autocomplete="organization"
          />
        </label>
      {/if}
      <label>
        管理员密码
        <input
          type="password"
          bind:this={password}
          required
          minlength={data.setup ? 12 : 1}
          maxlength="256"
          placeholder={data.setup ? '至少 12 个字符' : '输入管理密码'}
          autocomplete={data.setup ? 'new-password' : 'current-password'}
        />
      </label>
      {#if data.setup}
        <label>
          确认密码<input
            type="password"
            bind:this={confirm}
            required
            maxlength="256"
            placeholder="再输入一次"
            autocomplete="new-password"
          />
        </label>
      {/if}
      {#if message || form?.message}<p role="alert">{message || form?.message}</p>{/if}
      <button class="primary mt-1" disabled={busy}>
        {busy ? '正在验证…' : data.setup ? '完成设置' : '登录'}
      </button>
    </form>
  </section>
</main>

<style>
  section {
    width: min(100%, 420px);
    padding-block: 36px;
    border-block: 1px solid var(--border-hairline);
  }
  h1 {
    font-size: 30px;
    margin-top: 18px;
  }
</style>
