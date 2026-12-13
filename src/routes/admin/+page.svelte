<script lang="ts">
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
</script>

<svelte:head><title>数据库验证 · Songlist</title></svelte:head>
<main>
  <h1>数据库验证</h1>
  {#if data.configured}
    <form method="POST">
      <label
        >管理员密码 <input name="password" type="password" required autocomplete="current-password" /></label
      >
      <button>验证密码并应用待执行的迁移</button>
    </form>
  {:else}
    <p>
      站点尚未启用。请由部署者在 Cloudflare 的 Worker 设置中添加 ADMIN_PASSWORD 类型为 Secret
      的变量，然后刷新。
    </p>
  {/if}
  {#if form?.message}<p role="status">{form.message}</p>{/if}
  <a href="/admin/bench">性能测试</a>
  <a href="/">返回首页</a>
</main>
