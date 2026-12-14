# M1 冷启动实验

2026-12-15 · 两个实验版本已在本机独立安装、构建并通过 Miniflare 响应头检查。尚无真实边缘 CPU 数据。[CSV 模板](m1-cold-start.csv) 仅含列名。实验与[默认首装及升级](m1-deploy.md)分开使用隔离资源。

## 生成实验版

在 M1 仓库根目录执行。命令返回两个临时源码目录，不改当前检出。M0 取重写方案定稿时的代码。M1 在现有鉴权入口外包一层观测逻辑，不会关闭权限检查。

```sh
M0_DIR=$(bash scripts/experiments/export.sh 3f21a53 m0)
M1_DIR=$(bash scripts/experiments/export.sh HEAD m1)
printf '%s\n' "$M0_DIR" "$M1_DIR"
```

只将生成的源码用于独立实验仓库。M0 版本仅访问页面，不配置密码、不运行旧压测。M1 首次初始化有抢注风险，测试期间不要使用真实数据。实验版本包含实例标记，正式包检查会有意拒绝该标记，实验部署用默认 cf 命令。实验后恢复正常构建。

## 采样

1. 每个版本发布三次，发布成功后避免预先访问。前两次用 home 顺序，第三次用 admin。一次发布只执行一条采样命令。将下例域名替换成实际 HTTPS 源，末尾不加斜杠。测 M0 时把 m1 改成 m0。
2. 每个版本另做两次间隔数小时的闲置后采样，期间不发布。使用 home 顺序。HTTP 错误也保留。
3. 在 Workers Observability → Invocations 中按时间、路由及 Ray ID 对齐，填写 CPU、墙钟时间。实例 ID 只指示该模块的生命周期，序号 1 表示首个经过钩子的请求。发布顺序与实例首请求分开记录，保留所有样本。
4. 分别汇总首页先访问、管理页先访问和自然冷启动。报告每组总数、超过 10 ms 的数量及 1102 错误数。样本过少时注明。若首页持续超限，先复测并评估静态化和首屏主题；仅管理页偶发超限按既定取舍记录并跟踪。

```sh
node scripts/experiments/sample.mjs https://example.workers.dev m1 home
node scripts/experiments/sample.mjs https://example.workers.dev m1 admin
```

脚本不带 Cookie、不提交数据、不跟随重定向。时间为 UTC，观测面板若使用新加坡时间请加 8 小时。结果中请勿放入登录凭据、Cookie、账户 ID 或 D1 ID。
