# growth-learning-path

AI 时代成长学习路径站点：面向个人成长的 7 大课题、22 个模块课程站点，覆盖「学习 → 测验 → 主观题 → 任务 → 里程碑」五环节闭环，并提供 AI 能力地图、工具箱、学习统计与进度导入导出。

- 站点形态：Vite 5 + React 18 + TypeScript 5.6 的纯静态单页应用（HashRouter），无服务端运行时。
- 内容形态：`content/` 下的课程源（curriculum + lesson YAML + 脱敏语雀快照）经构建脚本生成每模块 6 件套 JSON、`curriculum.json` 与仓库根目录 `content-pack.json`。
- 交付形态：`npm run build` 产出 `dist/`（base `./`），通过 GitHub Actions 部署到 GitHub Pages（仓库公开，站点公开）；进度只写浏览器 IndexedDB，不上传任何服务端。

## 页面与路由

HashRouter 共 12 条路由（`src/router.tsx`）：

| 路由 | 页面 | 说明 |
|---|---|---|
| `/#/` | 首页 | 三条学习路径（A 职场新人 / B 中层管理者 / C 转型迷茫期）+ 七课题入口 |
| `/#/subject/:sid` | 课题页 | 模块列表与五环节入口 |
| `/#/subject/:sid/module/:mid/learn` | 学习页 | 节点内容 + 已读标记 + 本节点人必须掌握（拓展讲解/必须做到/自检标准，AI 协作参考折叠） |
| `/#/subject/:sid/module/:mid/quiz` | 测验 | 按 `quizDrawSize` 抽卷，自动排除上一卷题目；百分制、及格线来自 meta |
| `/#/subject/:sid/module/:mid/subjective` | 主观题 | 要点自评打分与备注 |
| `/#/subject/:sid/module/:mid/task` | 实践任务 | 交付物文本提交 |
| `/#/subject/:sid/module/:mid/milestone` | 里程碑 | 全部节点已读（学）+ 测验（练）+ 主观题（考）+ 实践任务（做）达标判定，达标写当日打卡 |
| `/#/ai-map` | AI 能力地图 | 全部 / AI 代劳 / 人机协作 / 人独立完成四档筛选 + 节点级边界下钻 |
| `/#/toolbox` | 工具箱 | BATNA、复利终值、看涨期权盈亏、时间预算四个计算器 |
| `/#/glossary` | 术语表 | 聚合全部模块 `glossary.json`（按 en+cn 去重、按课题分组），支持关键词检索 |
| `/#/stats` | 学习统计 | 六维雷达（覆盖/测验/练习/任务/坚持/深度）+ 打卡日历 + 测验/主观/任务/打卡明细 |
| `/#/settings` | 设置 | 进度导出 JSON、导入（合并/覆盖）、重置学习数据 |

## 布局与组件（统一外观）

