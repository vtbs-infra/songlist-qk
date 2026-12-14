# 阶段 0 部署与同步演练

测试范围限定为原仓库 next 和私有测试副本。Cloudflare 的构建命令为 `npx cf build`。在控制台修改 Secret 后，若 cf 因远端 D1 ID 与模板未指定 ID 产生冲突，使用部署命令 `node scripts/deploy.mjs`。脚本读取当前部署的单一活动版本，将已有 DB 的 ID 临时填入已构建的 Worker 配置，再交给项目内的 cf 严格部署，保留其他冲突检查。不要使用强制覆盖作为常规命令。

`sync-next.yml` 是私有副本专用的工作流样例。只在副本安装为 `.github/workflows/sync-next.yml`。副本初始化时 `.songlist-upstream` 记录与之对应的上游提交。自动同步需将副本 Actions 变量 `SONGLIST_SYNC` 设为 `enabled`，也可手动触发验证同一流程。工作流只读取固定来源，应用基线到目标的增量，保留副本独有的文件。遇到分支重写、工作流文件修改、冲突或并发推送时停止，不强推。测试副本仅用模拟数据，不要授予正式部署权限。
