# songlist-qk

给直播间使用的自托管歌单。重写版基于 SvelteKit、Cloudflare Workers 和 D1，采用 Parity 7.0.0 许可。

**M2 曲库与点歌进入验收，尚未发布正式版。** 管理员可以录入、搜索和批量维护曲目，观众可以筛选、随机选歌、复制点歌文字。个性化向导和导入在 M3。请暂时只用独立测试库。旧版仍在 [main](https://github.com/vtbs-infra/songlist-qk/tree/main)。

[重写计划](docs/rewrite-plan.md) · [M2 测量和试用](docs/benchmarks/m2-catalog.md) · [设计规范](docs/design/README.md) · [M1 线上验收清单](docs/benchmarks/m1-deploy.md) · [首轮冷启动实验](docs/benchmarks/m1-cold-start.md) · [M1 架构实验](docs/benchmarks/m1-architecture.md)

## 本地启动

使用 Node 24.22.1 和 npm。在项目根目录运行以下命令。

```sh
npm ci
npm run dev
```

用终端提示的 localhost 地址访问 `/admin`。输入站名和至少 12 个字符的独立密码，成功后进入站点管理。当前版本不需要 `.dev.vars` 或 `ADMIN_PASSWORD`。开发库保存在本机，与线上数据隔离。

**首次成功提交的人会成为唯一管理员。** 请在部署成功后立即初始化，再对外分享链接。重置密码也会重新打开初始化入口。不要在同一个 D1 上并行运行 M0 和 M1，M0 的 Secret 不会自动转成新管理员。

首页由 SvelteKit Hook 并行读取静态模板和 D1 公开设置，直接返回注入设置的 HTML，首屏脚本在页面首次绘制前应用主题。管理页使用静态页面，登录状态和后台数据由 API 提供。前后台都需要启用 JavaScript。

## 维护歌单

进入「曲库」后选择「添加曲目」。歌名必填，原唱和版本选填。相同歌名、原唱和版本无法重复保存。演唱状态与是否公开分别设置，备注仅管理员可见。勾选曲目后可全选当前筛选结果，批量修改可见性、演唱状态和标签，也可以删除。误删无法撤销。

保存成功后，观众重新打开首页即可看到新版。已经打开的页面继续使用当时的版本。隐藏和删除只影响新版，曾经公开的内容可能仍在旧快照和浏览器缓存里。请勿把私密信息放在公开字段中。

按 `/` 可以聚焦搜索框。随机一首只从当前结果里选可唱的歌。复制后请把文字粘贴到直播间，浏览器禁止自动复制时会弹出手动复制窗口。

## 验证

```sh
npm run verify
```

在 Linux 环境下运行，需要 Git、Bash 和本机回环端口。包含类型、ESLint、Prettier、Vitest、部署脚本单测、本地 Git 同步、构建、Miniflare 集成、包体检查和部署预检。无需 Cloudflare 或 GitHub 凭据。CI 只在上游执行。单独使用 `npm run format` 格式化代码。

- `npm run db:generate -- --name=名称` 根据 Drizzle 定义追加迁移。旧 SQL 和快照文件不可修改。构建时预计算 SQL 摘要和语句列表，运行时通过 `app_migrations` 校验顺序和摘要。新增迁移后重启本地开发服务器。
- 访问前台不会建表。首次初始化和正确密码登录执行待处理的迁移。已有会话遇到待升级提示时，请退出后重新登录。一次 D1 batch 提交一个版本的 SQL 和版本记录，失败后可修复并重试。
- 浏览器通过 Web Crypto 执行带独立盐的 PBKDF2-SHA256（600,000 次），服务端仅在 D1 保存二次摘要。派生凭据与密码同等敏感，请使用 HTTPS，禁止记录请求体。最低密码长度是网页输入约束，服务端只接收派生凭据，无法核实原始长度。
- 每个来源 IP 的登录窗口为 10 分钟，连续失败 5 次后限流。会话最长 7 天，Cookie 设有 Secure、HttpOnly 和 SameSite=Lax，D1 仅保存会话令牌摘要。后台可退出当前设备或撤销全部会话。
- 忘记密码时，确认 D1 属于目标站点，在其控制台执行 `DELETE FROM admin WHERE id = 1;`，立即打开 `/admin` 重设密码。操作会让全部会话失效，站名和曲库保留。仅适用于当前单管理员结构。

## 部署状态

目标是部署按钮使用默认 `npx cf build` 和 `npx cf deploy --prebuilt`。新站不用填写资源 ID。部署按钮首装后即可使用。自动更新由部署者自愿开启，在后台「自动更新与登录」中按引导向自己的仓库提交一次[调用文件](ops/update.yml)，以后由上游维护同步逻辑。**尚未发布正式标签，请勿把开发分支用于生产环境。** [部署与同步说明](ops/README.md) 记录了版本基线、更新处理和 M0 兼容脚本的保留条件。

M0 的[性能基线](docs/benchmarks/2026-12-14.md)与[验收记录](docs/benchmarks/m0.md)保留供对照。M1 已从应用移除压测、写测试表和 Secret 登录的路由。