- **分组侧边栏**：`src/App.tsx` 通过 `loadCurriculum()` 异步生成 `Layout` 的 `groups`，页面不硬编码模块列表；加载失败时 `groups` 保持 `[]`，仍渲染首页与 5 个功能入口。
- **侧边栏顺序**：首页单页组（`/`，`end: true`）→ 7 个课题分组（按 `curriculum.json` 顺序，组内模块按 `seq` 升序）→ 5 个功能单页组（AI 地图、工具箱、术语库、学习统计、设置）。
- **模块叶子标签**：每个模块链接标签为「序号圆标 + 空格 + 模块标题」，序号圆标取 `①`…`⑳`，超出 20 回退为 `{seq}.`，链接指向 `/subject/${sid}/module/${mid}/learn`。
- **路由与高亮**：12 条既有 HashRouter 路由保持不变；单页组激活态为 `bg-blue-50 text-blue-700`，模块叶子不设 `end` 前缀高亮；当前路径命中某个分组时自动展开该分组并写入 `localStorage`（`storageKey="growth-nav"`）。
- **Layout 入参**：固定 `appConfig` 名称「AI 时代成长学习路径」、`user={null}`（不渲染账号区），保留 `StorageWarning`、`Outlet` 与页脚 `site-disclaimer` 文案。
- **ModuleChrome**：`src/components/ModuleChrome.tsx` 接收 `{subjectId, moduleId, active, children}`，为学、练、考、做、里程碑五个阶段页统一提供外壳，根节点为 `data-testid="module-chrome"` 的 `subject-tint mx-auto max-w-4xl px-4 py-6 space-y-4` 容器。
- **面包屑**：`nav[aria-label="面包屑"]` 展示返回课题链接 `← {subject.title}`（指向 `/subject/${subjectId}`）、`/` 与 `模块 {seq}`。
- **模块头卡**：`.card border-l-4` 卡片内含 code、`{seq}. {title}`、描述与徽标（`深度 {depth}`、AI 档位文案、`权重 {weight}`、`及格 {passScore} 分`、`draft` 时追加草稿），字段缺失一律回落 `—`，不得出现 undefined 或 NaN。
- **阶段链接条**：`nav[aria-label="模块阶段"]` 固定 5 个链接：学·内容、练·客观题、考·主观题、做·任务、里程碑；当前阶段带 `aria-current="page"` 与 `bg-blue-600 text-white`。
- **加载与降级**：数据加载中渲染 `LoadingSpinner`；meta 加载失败或课题不存在时渲染 `ModuleChrome` 提供的「模块信息不可用」空态与返回课题页/返回首页链接，不渲染子页面、不白屏。
- **学页两栏与节点已读**：`src/pages/ModuleLearn.tsx` 在 `md` 及以上视口使用 `md:grid md:grid-cols-[230px_minmax(0,1fr)] md:gap-5` 两栏；左侧 `data-testid="node-toc"` 目录 `.card` 使用 `md:sticky md:top-4 md:self-start`，顶部显示「节点 已读/总数」与全部读完徽标（`toc-all-read`），下列全部节点（序号圆标已读变绿、标题、分钟数）。已读节点 id 存入 settings 的 `readNodes:<subject/module>`，页面默认停在第一个未读节点。
- **正文卡与翻页**：右侧 `data-testid="node-article"` 正文卡含节点序号与标题、分钟数、已读状态（`node-read-status`，已读时出现 `node-unmark` 取消已读按钮）、`.markdown-body` 正文与 `data-testid="mastery-card"` 本节点人必须掌握卡（`mastery-guide` 拓展讲解 Markdown、`mastery-human-must` 必须做到、`mastery-verify` 自检标准；AI 协作参考折叠为 `ai-collab-reference`，展开后含 AI 能做什么与复现提示词/复制按钮）。底部「上一节点」与「✓ 标记已读并继续」（已读后变「下一节」）同步切换节点；最后一个节点未读时为「✓ 标记已读（本节完）」，已读后出现 `node-quiz-link`「全部读完，去练 →」；全部节点已读时展示 `all-read-banner`。
- **移动端单列**：小于 `md` 断点时目录与正文卡单列堆叠，目录占满内容宽且 375px 视口无横向滚动；点击目录或翻页会同步更新正文、已读状态、本节点人必须掌握卡与 `activeNodeId`。
- **视觉基线**：`src/index.css` 定义 `body`（`bg-slate-100 text-slate-800 antialiased`）、`.card`（`rounded-xl border border-slate-200 bg-white shadow-sm`）、`.subject-tint`（`--sc: #2563eb`）与 `.markdown-body`（15px 字号、1.75 行高，代码块与表格可横向滚动）。
- **页面容器**：首页、课题页、AI 地图、工具箱、术语库为 `mx-auto max-w-4xl px-4 py-6`；学习统计 `max-w-3xl`；设置 `max-w-2xl`；模块五页由 ModuleChrome 提供 `max-w-4xl` 容器，页面内部不再包第二层最大宽度。
- **响应式侧边栏**：`lg` 及以上显示固定侧栏（折叠宽 16、展开宽 60），小于 `lg` 显示抽屉 `#layout-mobile-drawer`，均为基座 `Layout` 内建行为，不修改 `vendor/shared-core`。
- **未知路由**：未匹配的路由由 `*` 重定向回首页并显示 `not-found-banner` 提示条，不出现空白页。

## 目录结构

