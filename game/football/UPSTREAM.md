# 上游与运行库

- Open Clutch XI：https://github.com/chrisguindon/open-clutch-xi
- 固定提交：`9760ac92ff9298946f8520c92ea006dfa530d2e9`
- Copyright (c) 2026 Christopher Guindon
- 许可：EPL-2.0，无 Secondary License。
- 仅复制未修改的 `src/core/`、`src/sim/`、`src/game/frames.ts`、LICENSE 和 NOTICE；没有复制上游资产、工作流、开发配置或 Git 历史。

校园接入位于 `src/`。比赛使用 120 Hz 固定步进，接入小场阵型、角色能力、争顶和铲球恢复；十一人制使用上游标准球场和规则。构建把原始许可、NOTICE、对应模拟源码放入 `dist/licenses/` 与 `dist/source/`。原始源码也完整保留在 `vendor/open-clutch-xi/`。

Three.js 和 GLTFLoader 复用本仓库青禾试玩已公开的运行库，放在本模块 `assets/vendor/`，保留原 MIT 署名。比赛不访问 CDN、账户服务、遥测或数据库。

Vite、TypeScript、tsx 和 Node 类型定义仅用于本地构建、测试；确切版本锁定在 `package-lock.json`。模型、足球动作与校园比赛场景以嵌入 GLB 提供，公开命名已在脚本和 GLB 元数据中统一；原始导出工具与开发路径不随模块提供。
