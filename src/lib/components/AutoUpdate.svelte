<script lang="ts">
  import Icon from './Icon.svelte';
  import Card from './Card.svelte';
  import CardHead from './CardHead.svelte';
  import { caller, callerPath, updateLinks } from '../domain/updates';
  import { upstream } from '../domain/releases';

  let { file, development }: { file: string; development: boolean } = $props();
  let open = $state(false);
  let input = $state('');
  let copyResult = $state('');
  const links = $derived(updateLinks(input));

  async function copy() {
    try {
      await navigator.clipboard.writeText(caller);
      copyResult = '已复制，请粘贴到 GitHub 文件编辑器。';
    } catch {
      copyResult = '无法访问剪贴板，请手动选择并复制下方内容。';
    }
  }
</script>

{#snippet detected()}构建时已检测到 <code>{file}</code>。请在 GitHub Actions 确认运行结果。{/snippet}

<Card class="mt-6" labelledby="update-heading">
  <div class="flex flex-wrap items-center justify-between gap-4">
    <CardHead
      id="update-heading"
      title="自动更新"
      note={file ? detected : '每天检查稳定版本，自动更新歌单程序。也可以稍后在这里开启。'}
    />
    <button
      class={file || open ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
      type="button"
      aria-expanded={open}
      aria-controls="update-guide"
      onclick={() => (open = !open)}
    >
      {open ? (file ? '收起' : '稍后设置') : file ? '查看更新说明' : '开启自动更新'}
    </button>
  </div>
  <div id="update-guide" hidden={!open} class="guide">
    {#if file}
      <p>
        在部署仓库的 Actions 中打开「自动更新歌单」，可以手动运行或停用。公开仓库连续 60
        天无活动时，可能需要重新启用。
      </p>
      <p>同步成功后，打开 Cloudflare 查看构建结果，再刷新本页核对当前版本。</p>
    {:else}
      {#if development}
        <p class="text-accent">这是开发版，仅供预览。请等正式版本发布后再配置。</p>
      {/if}
      <p>
        开启后，<a
          href={'https://github.com/' + upstream + '/blob/main/.github/workflows/sync.yml'}
          target="_blank"
          rel="external noreferrer"
        >
          {upstream}
        </a> 的更新流程可以写入你的部署仓库并触发发布。只在信任该上游时开启，随时可在 GitHub Actions 停用。
      </p>
      <label for="deployment-repo">部署时创建的 GitHub 仓库</label>
      <input
        id="deployment-repo"
        type="text"
        autocomplete="off"
        spellcheck="false"
        autocapitalize="none"
        placeholder="https://github.com/你的账号/仓库名"
        bind:value={input}
        maxlength="180"
        aria-invalid={!!input.trim() && !links}
        aria-describedby="repo-help"
      />
      <p id="repo-help" class="text-sm text-muted">
        {#if input.trim() && !links}
          请填写自己的仓库地址或「账号/仓库名」，不要填写上游仓库、站点网址或令牌。
        {:else}
          只需仓库地址，无需密码或令牌。请确认默认分支为 main。
        {/if}
      </p>
      {#if links}
        <a class="btn-primary btn-sm" href={links.prefilled} target="_blank" rel="external noreferrer">
          在 GitHub 创建更新文件<Icon name="arrow-up-right" size={14} />
        </a>
        <p>
          确认仓库为 <strong>{links.repo}</strong>，文件路径为 <code>{callerPath}</code>。检查内容后点击
          Commit changes，提交到 main。
        </p>
        <p>
          提交后会立即同步一次。到 <a href={links.actions} target="_blank" rel="external noreferrer">
            Actions ↗
          </a> 查看「自动更新歌单」，成功后再检查 Cloudflare 的部署结果。
        </p>
      {/if}
      <details>
        <summary>没有自动填入？手动复制更新文件</summary>
        <p>
          在部署仓库的 main 分支新建 <code>
            {callerPath}
          </code>，粘贴下方全部内容并提交。已有更新任务时，请先核对原文件，避免重复运行。
        </p>
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" class="btn-secondary btn-sm" onclick={copy}>
            <Icon name="copy" size={14} />复制文件内容
          </button>
          {#if links}<a href={links.file} target="_blank" rel="external noreferrer">
              打开空白文件 ↗
            </a>{/if}
        </div>
        <p aria-live="polite" class="text-sm">{copyResult}</p>
        <textarea
          class="font-mono"
          aria-label="更新工作流文件内容"
          readonly
          rows="12"
          wrap="off"
          value={caller}></textarea>
      </details>
    {/if}
  </div>
</Card>

<style>
  .guide {
    font-size: 14px;
    margin-top: 1.25rem;
    border-top: 1px solid var(--border-hairline);
    padding-top: 1.25rem;
    overflow-wrap: anywhere;
  }
  .guide > :not(:first-child),
  details > :not(:first-child) {
    margin-top: 0.85rem;
  }
  .guide input,
  .guide #repo-help {
    margin-top: 0.4rem;
  }
  .guide a:not(.btn-primary) {
    text-decoration: underline;
    text-underline-offset: 3px;
    color: var(--accent);
  }
  summary {
    cursor: pointer;
    font-weight: 500;
  }
  textarea {
    width: 100%;
    padding: 1rem;
    background: var(--bg-subtle);
    overflow-x: auto;
    border-radius: var(--control);
    font-size: 0.85rem;
  }
</style>
