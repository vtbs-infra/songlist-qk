# songlist-qk · cf 阶段 0 验证

这里是 songlist-qk 的 `next` 分支，用于测试 SvelteKit、Cloudflare Workers 和 D1 的首次部署与升级。旧版保留在 [main](https://github.com/vtbs-infra/songlist-qk/tree/main)，重写前的快照见 [archive/main-2026-12-14](https://github.com/vtbs-infra/songlist-qk/tree/archive/main-2026-12-14)。

当前只包含两个示例业务表和迁移记录，没有正式会话、登录限流、曲库管理或导入界面。请只用测试数据、独立的测试密码和新的 Worker，不要绑定旧站域名或已有数据库。

## 在原仓库验证 Workers Builds

1. 在 Cloudflare 创建独立的测试 Worker，名称使用 `songlist-qk-phase0-cf`。首次从 Git 导入的页面如果没有分支选择器，可以先用 Hello World 初始化测试 Worker。
2. 在该 Worker 的 **设置 → 构建 → 连接** 中选择 `vtbs-infra/songlist-qk`，把生产分支设为 `next`，关闭预览构建。这里的生产分支只用于该测试 Worker，GitHub 默认分支仍是 `main`。
3. 等待分支识别完成，确认根目录为 `/`，构建命令为 `npx cf build`。首次自动建库用 `npx cf deploy --prebuilt`，已绑定 DB 时用 `node scripts/deploy.mjs`。保存后向 `next` 推送一次提交，在部署页核对提交和构建结果。
4. 使用下面的第 2–4 步验收 D1 和管理员初始化。不要在构建变量里配置管理员密码。

## 通过部署按钮复制测试站

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/vtbs-infra/songlist-qk/tree/next)

项目负责人已自行验证无支付方式新账号的首装。请确认来源为 `vtbs-infra/songlist-qk` 的 `next` 分支，仓库根目录应有 `cloudflare.config.ts`。如果只识别到 `main` 或提示仓库无效，请停止部署。已连接原仓库的维护者可在 Workers Builds 中选择 `next` 为测试 Worker 的构建分支，关闭其他分支的自动构建。

1. 点击按钮，用测试账号登录 Cloudflare，选择 GitHub 上的新仓库和独立的 Worker 名称。检查构建命令为 `npx cf build`，部署命令为 `npx cf deploy --prebuilt`。
2. 部署完成后，在 Worker 的绑定页面确认有名为 `DB` 的 D1 数据库。此时访问 `/admin` 应显示配置指引。
3. 首装后先将 **设置 → 构建 → 部署命令** 改为 `node scripts/deploy.mjs`，保留原构建命令。再在 Worker 设置中的 **Variables and Secrets** 添加类型为 **Secret** 的 `ADMIN_PASSWORD`，保存并部署。请勿填写到代码或 GitHub 仓库中。
4. 返回 `/admin`，输入刚设置的测试密码并提交。初次执行应显示迁移版本 4。再次提交应保持同一版本。访问 `/api/catalog` 应返回空数组。

## 从零复现

推荐 Node 24.22.1 与 npm。CLI 随依赖安装，全部本地测试无需 Cloudflare 账户。需允许本机监听回环地址。

```sh
npm ci
npm run verify
```

verify 先测试部署脚本，再依次生成 Cloudflare 类型，运行 Svelte 检查、Vitest、生产构建、Miniflare 集成测试和部署预检。预检只运行 cf deploy --prebuilt --dry-run。集成测试使用一次性本地 D1，主动模拟迁移记录被修改和表名冲突，因此会有两条预期的失败日志。以 PASS 和退出码判断结果。

### 手动验证

1. 启动 npm run dev，访问终端显示的地址和 /admin。没有 ADMIN_PASSWORD 时只显示配置说明，不创建业务表。
2. 停止开发服务器。在根目录创建未跟踪的 .dev.vars 文件，参考 .dev.vars.example 设置一个只用于本地的非空 ADMIN_PASSWORD。重新启动 npm run dev。
3. 在 /admin 提交本地密码。成功时显示迁移版本 4。再提交一次，版本仍然是 4。访问 /api/catalog 查看空目录。/media/avatar 没有数据时返回 404。
4. npm run preview 使用 Vite 的 local-preview 模式重新构建并启动预览。它只在此模式声明 Secret 名称。预览后执行 npm run build 恢复生产构建，再运行 npm run smoke 或 npm run dry-run。

## 配置选择

- cf 1.1.0、adapter-cloudflare 10.0.0、SvelteKit 3.5.2、TypeScript 6.0.3。package-lock.json 固定依赖树。Adapter 10 自身仍间接依赖 Wrangler，项目没有 Wrangler 配置，也不直接调用它。
- cloudflare.config.ts 只声明无资源 ID 的 DB，生产构建不要求预先存在 ADMIN_PASSWORD。请勿把密码放到配置、仓库或构建参数。通过 Dashboard 添加 Secret 后，首次重新部署可能出现 D1 配置冲突，见下方实测记录。
- 本地 cf dev 通过 Vite 在开发模式载入 .dev.vars。服务端优先读 Worker 绑定，开发时允许回退到本地环境变量。vite preview 仅向 Worker 提供声明过的绑定，因此使用独立的 local-preview 模式。生产构建仍用 cf build。
- npm run db:generate 用 Drizzle Kit 生成 SQL 和 journal。此项目使用自己的 app_migrations 表，不和 CLI 的 d1_migrations 混用。迁移文件放在 migrations 根目录，按 Drizzle 的语句分隔标记拆分。已执行的文件只可追加新版本。复杂数据回填、外键重建及大量历史迁移未测。

## 迁移与测试