| 目录/文件 | 职责 |
|---|---|
| `src/` | 站点源码：`App.tsx`（分组侧边栏 `groups`）、`router.tsx`、`pages/`（12 路由页面）、`components/ModuleChrome.tsx`（模块五阶段统一外壳）、`storage.ts`（IndexedDB 进度仓库 + 内容加载，不可用时降级内存）、`lib/toolbox.ts`（纯函数计算器）、`types.ts` |
| `content/` | 课程源：`curriculum.yaml`（7 课题 22 模块）、`lessons/<subject>/<module>.yaml`、`sources/` 脱敏快照、`privacy-deny.txt` |
| `scripts/` | `build-content.mjs`、`content-check.mjs`、`privacy-check.mjs`、`export-pack.mjs`、`verify-contract.mjs` |
| `schemas/` | JSON Schema 契约（content-pack / curriculum / lesson） |
| `tests/` | 单测（内容管线、隐私、存储、工具箱）与 `e2e/` Playwright 用例（含布局对齐 5 个新 spec：layout-nav、module-chrome、learn-two-column、layout-visual、layout-negative） |
| `public/content/growth/` | 构建期生成物（gitignore）：每模块 `meta/nodes/questions/subjectives/tasks/glossary.json` 与 `curriculum.json` |
| `content-pack.json` | Agent 消费包（gitignore，构建生成；不随 dist 发布） |
| `vendor/shared-core` | 本地 `file:` 依赖的共享工具库，站点已基于它构建：`src/` 引用 `Layout`（导航壳）、`ToastProvider`/`ToastContainer`、`ConfirmDialog`、`LoadingSpinner`、`EmptyState` 与 `responsive.css`；`vite.config.ts` 配 `@shared/core` alias 与 `dedupe`（react/react-dom/react-router-dom/react-hook-form 单实例），`tsconfig.json` 配对应 paths。升级方式：替换 `vendor/shared-core` 内容后执行 `npm install` 同步 `package-lock.json`，再重跑构建与测试；不要直接编辑 `node_modules` 内的副本。注意本副本含 3 处站点侧 a11y 补丁（`ConfirmDialog` 的 `role="dialog" aria-modal`、`LoadingSpinner` 的 `role="status" aria-live`、`Toast` 的 `role=alert/status`），从规范源替换后需重新补上 |
| `.delivery-lock.json` | 交付流水线自动生成/更新的阶段锁（projectId、阶段、允许文件清单），不参与站点构建与发布，不要手工编辑 |
| `playwright.config.ts` / `vite.config.ts` | E2E（4173 端口、自动 build+preview）与构建/单测配置 |

## 安装与本地开发

环境要求：Node 20+（当前以 Node 24 验证）、npm 11；首次运行 E2E 前必须安装 Playwright Chromium 浏览器。安装与启动命令：

```bash
npm ci                              # 安装依赖
npx playwright install chromium     # 首次运行 E2E 前安装浏览器
npm run content:build               # 先生成 public/content/growth/** 与 content-pack.json
npm run dev                         # 开发服务器（默认 http://localhost:5173）
```

- 安装依赖后必须先生成一次内容：页面运行期读取构建期 JSON，修改 `content/` 后必须重跑 `npm run content:build` 才能在 dev 中看到变化。
- 依赖版本由 `package-lock.json` 锁定；共享壳 `vendor/shared-core` 以本地 `file:` 依赖安装，更新方式见「目录结构」。
- 本仓库不安装服务端运行时与数据库；本地只需 Node、npm 与可写仓库目录，构建与预览分别使用 `npm run build` 与 `npm run preview`。
- 安装阶段无需任何外部网络服务；离线环境可先准备依赖缓存，再直接执行 `npm run build` 验证。

## 构建与测试

```bash
npm run build                        # tsc -b + vite build，产出 dist/（base './'，可部署任意子路径）
npm run preview                      # 本地预览 dist/（E2E 固定 4173 端口）
npm test                             # content:build → content:check --all → privacy:check --all → vitest run
npm run test:e2e                     # Playwright 全量 E2E（自动 content:build + build + preview）
npx playwright test tests/e2e/golden-path.spec.ts   # 只跑 c1 学习闭环
```

