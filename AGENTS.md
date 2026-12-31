# 团子飞索的两版维护约定

- `main` 是 Web 版，保留现有网页、房间服务、网页排行榜和部署方式。`steam` 使用独立工作树。Steam 联机走 Steam 大厅、玩家主机与 Steam 网络，不能接入或降级到我们的 Web 联机服务器。两端不互相加入房间。
- 两边都要修复通用问题，包括物理、赛道、操作、渲染、界面、计时、成绩规则和回放。把公共改动与平台改动拆成独立提交。先在一端修复并补回归测试，再把同一个公共提交应用到另一端（例如 `git cherry-pick -x <commit>`）。适配层不同时分别实现并验证同一行为。不要用整分支覆盖另一端。
- 保持共用游戏代码一致。平台入口是 `src/platform/online.ts`，专用实现放在 `src/platform/web/` 或 `src/platform/steam/`。两端共享接口在 `src/platform/contracts.ts`。把通用规则放在共享文件里，避免在关卡、物理或计时代码中判断平台。
- 在两个工作树分别执行 `npm test` 和 `npm run build`。从任一端执行 `node tools/check-platform-parity.mjs` 检查工作区，提交后加 `--committed` 检查本地分支。此检查覆盖游戏源码、共享协议、静态资源、页面入口和维护约定，跳过平台专用实现。它不能判断两套平台代码的行为是否一致，还要在两个版本重现原问题、验证结果。若一端暂时无法验证，列明缺口。
- 改联机、榜单或打包时分开验证。Web 用 `node tools/check-interface.mjs` 检查房间，Steam 用对应的隔离测试检查是否有 Web 流量。两边构建后运行 `node tools/check-platform-parity.mjs --browser`，在同一浏览器里复测原 Web 档案、房间与 Steam 本地进度能否同时使用。浏览器检查沿用 `PLAYWRIGHT_PATH`，只用临时数据，勿写线上成绩。
