<script lang="ts">
  import { enhance } from '$app/forms';
  import FermataMark from '$lib/components/identity/FermataMark.svelte';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form?: ActionData } = $props();
  let pending = $state(false);
</script>

<svelte:head>
  <title>管理登录 · {data.settings.siteName}</title>
</svelte:head>

<div class="container-pub flex min-h-[70vh] items-center justify-center py-14">
  <section class="w-full max-w-[380px] border-t border-b border-[var(--border-hairline)] py-10">
    <div class="flex flex-col items-start">
      <FermataMark variant="nav" />
      <h1 class="font-display mt-5 text-2xl font-medium text-[var(--text-primary)]">进入管理后台</h1>
      <p class="mt-1.5 text-sm text-[var(--text-secondary)]">管理曲库、导入歌单、处理愿望与页面设置。</p>
    </div>

    {#if !data.hasPasswordConfigured}
      <div class="alert alert-danger mt-6">
        尚未检测到 <code class="font-mono-num">ADMIN_PASSWORD</code> 环境变量。请在 Cloudflare Pages 环境变量或本地
        <code class="font-mono-num">.dev.vars</code> 中配置后重试。
      </div>
    {:else if form?.error}
      <div class="alert alert-danger mt-6">{form.error}</div>
    {/if}

    <form
      method="POST"
      class="mt-7 space-y-6"
      use:enhance={() => {
        pending = true;
        return async ({ update }) => {
          pending = false;
          await update();
        };
      }}
    >
      <label class="field">
        <span class="field-label">管理员密码</span>
        <input
          name="password"
          type="password"
          required
          autocomplete="current-password"
          class="input-underline"
          placeholder="输入 ADMIN_PASSWORD"
        />
      </label>

      <button type="submit" class="btn btn-primary w-full" disabled={pending} data-loading={pending}>
        登录
      </button>
    </form>
  </section>
</div>