- `npm test` 自带 `content:build` 前置，干净检出（无 `public/content/growth/`）可直接运行；发布流水线 `npm ci && npm test && npm run build` 不再依赖预先构建的生成物。
- 单测由 vitest 收集 `tests/**/*.test.{mjs,ts}`；`tests/e2e/**/*.spec.ts` 由 Playwright 执行。
- E2E 用例：`golden-path.spec.ts`（c1 五环节，含逐节点已读）、`ai-map.spec.ts`（四档筛选计数与空态）、`toolbox.spec.ts`（四计算器样例值与边界提示）、`progress-roundtrip.spec.ts`（两卷无交集 + 导出/重置/导入统计不变）、`stats.spec.ts`（六维雷达/打卡日历/空态/旧数据提示）、`quiz-guard.spec.ts`（空题库禁用与抽题不足文案）、`subjective-voice.spec.ts`（录音能力缺失降级提示）、`glossary.spec.ts`（术语聚合/检索/空态）、`not-found.spec.ts`（未知路由回落首页提示）。
- 布局对齐用例：`layout-nav.spec.ts`（TC-001/002 分组侧边栏与路由）、`module-chrome.spec.ts`（TC-003/004 模块外壳与阶段跳转）、`learn-two-column.spec.ts`（TC-005/006 两栏、节点已读与移动端单列）、`layout-visual.spec.ts`（TC-007 视觉基线与容器宽度）、`layout-negative.spec.ts`（TC-012 无效模块路由不白屏）；`shared-core-shell.spec.ts` 已适配为「首页 + 6 个分组 button + 5 个功能入口 link」的分组断言。
- 全量自检命令与逐项判据见「自检」章节，任一失败即阻断交付。
- `playwright.config.ts` 固定单 worker 串行（`workers: 1`、`fullyParallel: false`）、单用例超时 90 秒，`webServer` 自动执行 `content:build`、`build` 与 `preview --port 4173 --strictPort`，`reuseExistingServer: false`，运行前不要占用 4173 端口。
- 单个 spec 可独立执行，例如 `npx playwright test tests/e2e/layout-nav.spec.ts`；`trace`、`screenshot` 与 `video` 默认关闭，失败时按终端 error context 定位，必要时临时开启后复跑。
- 布局对齐专项用例在 375 与 1280 视口遍历 12 条路由，断言各页根容器宽度不超过自身 max-w、水平居中且页面无横向滚动。

## 内容管线与 content-pack

`content/curriculum.yaml` 是唯一课程索引源；每个模块对应 `content/lessons/<subject>/<module>.yaml`（nodes/questions/subjectives/tasks/glossary）。构建脚本行为：

1. `npm run content:build`：先对 curriculum 与 `content/lessons/**` 做双向对账（缺失/多余模块立即退出码 1 并列出 id），全部产物在内存中构建完成后再清空并一次性写入 `public/content/growth/<subject>/<module>/{meta,nodes,questions,subjectives,tasks,glossary}.json`、`public/content/growth/curriculum.json` 与仓库根目录 `content-pack.json`；YAML 解析失败输出文件路径与行列号，失败不留下半成品。构建确定性：`generatedAt` 取 curriculum 版本时间，checksum = `sha256(JSON.stringify(packModules))`。
2. `npm run content:check -- --all`：校验 7 课题 22 模块结构、full 模块的数量配额、AI 档位单向性（节点不得比模块更代劳）、深度档位与生成物一致性；每节点至少 3 道带 `nodeId` 的题；节点 `humanGuide` 必须按序含「**为什么必须由人掌握** / **要练到什么程度** / **常见误区** / **自检**」四段标记且段间与末段非空；`--require-22` 时额外要求 full 模块数达到 22（收口阶段使用）。
3. `npm run pack`：导出前守门，要求 22 个模块全部 `contentStatus=full` 且 checksum 复算一致。
4. `node scripts/verify-contract.mjs`：用 ajv 编译 `schemas/content-pack.schema.json` 并校验 `content-pack.json`（字段、counts 配额、manual 行数、模块与 curriculum 对齐）。
5. `npm run privacy:check`：内容隐私与拒用词扫描（见下）；`content/privacy-deny.txt` 缺失时使用内置规则继续扫描并在首行输出告警。
6. 节点必填字段 `humanGuide`（Markdown）用于学习页「本节点人必须掌握」的拓展讲解，必须按序包含「**为什么必须由人掌握** / **要练到什么程度** / **常见误区** / **自检**」四段标记且段间与末段非空，`content:check` 对每个节点校验该五段结构。

## 内容维护流程

新增或修改课程时按以下顺序操作：

1. **快照来源**：把语雀等来源文档脱敏后放入 `content/sources/<subject>/`（保留教学信息，去除账户、持仓、家庭隐私与联系方式），并在 lesson 的 `sourceRefs` 中引用。
2. **改课程源**：更新 `content/curriculum.yaml` 中该模块的 `contentStatus/depth/aiTier` 等配置，编辑 `content/lessons/<subject>/<module>.yaml`，保证节点 AI 档位不高于模块档位（单向性）。
3. **生成与校验**：`npm run content:build` → `npm run content:check -- --all` → `npm run privacy:check` → `npm run pack` → `node scripts/verify-contract.mjs`。
4. **回归**：`npm test` 与 `npx playwright test`，E2E 不允许出现内容缺失降级页。
5. **提交**：内容与生成配置一并提交；`public/content/growth/` 与 `content-pack.json` 为生成物，不提交。

