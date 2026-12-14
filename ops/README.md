# 发布与同步

上游在 `next` 开发，正式发布时由维护者将 package.json、锁文件和同一提交上的稳定标签对应起来。例如包版本 1.0.0 对应 v1.0.0。发布标签应保持不变。开发版 0.1.0-dev 不启动同步。

## 部署者副本

[同步工作流](../.github/workflows/sync.yml) 在副本的默认分支上执行。main 推送、每天 03:23 UTC 的计划任务和 Actions 手动运行均可触发。在上游仓库跳过该任务。副本需要保留工作流文件、启用 Actions，并允许工作流写入默认分支。上游须公开可读。

**先检查副本中是否有 `.github/workflows/sync.yml`。** [M1 部署按钮实测](../docs/benchmarks/m1-deploy.md)中，首次生成的仓库缺少工作流。仅在演练时，可从与副本版本相符的可信源标签复制该文件，核对上游地址和写权限，原样提交到副本默认分支。无需复制 ci.yml。检查首次同步日志和基线文件后再发布下个演练标签。此操作会启用自动更新，可能触发 Cloudflare 构建。

1. 首次运行从本地版本号解析上游稳定标签和对应的完整 SHA。通过校验后自动生成 .songlist-upstream，后续验证标签与 SHA 是否仍一致。没有可对应的标签时停止。
2. 在上游稳定标签中按版本号选最新版本，排除预发布。校验祖先关系和同步工作流，应用新旧提交间的差异，跳过 .github 和基线文件。保留副本本地配置。同步本身不运行新拉取的代码，更新推送后 Cloudflare 会构建这些代码。启用自动更新意味着信任上游发布者。
3. 同步脚本本身变化、标签移动、版本不符、三方合并冲突或推送竞争会使任务失败。检查 Actions 日志和双方差异后人工处理，禁止强推或随意改写基线。仓库同步成功也可能发生 Cloudflare 部署失败，需另查 Workers Builds。
4. 管理页显示运行包版本和最新稳定标签。管理员浏览器会无凭据请求 GitHub 公开标签列表，查询失败不影响管理。公开仓库长时间无活动可能停用计划任务，参见 [GitHub 计划触发规则](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)。落后时检查 Actions → Sync songlist releases，重新启用或手动运行。

`bash scripts/test-sync.sh` 从 YAML 提取真实运行脚本，限制 Git 仅用 file 协议，在临时仓库验证基线、升级和冲突。线上步骤见 [M1 验收清单](../docs/benchmarks/m1-deploy.md)。

## M0 测试站过渡

既有测试 Worker 可能仍配置 `node scripts/deploy.mjs`。该脚本暂时保留以免切换代码时构建失败，新装不依赖它。等新站全程使用默认命令多次复用 D1、旧测试站停止使用兼容命令后，再移除脚本和对应单测。旧测试副本使用的 .songlist-upstream 是裸 SHA，旧工作流只同步 next，均不适用于新协议。请用独立副本演练，避免两种同步任务同时写同一仓库。
