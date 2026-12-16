<script lang="ts">
  import { deriveCredential } from '#lib/domain/password';
  import Mark from '../../lib/components/Mark.svelte';
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  let busy = $state(false);
  let message = $state('');
  let password: HTMLInputElement;
  let confirm = $state<HTMLInputElement>();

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
      const body = new FormData(node);
      body.set('credential', await deriveCredential(password.value, data.salt));
      password.value = '';
      if (confirm) confirm.value = '';
      const response = await fetch('/api/admin/auth', { method: 'POST', body });
      if (response.status === 204) {
        location.replace(data.setup && !data.site ? '/admin/dashboard?welcome=1' : '/admin/dashboard');
        return;
      }
      message = ((await response.json()) as { message?: string }).message || '登录失败，请刷新后重试。';
      busy = false;
    } catch {
      busy = false;
      message = '无法完成验证，请检查网络和浏览器是否支持 HTTPS 与 Web Crypto。';
    }
  }
</script>

<svelte:head>
  <title>{data.setup ? '初始化歌单' : '进入管理后台'} · {data.site?.name || 'songlist-qk'}</title>
  <meta name="robots" content="noindex" />
</svelte:head>
<main class="grow grid place-items-center px-5 py-14">
  <section>
    <Mark small />
    {#if data.setup && !data.site}<span class="font-mono text-accent text-xs mt-4 block">
        01 / 03
      </span>{/if}
    <h1>{data.setup ? (data.site ? '重设管理密码' : '初始化歌单') : '进入管理后台'}</h1>
    <p class="text-secondary text-sm mt-1.5">
      {data.setup ? '请妥善保管密码，今后管理歌单时需要使用。' : '仅限管理员。请使用设置的密码登录。'}
    </p>
    <noscript>请启用 JavaScript 后再登录。</noscript>
    <form method="POST" onsubmit={submit} class="grid gap-6 mt-7">
      <input type="hidden" name="action" value={data.setup ? 'setup' : 'login'} />
      <input type="hidden" name="salt" value={data.salt} />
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
      {#if message}<p role="alert">{message}</p>{/if}
      <button class="btn-primary mt-1" disabled={busy}>
        {busy ? '正在验证…' : data.setup ? (data.site ? '重设密码' : '下一步 · 选择样式') : '登录'}
      </button>
    </form>
  </section>
</main>

<style>
  section {
    width: min(100%, 380px);
    padding-block: 40px;
    border-block: 1px solid var(--border-hairline);
  }
  h1 {
    margin-top: 20px;
    font-size: 24px;
    font-weight: 500;
  }
  input {
    padding-inline: 0;
    border-width: 0 0 1px;
    border-color: var(--border-hairline);
    border-radius: 0;
    background-color: transparent;
    min-height: 44px;
  }
  input:focus {
    outline: none;
  }
  input[readonly] {
    color: var(--text-secondary);
  }
</style>