## 进度存储与工具

- 进度（settings/quizRecords/subjectives/tasksRecords/checkins）写入 IndexedDB（`growth-learning-path`，DB_VERSION=1）；节点已读以 settings 键 `readNodes:<subject/module>`（值为节点 id 数组）存储，随导出/导入携带；无 IndexedDB 时整体降级为内存实现，并在页面顶部提示刷新后进度不保留。
- 学习统计六维（固定 0–100）：覆盖 = 有任一学习记录的模块 / 模块总数；测验 = 全部有效测验的平均分；练习 = 主观题提交数 / 模块总数；任务 = 有任务提交的模块 / 模块总数；坚持 = 最长连续打卡天数 / 30；深度 = 已开始的 deep 模块 / deep 模块总数。无记录时雷达全 0 并提供「开始第一个模块」入口；缺字段/格式非法的旧记录跳过并提示「部分历史数据不可读」；打卡日历高亮里程碑达成日期。
- 测验抽卷前过滤 `answer` 越界、选项少于 2 个等无效题目（逐题 `console.warn`）；可用题为 0 时禁用「开始测验」，可用题不足时提示「题库不足，本次抽题 N 道」，上一卷覆盖全题库时回退完整题库重抽。
- 主观题 `voice` 模式在页面加载时检测 `navigator.mediaDevices.getUserMedia` 与 `MediaRecorder`；缺失时展示降级提示并改用文本笔记（`voice-degraded-note`），控制台记录一次告警。
- 设置页支持导出 `growth-progress-{yyyyMMdd}.json`（`schemaVersion=2`，含五张表；settings 带迁移标记 `progressMigration: 2` 与旧模块记录归档 `legacyRecords:v1`）、导入（合并按主键 upsert / 覆盖先清空；接受 `schemaVersion` 1 或 2，v1 先经迁移再导入，其他版本拒绝）与重置（清空学习数据含节点已读、保留其他设置）。加载旧进度时自动迁移（v1→v2：已读节点 id 映射到新节点、旧 6 个重组模块的模块级记录归档到 `legacyRecords:v1`、写入 `progressMigration: 2`，迁移幂等）。导入前逐字段校验，非法文件拒绝导入且现有数据不变。
- 工具箱为纯前端函数：BATNA 差额 = 备选 − 现职；复利终值 = 本金 × (1 + 年化)^年限；看涨期权到期盈亏 = max(标的价格 − 行权价, 0) − 权利金（盈亏平衡点 = 行权价 + 权利金）；时间预算 = 每周小时 × 周数 后按 0.5/0.3/0.2 权重拆分。复利计算中年限 ≤0 拒绝并提示「年限需 ≥1」；年化 >1000% 或年限 >80 提示超出合理范围并附风险注记，但仍按公式计算。

## 部署（GitHub Pages）

- 构建产物 `dist/` 为纯静态站点，`base './'` + HashRouter，可部署在任意子路径。
- 发布流程：`.github/workflows/deploy.yml` 在 push 到 `main` 时执行 `npm ci && npm test && npm run build`，由 `actions/upload-pages-artifact` + `actions/deploy-pages` 发布 `dist/`；PR 只跑校验不部署。
- 站点地址：`https://ProMatheus-ltsc.github.io/growth-learning-path/`（仓库公开，Pages 站点公开）。
- 访问控制：GitHub Pages 为公开静态托管，无登录拦截；如需限制访问，需在网关层（如 Cloudflare Access）另行处理，不在仓库内实现。
- 本地可用 `npm run preview` 验证构建物；E2E 在 4173 端口自动完成 build + preview。

## 权限与隐私合规

- **访问权限**：仓库公开，站点公开托管于 GitHub Pages，任何人拿到链接均可访问；站点无账号体系，不发布到知乎/公众号等外部平台。
- **数据权限**：站点无服务端账号体系、无埋点、无外部请求，不采集任何用户数据；学习进度只写本机浏览器 IndexedDB，清除站点数据即清空。
- **内容权限**：来源语雀快照必须脱敏，去除真实姓名、联系方式、账户/持仓/资产数字、家庭住址与身份证等字段；家庭成员称呼不得与真实姓名同时出现。
- **内容边界**：站点只提供教育学习内容，不提供具体投资建议、心理治疗或法律意见，不接券商、不交易，也不代替用户做不可逆决策。
- **站点免责声明**：所有页面页脚固定展示「本站内容仅用于教育学习，不构成投资建议、心理治疗或法律意见；不提供具体买卖指令，也不替代你的独立判断。」
- **拒用词扫描**：`content/privacy-deny.txt` 维护公司/项目专名（大小写不敏感），`npm run privacy:check` 扫描 `content/**` 与 `public/content/growth/**`，命中即失败；教学算例中的金额仅可在同一行带 `privacy-allow` 标记时豁免。