管理员提交密码并校验成功后才执行迁移。前台不会发起迁移。数据库每次使用同一个 D1 batch 提交某一版本的记录和该版本的 SQL，记录包含顺序、名称与文件校验和。失败时保留更早的成功版本。数据库已比代码新或校验和不符时停止。此处只验证四步迁移，不承诺无限次迁移能在一个请求中执行完毕。

| 测试 | 本地结果 |
| --- | --- |
| 空库、无密码、错误密码 | 未建业务表，前台不触发迁移 |
| 8 个并发初始化请求与再次提交 | 四条迁移记录，各执行一次 |
| 版本 2、3 升级 | 迁移前可读旧快照，迁移后内容保留，revision 为 0，parts 默认为 1 |
| 修改历史校验和 | 拒绝继续迁移 |
| 第二次迁移冲突 | 第二步版本记录回滚，前一步保留，读取已有快照后可重试成功 |
| 3,000 / 5,000 首合成曲目 | 分别为 520,551 / 868,334 字节，主键读取各一行 |
| 通过生产构建处理请求 | /api/catalog 先 MISS 后 HIT，/media/avatar 返回与写入相同的 WebP 字节 |

## 云端验收记录

2026-12-14，原仓库 `next` 的提交 `3a9fa58` 触发 Workers Builds，使用 Node 24.22.1 和 cf 完成部署，自动创建 D1 并绑定为 DB。配置运行时 Secret 前，管理员页面显示配置指引，目录返回 503。配置后首次及重复提交均返回版本 2，目录返回 200 和空数组，连续读取观察到 MISS → HIT。此结果只覆盖原仓库直连方式。

提交 `5426dee` 为 snapshots 表追加 revision 字段。首次自动构建通过，部署被 cf 1.1.0 中止。日志显示控制台的 D1 绑定包含 `database_id`，仓库没有指定该 ID。此时旧版本仍可用。没有证据表明 Secret 的值发生了变化。

在这个隔离测试站上，核对唯一差异为 D1 ID 后，临时以 `npx cf deploy --prebuilt --force` 重试一次，随后恢复普通命令。日志显示 `env.DB (inherited)`，已核对 D1 ID 保持不变。迁移前目录返回 200 和空数组，使用原密码首次及重复提交均返回版本 3。当时只在本地验证了含数据的旧快照保留。

不要将 `--force` 设为默认命令。它会覆盖远端配置冲突，也可能替换现有流量分配。遇到冲突先查看差异、核对目标 Worker 和绑定。新流程见[部署与同步演练](ops/README.md)。

### M0 结论

[重写计划](docs/rewrite-plan.md) · [初测](docs/benchmarks/2026-12-14.md) · [分片与升级验收](docs/benchmarks/m0.md)

通过部署脚本复用活动版本的 D1，原站在同一提交上重试成功。隔离副本添加 Secret 后连续两次自动发布，保留了原密码、D1 ID 和非空快照。上游工作流手动触发，数据库由管理员登录后升级至版本 4。当前继续采用 Workers + D1。M1 优先处理管理页首次请求 CPU 超预算问题。大陆访问由负责人另行处理。

参考 [cf 项目命令](https://developers.cloudflare.com/cf/projects/)、[部署按钮](https://developers.cloudflare.com/workers/platform/deploy-buttons/)、[D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/)。

## 云端性能测试

访问 `/admin/bench` 并输入运行时的管理员密码。授权仅限该路径、有效期 15 分钟。启动测试后请保持页面打开，单窗口运行，结束后可导出 JSON。退出会清除测试 Cookie。无需初始化业务表。请只在隔离测试站运行。

- 固定使用 `phase0_bench_songs` 和 `phase0_bench_objects` 两张临时表。每组分别导入 3,000 首固定结构的模拟歌曲，每批 100、250、500 首，每批一次 D1 batch，每条 INSERT 50 行、100 个绑定参数。追加 2,000 首后测 5,000 首。正常运行写入 11,000 行模拟歌曲，另有清表、索引和快照写入。中途关闭页面可能留下测试表，下次运行会清空。
- 分别由 Worker 读取行、解析和重新编码 JSON，或由 D1 将已经编码好的 JSON 行按序拼接。后者依赖每一行均为合法的成品 JSON。服务端拒绝超过 1,500,000 字节的整行快照，另测 5 × 1,000 首分片。浏览器对读回结果逐字节校验。这是原始基线测试。
- 单独测试无曲目首页 SSR、D1 回读、Cache API 命中、60 秒缓存更新和浏览器生成的 512×512 头像、1920×1080 背景 WebP。缓存探针约每 5 秒读取一次。Cache API 为各数据中心独立缓存，跨节点时可能提前看到新值。
- 浏览器耗时包括请求和响应体传输，SQL 为 D1 元数据中的执行时间之和。首样本字节列显示生成或存取的对象大小，其他请求显示响应体大小。Worker CPU 需到 Cloudflare 的 Observability → Workers Logs 查看对应路径的调用记录，按时间或 Ray ID 核对。正常返回不等于 CPU 一定在 10 ms 以内。样本较少时 P95 仅作参考。

另点「验证分片与原子发布」运行独立复测。它写入 5,000 行带长标题的样本，测约 800 KB 的目录、缺片时拒绝切换、重试、旧读者和过期发布。随后按 64、96、128 KiB 和整图压至 64 KiB 以内四种方式读写 WebP，先请求首页框架，再冷读和回读分块，逐字节校验并解码。

参考 [Workers 限制](https://developers.cloudflare.com/workers/platform/limits/)、[D1 限制](https://developers.cloudflare.com/d1/platform/limits/) 和 [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)。