## 排障与故障排查

| 现象 | 处理 |
|---|---|
| 页面顶部出现「存储降级」提示 | 浏览器禁用 IndexedDB（隐私模式/配额），进度只在内存中，刷新即丢；换普通窗口或清理站点数据后重试 |
| 模块页显示「数据加载失败」降级页 | 未运行 `npm run content:build` 或模块 JSON 缺失；重跑构建并刷新 |
| E2E 端口占用 | `playwright.config.ts` 使用 4173 `--strictPort`，先释放该端口 |
| `content:check` 报配额不足 | lesson YAML 的 nodes/questions/subjectives/tasks 少于 depth 配额，补内容后重跑 |
| `pack` 报 checksum 或模块数不一致 | 先 `npm run content:build` 再 `npm run pack`，不要手改生成物 |
| 侧边栏只显示首页与 5 个功能入口 | `loadCurriculum()` 或 `curriculum.json` 加载失败；重跑 `npm run content:build` 并检查浏览器网络面板中 `curriculum.json` 返回 200 |
| 访问不存在的模块路由出现「模块信息不可用」 | 预期降级而非白屏：ModuleChrome 对不存在的课题或模块渲染空态并提供返回课题页/返回首页链接 |
| 学页在 375px 视口出现横向滚动 | 检查 `.markdown-body` 的 `pre`/`table` 是否保留滚动包裹、网格子项是否缺少 `min-w-0`；运行 `layout-visual.spec.ts` 复现 |
| 学页仍为单列或目录未固定在左侧 | 确认视口宽度达到 `md` 断点（≥768px）；`node-toc` 需 `md:sticky md:top-4 md:self-start`，`node-article` 需 `min-w-0` |
| 阶段页出现两个阶段导航或旧头部 | `src/pages` 不允许残留 `StageNav`；`grep -R "StageNav" src/pages` 应无输出，五页统一由 ModuleChrome 提供外壳 |

## 自检

交付前按顺序执行以下自检，任一失败即阻断：

- 内容与隐私：`npm test` 依次执行 `content:build`、`content:check --all`、`privacy:check --all` 与 `vitest run`，内容配额、AI 档位单向性、脱敏与拒用词必须全部通过。
- 契约：`node scripts/verify-contract.mjs` 用 JSON Schema 校验 `content-pack.json`，退出码必须为 0。
- 构建：`npm run build` 执行 `tsc -b && vite build`，类型检查与产物生成必须零错误；离线自检可使用 `HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 npm run build`。
- E2E：`npm run test:e2e` 运行全量 Playwright 用例（30 条），覆盖既有业务链路与布局对齐用例。
- 布局专项：`layout-nav.spec.ts`、`module-chrome.spec.ts`、`learn-two-column.spec.ts`、`layout-visual.spec.ts`、`layout-negative.spec.ts` 分别验证分组侧边栏、ModuleChrome、学页两栏与负向路由不白屏。
- 结构自检：`grep -R "StageNav" src/pages` 应无输出；`grep -n "markdown-body" src/index.css src/pages/ModuleLearn.tsx src/pages/Subjective.tsx` 应命中；`src/App.tsx` 必须保留 `loadCurriculum` 调用。
- 完整自检命令清单：

```bash
npm run content:build
npm run content:check -- --all
npm run privacy:check
npm run pack
node scripts/verify-contract.mjs
npm test
npm run build
npx playwright test
```

## 验收口径

- `npm test`、`node scripts/verify-contract.mjs`、`npm run build` 退出码均为 0。
- `npx playwright test` 覆盖 golden path、AI 地图、工具箱、进度导出导入、统计雷达/打卡日历、空题库/语音降级、术语聚合、未知路由提示，以及布局对齐 15 条用例（TC-001~TC-015）对应断言。
- `npm run privacy:check` 与 `npm run pack` 退出码为 0，`content-pack.json` checksum 可复算。
- README 有效正文（去代码块、长度 ≥6 的非空行）不少于 120 行，并包含安装、权限、排障、目录、自检五个章节标题。
