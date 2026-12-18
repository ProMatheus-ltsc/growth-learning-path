# 内容体系重构（7 课题 / 24 模块 / 170 节点）实施计划

> **历史文档（2026-12-18 注）**：本计划是 2026-12-17 内容重构当时的实施计划；2026-12-18 已移除 i4 量化课（相关材料由独立的量化课程维护），现行骨架为 7 课题 / 22 模块 / 156 节点，以 `content/curriculum.yaml` 为准。正文保留当时的执行记录，不再回改。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把站点课程从 6 课题 / 23 模块 / 152 节点重构为 7 课题 / 24 模块 / 170 节点（新增 `business`；旧 c4 并入 l3、旧 c5 拆入 f2/f3/f4、旧 f4 与旧 i4 的副业营销拆入 b1/b2/b3、i4 重建为量化投研），170/170 节点具备五段式 `humanGuide` 与 ≥3 道带 `nodeId` 的题，站点进度 v1→v2 无损迁移，Agent 路由/内容包/fixtures 同步到 7 域 24 模块。

**Architecture:** 站点先改底座（`src/lib/progressMigration.ts` 纯函数 + `src/storage.ts` v2 自动迁移 + `content-check.mjs` 两条硬门 + schema/types/UI），再做快照治理（26 条 `git mv` + 1 条删除 + 14 篇回填 + 重写 INDEX），随后并行子代理按模块重写节点正文/五段 `humanGuide`/题目（只改各自 lesson YAML），主会话最后重写 `curriculum.yaml`、删 `c4/c5` lesson、重建 INDEX 与 `public/content` 生成物，全量校验后 push → Aone CI；站点上线后再改 Agent 仓（路由表、`progress.py` v2 校验、重建 pack/manual/lessons、24 张场景卡、文档与测试）并同步 v2 进度。迁移是幂等纯函数：`migrateProgress(tables)` 由 `storage` 在首次初始化后端与导入 v1 导出时自动调用，settings 写 `progressMigration: 2` 后 no-op。

**Tech Stack:** TypeScript + React + Vite + IndexedDB(idb) + Vitest + Playwright；Node ESM 脚本（js-yaml、JSON Schema）；Python 3 标准库 + pytest。

**Spec:** `docs/superpowers/specs/2026-12-17-content-restructure-design.md`（站点仓 `growth-learning-path` commit `720bfab`）

## Global Constraints

- 两个仓库：站点 `$SITE = /Users/liyunfei/IdeaProjects/growth-learning-path`，Agent `$AGENT = /Users/liyunfei/IdeaProjects/growth-learning-agent`。Bash cwd 每次重置到 `$AGENT`，**所有站点命令必须以 `cd /Users/liyunfei/IdeaProjects/growth-learning-path && ...` 开头**。
- Git：只用精确路径 `git add <file...>`，**禁止 `git add -A` / `git add .`**；禁止 `git push --force`；禁止修改 git config；禁止 `--no-verify`；**并行子代理不做任何 git 操作**（由主会话统一 add/commit）；push 与部署必须当次停下向用户确认（Task 18、Task 23）。
- 隐私：站点内容不得写入个人金额/经历/姓名/联系方式；`node scripts/privacy-check.mjs --all` 必须通过。denyTerms：`阿里巴巴 阿里 蚂蚁 支付宝 阿里云 淘宝 天猫 Lazada LazPay Antom AliExpress 钉钉`；另禁 `\d+(\.\d+)?\s*万`、`\d{6,}`、手机号、email、`(持仓|成本价|账户余额|总资产|收益率\s*\d)`、`(总资产|家庭住址|身份证)`、家庭成员称呼+姓名。
- 站点学习必须由用户本人完成：不得代用户做题、标已读或写站点进度；Agent 的 done 只通过站点导出 `python3 scripts/growth_learning.py progress sync-site --file <export> --confirm` 同步。
- 不触碰用户个人进度：Agent 仓 `state/progress.json` 只读；浏览器 IndexedDB 只由 e2e 临时上下文造数。
- 所有站点 lesson 的 `module` 字段必须等于文件名 `<mid>`；`content/lessons/<subject>/<mid>.yaml` 的 subject 目录必须与 curriculum 的 `subjectId` 一致。
- **GATE（单模块 lesson 契约校验，在 curriculum 尚未重写前也成立）**——每个内容任务完成后对改过的每个模块执行：

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/<subject>/<mid>.yaml <depth> <aiTier>
```

  说明：`depth/aiTier` 用该模块在「模块元数据表」里的值；`enforceQuota: false` 是因为 GATE 在 curriculum 重写前执行且只看节点体例/sourceRefs/题。配额（deep `[8,48,6,3]`、standard `[6,36,5,2]`、overview `[4,20,3,1]`，顺序 nodes/questions/subjectives/tasks）与 `--module <mid>` 在 Task 11 之后由 `node scripts/content-check.mjs --module <mid>` 复核。
- **节点体例模板**（所有新增/重写节点必须满足；`humanGuide` 四标记按序且段间非空）：

```yaml
  - id: c1-n1
    seq: 1
    title: 标题
    durationMin: 12
    content: |
      要点一（判断/结论）
      要点二（方法/步骤）
      要点三（反例/边界）
      要点四（动作）
    humanGuide: |
      **为什么必须由人掌握**：……（为什么 AI 做不了这一判断，1–2 句）

      **要练到什么程度**
      - 可观察的标准 1（带场景、带证据）
      - 可观察的标准 2
      - 可观察的标准 3

      **常见误区**：……（2–3 个典型错误，用分号分隔）
      **自检**：……（一句能当场验证自己的问题）
    aiTier: human            # 可选；不得比模块 aiTier 更代劳（TIER_ORDER: human=0 < collaborate=1 < delegate=2）
    aiRole:
      aiDoes:
        - 具体可交给 AI 的动作
      humanMust:
        - 现场识别对方情绪与关系风险
        - 决定当下沟通还是换时间再谈
      verify:
        - 可观察的验收标准
      prompt: |
        给 AI 的提示词模板，含 {{role}} 等占位
    sourceRefs:
      - content/sources/<subject>/<文件>.md
```

- **题目体例**（每节点 ≥3 道带 `nodeId` 的题；题 `id` 形如 `<mid>-q<n>`，模块内唯一）：

```yaml
  - id: c1-q1
    type: single            # single | multiple | boolean；boolean 必须恰好 2 个选项
    nodeId: c1-n1
    stem: 题干
    options: ["A", "B", "C", "D"]
    answer: [1]             # 0 起始的选项下标
    explanation: 解析（每题必填）
    aiTier: human
  - id: c1-q2
    type: boolean
    nodeId: c1-n1
    stem: …判断题题干
    options: ["对", "错"]
    answer: [0]
    explanation: …
    aiTier: human
    isEnglish: true         # deep 模块至少 2 道 isEnglish=true 的英语题（可复用现有题）
```

- 模块元数据表（唯一事实来源，Task 11 写入 `content/curriculum.yaml`；所有模块 `passScore: 80`、`quizDrawSize: 10`、`contentStatus: full`，课题顺序即下表顺序）：

| 课题 | 模块 | 标题 | depth | aiTier | weight | 节点数 | 变更 |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| communication | c1 | 沟通基本功与识人 | deep | collaborate | 1.5 | 8 | 不变；补 n4–n8 humanGuide |
| communication | c2 | 影响力·情商·说服 | deep | human | 1.5 | 8 | 不变；补 8 节点 humanGuide |
| communication | c3 | 谈判与博弈 | deep | human | 1.5 | 9 | n7 改名；+n9；13 refs |
| leadership | l1 | 领导力基本功 | deep | human | 1.5 | 8 | 不变；补 8 节点 humanGuide |
| leadership | l2 | 团队冲突与激励 | standard | human | 1 | 6 | 不变；补 6 节点 humanGuide |
| leadership | l3 | 向上管理与职场协作 | deep | collaborate | 1.5 | 10 | 旧 l3 + 旧 c4 合并，升 deep，10 refs |
| metacognition | m1 | 学习·练习·多角色切换 | standard | human | 1 | 6 | 不变；补 6 节点 humanGuide |
| metacognition | m2 | 系统思维与复杂决策 | standard | human | 1 | 6 | 不变；m2-n6 综合框架；补 humanGuide |
| metacognition | m3 | AI 时代核心能力 | standard | collaborate | 1 | 6 | 不变；m3-n6 综合框架；补 humanGuide |
| career | j1 | 简历与 JD 匹配 | deep | collaborate | 1.5 | 8 | 不变；补 humanGuide |
| career | j2 | 市场分析与岗位选择 | standard | collaborate | 1 | 6 | 不变；补 humanGuide |
| career | j3 | 面试题库与实战 | deep | human | 1.5 | 8 | j3-n2 补题到 ≥3；补 humanGuide |
| career | j4 | 能力评估与学习安排 | standard | human | 1 | 6 | j4-n5/n6 补题到 ≥3；补 humanGuide |
| investing | i1 | 投资体系与自我认知 | deep | human | 1.5 | 8 | n2 吸收旧 i4-n4；n8 吸收旧 i4-n1；补 humanGuide |
| investing | i2 | 期权与可转债 | standard | collaborate | 1 | 6 | 不变；补 humanGuide |
| investing | i3 | 美股与全球配置 | standard | collaborate | 1 | 6 | 移出 5 篇量化（7 refs）；i3-n6 补题；补 humanGuide |
| investing | i4 | 量化投研与策略工程 | standard | collaborate | 1 | 6 | 全新 6 节点 17 refs |
| family | f1 | 家庭管理与沟通 | deep | human | 1.5 | 8 | 不变；补 humanGuide |
| family | f2 | 原生家庭与自我成长 | standard | human | 1 | 10 | 重组 10 节点 12 refs |
| family | f3 | 婚恋案例与决策 | standard | human | 1 | 7 | n6 合并旧 c5-n5；+n7；10 refs；补 humanGuide |
| family | f4 | 亲密关系与婚后经营 | standard | human | 1 | 6 | 全新 6 节点 5 refs |
| business | b1 | 副业选择与变现路径 | standard | collaborate | 1 | 6 | 新增 6 节点 5 refs |
| business | b2 | 营销与内容增长 | standard | delegate | 1 | 6 | 新增 6 节点 7 refs |
| business | b3 | 销售与创业路径 | standard | human | 1 | 6 | 新增 6 节点 3 refs |

- 题目 id 规则（防冲突，spec §3.1.4）：**未重组模块**（c1、c2、l1、l2、m1、m2、m3、j1、j2、j3、j4、i1、i2、i3、f1、c3-n1~n8、f3-n1~n6）不重排既有题 id，新题从该模块现有最大题号 +1 起追加；**重组/新增模块**（l3、f2、f4、i4、b1、b2、b3）题 id 从 `<mid>-q1` 起按新节点顺序编号。
- **资源预检**（已由计划核实的现状）：旧 152 节点仅 24 个有 `humanGuide`（17 完整；7 个不完整：c1-n4、c1-n5、c1-n6、c1-n7、c1-n8、c4-n6→l3-n10、c5-n6→f2-n10）；命题 <3 的旧节点仅 l3-n2(2)、l3-n3(1)、j3-n2(1)、j4-n5(2)、j4-n6(1)、i3-n6(2)（l3-n2/n3 随 l3 重组重建，其余 4 个在 Task 14–16 追加）；**全部旧题已有 `nodeId`**（0 道缺）。

---

## File Structure

### 站点仓 `growth-learning-path`

| 文件 | 动作 | 任务 |
| --- | --- | --- |
| `src/lib/progressMigration.ts` | 新建：纯函数 `migrateProgress` + 映射常量 + 归档合并 | T1 |
| `tests/progress-migration.test.ts` | 新建：纯函数 7 用例 + storage 接入 3 用例 | T1、T2 |
| `src/storage.ts` | 改：`PROGRESS_SCHEMA_VERSION=2`、`parseProgressExport` 接受 1/2、两后端 `migrate()`、`createProgressStore` 自动迁移与 `migrate` 方法 | T2 |
| `tests/storage.test.mjs` | 改：导出 schemaVersion 断言 1→2 | T2 |
| `tests/e2e/progress-roundtrip.spec.ts` | 改：L138 `toBe(1)`→`toBe(2)` | T2 |
| `tests/e2e/progress-migration.spec.ts` | 新建：v1 IndexedDB 造数 → 自动迁移 → 导出 v2 断言 | T2 |
| `scripts/content-check.mjs` | 改：`checkHumanGuide`、`MIN_QUESTIONS_PER_NODE=3`、题必须带 nodeId、覆盖检查移出 `enforceQuota`、7/24、`--require-24` | T3 |
| `scripts/export-pack.mjs` | 改：`EXPECTED_MODULES = 24`、头注释 23→24 | T3 |
| `schemas/curriculum.schema.json` | 改：7 课题、`business` enum、描述 | T3 |
| `schemas/content-pack.schema.json` | 改：`maxItems: 24` | T3 |
| `content/lessons/communication/c1.yaml` | 改：n4–n8 `humanGuide` 补段 | T3 |
| `tests/content.test.mjs` | 改：覆盖断言 ≥3 + 新增 5 个反例用例 | T3 |
| `src/types.ts` | 改：`SubjectId` 加 `'business'` | T4 |
| `src/App.tsx` | 改：`SUBJECT_ICONS.business` | T4 |
| `src/lib/subjectColor.ts` | 改：`SUBJECT_COLORS.business` | T4 |
| `src/pages/Home.tsx` | 改：`PATH_PLANS` a/b/c 与「七个课题」 | T4 |
| `content/sources/communication/c3-*.md`（6 篇） | 新建：语雀回填 | T5 |
| `content/sources/business/b3-*.md`（2 篇） | 新建（含 `content/sources/business/` 目录） | T5 |
| `content/sources/family/f2-*.md`（4 篇） | 新建：语雀回填 | T5 |
| `content/sources/family/f3-东亚与英美民法典区别.md` | 新建：语雀回填 | T5 |
| `content/sources/family/f4-婚姻问题.md` | 新建：语雀回填 | T5 |
| `content/sources/**`（26 条移动 + 1 删除） | `git mv` / `git rm` + 引用路径替换 | T6 |
| `content/lessons/communication/c3.yaml`、`content/lessons/leadership/l3.yaml` | 改：重写/合并 | T7 |
| `content/lessons/investing/i1.yaml`、`investing/i4.yaml`、`business/b1.yaml` | 改/新建 | T8 |
| `content/lessons/business/b2.yaml`、`business/b3.yaml` | 新建 | T9 |
| `content/lessons/family/f2.yaml`、`f3.yaml`、`f4.yaml` | 改/重建 | T10 |
| `content/curriculum.yaml` | 重写：7/24/170 元数据 + sourceRefs | T11 |
| `content/lessons/communication/c4.yaml`、`c5.yaml` | `git rm` | T11 |
| `content/sources/INDEX.md` | 重写 | T11 |
| `content/lessons/communication/c2.yaml`、`leadership/l1.yaml`、`l2.yaml` | 改：humanGuide 五段补齐 | T12 |
| `content/lessons/metacognition/m1.yaml`、`m2.yaml`、`m3.yaml` | 改：humanGuide 补齐（m2-n6/m3-n6 综合框架） | T13 |
| `content/lessons/career/j1.yaml`、`j2.yaml`、`j3.yaml` | 改：humanGuide + j3-n2 补题 | T14 |
| `content/lessons/career/j4.yaml`、`investing/i2.yaml` | 改：humanGuide + j4-n5/n6 补题 | T15 |
| `content/lessons/investing/i3.yaml`、`family/f1.yaml` | 改：humanGuide + i3-n6 补题 + 清理量化引用 | T16 |
| `tests/e2e/layout-nav.spec.ts`、`tests/e2e/shared-core-shell.spec.ts` | 改：7 课题标题 + 24 模块 | T17 |
| `README.md` | 改：7 课题 24 模块、`--require-24`、schemaVersion 2 迁移说明 | T17 |

### Agent 仓 `growth-learning-agent`

| 文件 | 动作 | 任务 |
| --- | --- | --- |
| `scripts/growthlab/__init__.py` | 改：SUBJECTS 7、SUBJECT_TITLES、MODULES 24 | T19 |
| `scripts/growthlab/content_pack.py` | 改：24、七域摘要、路由约定文本 | T19 |
| `scripts/growth_learning.py` | 改：selftest 24/7 断言与文案、CLI description | T19 |
| `scripts/growthlab/progress.py` | 改：`SITE_SCHEMA_VERSION=2`、v1 明确报错 | T19 |
| `fixtures/progress/site-export-sample.json` | 改：`schemaVersion: 2` | T19 |
| `fixtures/pack/content-pack.json` | 重建 24 模块（body=站点 lesson manual） | T20 |
| `knowledge/growth/*.md`、`knowledge/growth/index.md`、`knowledge/_source/pack.manifest.json` | 由 `import-content` 重生成；`git rm knowledge/growth/c4.md knowledge/growth/c5.md` | T20 |
| `fixtures/site/lessons.json` | 由 `sync_site_lessons.py` 重建 | T20 |
| `fixtures/scenarios/communication/c4-f1.yaml`、`c5-f1.yaml` | `git rm` | T21 |
| `fixtures/scenarios/business/b1-f1.yaml`、`b2-f1.yaml`、`b3-f1.yaml` | 新建 | T21 |
| `fixtures/scenarios/leadership/l3-f1.yaml`、`family/f2-f1.yaml`、`family/f3-f1.yaml`、`family/f4-f1.yaml`、`investing/i4-f1.yaml` | 改 | T21 |
| `agents/growth-coach.md`、`skills/growth-coaching/SKILL.md`、`.qoder-plugin/plugin.json`、`README.md` | 改：六域→七域、23→24、路由与模块名 | T21 |
| `tests/test_cli.py`、`tests/test_units.py` | 改：24/7 断言、business 路由、v1 拒绝、新场景卡 | T22 |

---

### Task 1: 进度 v1→v2 纯函数迁移模块

**Files:**
- Create: `src/lib/progressMigration.ts`
- Create: `tests/progress-migration.test.ts`

**Interfaces:**
- Consumes: `ProgressTables`、`QuizRecord`、`SubjectiveRecord`、`TaskRecord`（`src/storage.ts` L122–178 已存在，仅 `import type`，不产生运行时循环依赖）
- Produces:
  - `PROGRESS_MIGRATION_KEY = 'progressMigration'`、`PROGRESS_MIGRATION_VERSION = 2`、`LEGACY_RECORDS_KEY = 'legacyRecords:v1'`、`READ_NODES_PREFIX = 'readNodes:'`
  - `LEGACY_MODULE_KEYS: readonly ['communication/c4', 'communication/c5', 'leadership/l3', 'family/f2', 'family/f4', 'investing/i4']`
  - `LegacyModuleKey = (typeof LEGACY_MODULE_KEYS)[number]`
  - `READ_NODE_MIGRATION_MAP: Record<LegacyModuleKey, Record<string, string>>`
  - `LegacyRecordsArchive { quizRecords: QuizRecord[]; subjectives: SubjectiveRecord[]; tasksRecords: TaskRecord[] }`
  - `ProgressMigrationResult { tables: ProgressTables; changed: boolean }`
  - `migrateProgress(tables: ProgressTables): ProgressMigrationResult`

- [ ] **Step 1: 写失败测试 `tests/progress-migration.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import {
  LEGACY_MODULE_KEYS,
  READ_NODE_MIGRATION_MAP,
  migrateProgress,
} from '../src/lib/progressMigration';
import type { ProgressTables } from '../src/storage';

function emptyTables(): ProgressTables {
  return { settings: [], quizRecords: [], subjectives: [], tasksRecords: [], checkins: [] };
}

function settingValue(tables: ProgressTables, key: string): unknown {
  return tables.settings.find((item) => item.key === key)?.value;
}

function expectIds(actual: unknown, expected: string[]): void {
  expect(Array.isArray(actual)).toBe(true);
  const ids = actual as string[];
  expect(new Set(ids)).toEqual(new Set(expected));
  expect(ids.length).toBe(expected.length);
}

describe('progressMigration: READ_NODE_MIGRATION_MAP', () => {
  it('覆盖 6 个旧模块，映射数量为 6/6/6/6/6/4', () => {
    expect(LEGACY_MODULE_KEYS).toEqual([
      'communication/c4',
      'communication/c5',
      'leadership/l3',
      'family/f2',
      'family/f4',
      'investing/i4',
    ]);
    expect(
      LEGACY_MODULE_KEYS.map((key) => Object.keys(READ_NODE_MIGRATION_MAP[key]).length),
    ).toEqual([6, 6, 6, 6, 6, 4]);
  });

  it('leadership/l3 与 communication/c4 合并为 l3 的 10 个节点', () => {
    const tables = emptyTables();
    tables.settings.push(
      { key: 'readNodes:leadership/l3', value: ['l3-n1', 'l3-n4'] },
      { key: 'readNodes:communication/c4', value: ['c4-n1', 'c4-n2', 'c4-n4'] },
    );
    const result = migrateProgress(tables);
    expect(result.changed).toBe(true);
    expectIds(settingValue(result.tables, 'readNodes:leadership/l3'), ['l3-n1', 'l3-n7', 'l3-n3', 'l3-n5']);
    expect(settingValue(result.tables, 'readNodes:communication/c4')).toBeUndefined();
    expect(settingValue(result.tables, 'progressMigration')).toBe(2);
  });

  it('family/f4 与 investing/i4 拆分只继承主点', () => {
    const tables = emptyTables();
    tables.settings.push(
      { key: 'readNodes:family/f4', value: ['f4-n5', 'f4-n6'] },
      { key: 'readNodes:investing/i4', value: ['i4-n2', 'i4-n3'] },
    );
    const result = migrateProgress(tables);
    expect(result.changed).toBe(true);
    expectIds(settingValue(result.tables, 'readNodes:business/b1'), ['b1-n1', 'b1-n3', 'b1-n5']);
    expectIds(settingValue(result.tables, 'readNodes:business/b2'), ['b2-n5']);
  });

  it('拆分并入同名已有键时保留旧已读', () => {
    const tables = emptyTables();
    tables.settings.push(
      { key: 'readNodes:investing/i1', value: ['i1-n1'] },
      { key: 'readNodes:investing/i4', value: ['i4-n1', 'i4-n4'] },
      { key: 'readNodes:family/f3', value: ['f3-n1'] },
      { key: 'readNodes:communication/c5', value: ['c5-n5', 'c5-n6'] },
      { key: 'readNodes:family/f2', value: ['f2-n2', 'f2-n4'] },
    );
    const result = migrateProgress(tables);
    expectIds(settingValue(result.tables, 'readNodes:investing/i1'), ['i1-n1', 'i1-n8', 'i1-n2']);
    expectIds(settingValue(result.tables, 'readNodes:family/f3'), ['f3-n1', 'f3-n6']);
    expectIds(settingValue(result.tables, 'readNodes:family/f2'), ['f2-n5', 'f2-n7', 'f2-n10']);
    expect(settingValue(result.tables, 'readNodes:communication/c5')).toBeUndefined();
  });

  it('未知旧节点丢弃，迁移后幂等', () => {
    const tables = emptyTables();
    tables.settings.push({ key: 'readNodes:communication/c5', value: ['c5-n1', 'c5-n99'] });
    const first = migrateProgress(tables);
    expect(first.changed).toBe(true);
    expectIds(settingValue(first.tables, 'readNodes:family/f4'), ['f4-n3']);
    expect(settingValue(first.tables, 'readNodes:communication/c5')).toBeUndefined();
    const second = migrateProgress(first.tables);
    expect(second.changed).toBe(false);
    expect(second.tables).toBe(first.tables);
  });

  it('无旧键与旧模块记录时原样返回且不写 marker', () => {
    const tables = emptyTables();
    tables.settings.push({ key: 'path', value: 'b' });
    const result = migrateProgress(tables);
    expect(result.changed).toBe(false);
    expect(result.tables).toBe(tables);
    expect(settingValue(result.tables, 'progressMigration')).toBeUndefined();
  });

  it('旧模块学习记录归档到 legacyRecords:v1 且按 id 去重，checkins 原样', () => {
    const tables = emptyTables();
    tables.settings.push({
      key: 'legacyRecords:v1',
      value: {
        quizRecords: [
          {
            id: 'old-q',
            module: 'communication/c4',
            score: 80,
            passScore: 80,
            passed: true,
            questionIds: [],
            createdAt: '2026-12-01T00:00:00.000Z',
          },
        ],
        subjectives: [],
        tasksRecords: [],
      },
    });
    tables.quizRecords.push(
      {
        id: 'old-q',
        module: 'communication/c4',
        score: 80,
        passScore: 80,
        passed: true,
        questionIds: [],
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'new-q',
        module: 'communication/c5',
        score: 90,
        passScore: 80,
        passed: true,
        questionIds: [],
        createdAt: '2026-12-02T00:00:00.000Z',
      },
      {
        id: 'keep-q',
        module: 'communication/c1',
        score: 100,
        passScore: 80,
        passed: true,
        questionIds: [],
        createdAt: '2026-12-03T00:00:00.000Z',
      },
    );
    tables.subjectives.push({
      id: 'sub-1',
      module: 'leadership/l3',
      itemId: 'l3-s1',
      checkedPoints: [],
      note: '',
      score: 1,
      createdAt: '2026-12-01T00:00:00.000Z',
    });
    tables.tasksRecords.push({
      id: 'task-1',
      module: 'investing/i4',
      taskId: 'i4-t1',
      deliverables: '',
      createdAt: '2026-12-01T00:00:00.000Z',
    });
    tables.checkins.push({ date: '2026-12-15', modules: ['communication/c5'] });

    const result = migrateProgress(tables);
    expect(result.tables.quizRecords.map((item) => item.id)).toEqual(['keep-q']);
    expect(result.tables.subjectives).toEqual([]);
    expect(result.tables.tasksRecords).toEqual([]);
    const archive = settingValue(result.tables, 'legacyRecords:v1') as {
      quizRecords: Array<{ id: string }>;
      subjectives: Array<{ id: string }>;
      tasksRecords: Array<{ id: string }>;
    };
    expect(archive.quizRecords.map((item) => item.id)).toEqual(['old-q', 'new-q']);
    expect(archive.subjectives.map((item) => item.id)).toEqual(['sub-1']);
    expect(archive.tasksRecords.map((item) => item.id)).toEqual(['task-1']);
    expect(result.tables.checkins).toBe(tables.checkins);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && npx vitest run tests/progress-migration.test.ts`
Expected: FAIL，报错无法解析 `../src/lib/progressMigration`。

- [ ] **Step 3: 写实现 `src/lib/progressMigration.ts`**

```ts
import type { ProgressTables, QuizRecord, SubjectiveRecord, TaskRecord } from '../storage';

export const PROGRESS_MIGRATION_KEY = 'progressMigration';
export const PROGRESS_MIGRATION_VERSION = 2;
export const LEGACY_RECORDS_KEY = 'legacyRecords:v1';
export const READ_NODES_PREFIX = 'readNodes:';

export const LEGACY_MODULE_KEYS = [
  'communication/c4',
  'communication/c5',
  'leadership/l3',
  'family/f2',
  'family/f4',
  'investing/i4',
] as const;

export type LegacyModuleKey = (typeof LEGACY_MODULE_KEYS)[number];

export const READ_NODE_MIGRATION_MAP: Record<LegacyModuleKey, Record<string, string>> = {
  'leadership/l3': {
    'l3-n1': 'l3-n1',
    'l3-n2': 'l3-n2',
    'l3-n3': 'l3-n3',
    'l3-n4': 'l3-n7',
    'l3-n5': 'l3-n8',
    'l3-n6': 'l3-n9',
  },
  'communication/c4': {
    'c4-n1': 'l3-n3',
    'c4-n2': 'l3-n3',
    'c4-n3': 'l3-n4',
    'c4-n4': 'l3-n5',
    'c4-n5': 'l3-n6',
    'c4-n6': 'l3-n10',
  },
  'communication/c5': {
    'c5-n1': 'f4-n3',
    'c5-n2': 'f4-n2',
    'c5-n3': 'f4-n4',
    'c5-n4': 'f4-n5',
    'c5-n5': 'f3-n6',
    'c5-n6': 'f2-n10',
  },
  'family/f2': {
    'f2-n1': 'f4-n6',
    'f2-n2': 'f2-n5',
    'f2-n3': 'f2-n6',
    'f2-n4': 'f2-n7',
    'f2-n5': 'f2-n8',
    'f2-n6': 'f2-n9',
  },
  'family/f4': {
    'f4-n1': 'b2-n1',
    'f4-n2': 'b2-n2',
    'f4-n3': 'b2-n3',
    'f4-n4': 'b2-n4',
    'f4-n5': 'b1-n1',
    'f4-n6': 'b2-n5',
  },
  'investing/i4': {
    'i4-n1': 'i1-n8',
    'i4-n2': 'b1-n3',
    'i4-n3': 'b1-n5',
    'i4-n4': 'i1-n2',
  },
};

export interface LegacyRecordsArchive {
  quizRecords: QuizRecord[];
  subjectives: SubjectiveRecord[];
  tasksRecords: TaskRecord[];
}

export interface ProgressMigrationResult {
  tables: ProgressTables;
  changed: boolean;
}

const NODE_MODULE: Record<string, string> = {
  l3: 'leadership/l3',
  f2: 'family/f2',
  f3: 'family/f3',
  f4: 'family/f4',
  i1: 'investing/i1',
  b1: 'business/b1',
  b2: 'business/b2',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.length > 0 && !ids.includes(item)) ids.push(item);
  }
  return ids;
}

function readRecordList<T extends { id: string }>(value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is T => isRecord(item) && typeof item.id === 'string');
}

function mergeById<T extends { id: string }>(previous: T[], incoming: T[]): T[] {
  const merged = new Map<string, T>();
  for (const item of previous) merged.set(item.id, item);
  for (const item of incoming) merged.set(item.id, item);
  return [...merged.values()];
}

function mergeLegacyArchive(previous: unknown, incoming: LegacyRecordsArchive): LegacyRecordsArchive {
  const base = isRecord(previous) ? previous : {};
  return {
    quizRecords: mergeById(readRecordList<QuizRecord>(base.quizRecords), incoming.quizRecords),
    subjectives: mergeById(readRecordList<SubjectiveRecord>(base.subjectives), incoming.subjectives),
    tasksRecords: mergeById(readRecordList<TaskRecord>(base.tasksRecords), incoming.tasksRecords),
  };
}

export function migrateProgress(tables: ProgressTables): ProgressMigrationResult {
  if (
    tables.settings.some(
      (item) => item.key === PROGRESS_MIGRATION_KEY && item.value === PROGRESS_MIGRATION_VERSION,
    )
  ) {
    return { tables, changed: false };
  }

  const legacyReadNodes = new Map<LegacyModuleKey, string[]>();
  for (const key of LEGACY_MODULE_KEYS) {
    const found = tables.settings.find((item) => item.key === `${READ_NODES_PREFIX}${key}`);
    if (found) legacyReadNodes.set(key, readIds(found.value));
  }

  const legacyKeys = new Set<string>(LEGACY_MODULE_KEYS);
  const legacyQuiz = tables.quizRecords.filter((record) => legacyKeys.has(record.module));
  const legacySubjectives = tables.subjectives.filter((record) => legacyKeys.has(record.module));
  const legacyTasks = tables.tasksRecords.filter((record) => legacyKeys.has(record.module));

  const hasLegacy =
    legacyReadNodes.size > 0 ||
    legacyQuiz.length > 0 ||
    legacySubjectives.length > 0 ||
    legacyTasks.length > 0;
  if (!hasLegacy) return { tables, changed: false };

  const pending = new Map<string, string[]>();
  for (const key of LEGACY_MODULE_KEYS) {
    const ids = legacyReadNodes.get(key);
    if (!ids) continue;
    const mapping = READ_NODE_MIGRATION_MAP[key];
    for (const oldId of ids) {
      const newId = mapping[oldId];
      if (!newId) continue;
      const moduleKey = NODE_MODULE[newId.replace(/-n\d+$/, '')];
      if (!moduleKey) continue;
      const bucket = pending.get(moduleKey) ?? [];
      if (!bucket.includes(newId)) bucket.push(newId);
      pending.set(moduleKey, bucket);
    }
  }

  const settings: ProgressTables['settings'] = [];
  for (const item of tables.settings) {
    if (item.key === LEGACY_RECORDS_KEY || item.key === PROGRESS_MIGRATION_KEY) continue;
    if (item.key.startsWith(READ_NODES_PREFIX)) {
      const moduleKey = item.key.slice(READ_NODES_PREFIX.length);
      if (legacyKeys.has(moduleKey)) continue;
      const extra = pending.get(moduleKey);
      if (extra) {
        pending.delete(moduleKey);
        const merged = readIds(item.value);
        for (const id of extra) if (!merged.includes(id)) merged.push(id);
        settings.push({ key: item.key, value: merged });
        continue;
      }
    }
    settings.push(item);
  }
  for (const [moduleKey, ids] of pending) {
    if (ids.length > 0) settings.push({ key: `${READ_NODES_PREFIX}${moduleKey}`, value: ids });
  }

  const previousArchive = tables.settings.find((item) => item.key === LEGACY_RECORDS_KEY)?.value;
  settings.push({
    key: LEGACY_RECORDS_KEY,
    value: mergeLegacyArchive(previousArchive, {
      quizRecords: legacyQuiz,
      subjectives: legacySubjectives,
      tasksRecords: legacyTasks,
    }),
  });
  settings.push({ key: PROGRESS_MIGRATION_KEY, value: PROGRESS_MIGRATION_VERSION });

  return {
    tables: {
      settings,
      quizRecords: tables.quizRecords.filter((record) => !legacyKeys.has(record.module)),
      subjectives: tables.subjectives.filter((record) => !legacyKeys.has(record.module)),
      tasksRecords: tables.tasksRecords.filter((record) => !legacyKeys.has(record.module)),
      checkins: tables.checkins,
    },
    changed: true,
  };
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && npx vitest run tests/progress-migration.test.ts`
Expected: PASS，7 passed。

- [ ] **Step 5: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add src/lib/progressMigration.ts tests/progress-migration.test.ts && git commit -m "feat(storage): 新增进度 v1→v2 纯函数迁移"
```

---

### Task 2: 进度 schema v2 与加载时自动迁移

**Files:**
- Modify: `src/storage.ts`（L1–2 顶部 import、L165 版本号、L304–329 `parseProgressExport`、L341–364 `ProgressStore`、L460–466 内存后端 `unmarkNodeRead` 之后、L591–598 IDB 后端 `unmarkNodeRead` 之后、L691–766 `createProgressStore`）
- Modify: `tests/storage.test.mjs`（L155、L160）
- Modify: `tests/progress-migration.test.ts`（追加 describe，共 3 用例）
- Modify: `tests/e2e/progress-roundtrip.spec.ts`（L138）
- Create: `tests/e2e/progress-migration.spec.ts`

**Interfaces:**
- Consumes: Task 1 的 `migrateProgress(tables: ProgressTables): ProgressMigrationResult`、`PROGRESS_MIGRATION_KEY`、`LEGACY_RECORDS_KEY`
- Produces: `PROGRESS_SCHEMA_VERSION = 2`；`parseProgressExport(raw)` 接受 1/2 并返回已迁移的 `schemaVersion: 2`；`ProgressStore.migrate(): Promise<{ migrated: boolean }>`；`createProgressStore()` 首次 `getBackend()` 时自动迁移，迁移发生时派发 `PROGRESS_EVENT`

- [ ] **Step 1: 先改测试（预期失败）**

1) `tests/storage.test.mjs` L155 名称与 L160 断言改为 2：

```ts
  it('exportAll 输出 schemaVersion=2、ISO exportedAt 与五张表', async () => {
```

```ts
    expect(data.schemaVersion).toBe(2);
```

2) `tests/progress-migration.test.ts` 顶部把 `import type { ProgressTables } from '../src/storage';` 改为两行：

```ts
import {
  PROGRESS_SCHEMA_VERSION,
  createProgressStore,
  parseProgressExport,
} from '../src/storage';
import type { ProgressTables } from '../src/storage';
```

3) `tests/progress-migration.test.ts` 文件末尾追加：

```ts
describe('progressMigration: storage v2 接入', () => {
  it('parseProgressExport 接受 v1 导出并迁移为 v2', () => {
    const raw = {
      schemaVersion: 1,
      exportedAt: '2026-12-10T00:00:00.000Z',
      tables: {
        settings: [
          { key: 'path', value: 'b' },
          { key: 'readNodes:communication/c5', value: ['c5-n6'] },
        ],
        quizRecords: [
          {
            id: 'legacy-q',
            module: 'communication/c5',
            score: 80,
            passScore: 80,
            passed: true,
            questionIds: ['c5-q1'],
            createdAt: '2026-12-10T00:00:00.000Z',
          },
        ],
        subjectives: [
          {
            id: 'legacy-s',
            module: 'communication/c5',
            itemId: 'c5-s1',
            checkedPoints: [],
            note: '',
            score: 1,
            createdAt: '2026-12-10T00:00:00.000Z',
          },
        ],
        tasksRecords: [
          {
            id: 'legacy-t',
            module: 'communication/c5',
            taskId: 'c5-t1',
            deliverables: '',
            createdAt: '2026-12-10T00:00:00.000Z',
          },
        ],
        checkins: [{ date: '2026-12-15', modules: ['communication/c5'] }],
      },
    };
    const parsed = parseProgressExport(raw);
    expect(parsed.schemaVersion).toBe(PROGRESS_SCHEMA_VERSION);
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.tables.quizRecords).toEqual([]);
    expect(parsed.tables.subjectives).toEqual([]);
    expect(parsed.tables.tasksRecords).toEqual([]);
    expect(parsed.tables.checkins).toEqual([{ date: '2026-12-15', modules: ['communication/c5'] }]);
    expect(settingValue(parsed.tables, 'path')).toBe('b');
    expect(settingValue(parsed.tables, 'progressMigration')).toBe(2);
    expectIds(settingValue(parsed.tables, 'readNodes:family/f2'), ['f2-n10']);
    expect(settingValue(parsed.tables, 'readNodes:communication/c5')).toBeUndefined();
    const archive = settingValue(parsed.tables, 'legacyRecords:v1') as {
      quizRecords: Array<{ id: string }>;
      subjectives: Array<{ id: string }>;
      tasksRecords: Array<{ id: string }>;
    };
    expect(archive.quizRecords.map((item) => item.id)).toEqual(['legacy-q']);
    expect(archive.subjectives.map((item) => item.id)).toEqual(['legacy-s']);
    expect(archive.tasksRecords.map((item) => item.id)).toEqual(['legacy-t']);
  });

  it('parseProgressExport 接受 v2 导出并拒绝其他版本', () => {
    const tables = emptyTables();
    const parsed = parseProgressExport({
      schemaVersion: 2,
      exportedAt: '2026-12-17T00:00:00.000Z',
      tables,
    });
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.tables).toEqual(tables);
    expect(() =>
      parseProgressExport({ schemaVersion: 3, exportedAt: '2026-12-17T00:00:00.000Z', tables }),
    ).toThrow(/schemaVersion/);
    expect(() =>
      parseProgressExport({ schemaVersion: '2', exportedAt: '2026-12-17T00:00:00.000Z', tables }),
    ).toThrow(/schemaVersion/);
  });

  it('store.migrate 在内存后端迁移旧键与旧模块记录，二次调用为 no-op', async () => {
    const store = createProgressStore();
    await store.setSetting('path', 'b');
    await store.setSetting('readNodes:communication/c5', ['c5-n6']);
    await store.addQuizRecord({
      id: 'legacy-quiz',
      module: 'communication/c5',
      score: 80,
      passScore: 80,
      passed: true,
      questionIds: ['c5-q1'],
      createdAt: '2026-12-10T00:00:00.000Z',
    });
    expect(await store.migrate()).toEqual({ migrated: true });
    expect(await store.getSetting('readNodes:communication/c5')).toBeUndefined();
    expectIds(await store.getSetting('readNodes:family/f2'), ['f2-n10']);
    expect(await store.getSetting('progressMigration')).toBe(2);
    expect(await store.listQuizRecords()).toEqual([]);
    const archive = (await store.getSetting('legacyRecords:v1')) as {
      quizRecords: Array<{ id: string }>;
    };
    expect(archive.quizRecords.map((item) => item.id)).toEqual(['legacy-quiz']);
    expect(await store.getSetting('path')).toBe('b');
    expect(await store.migrate()).toEqual({ migrated: false });
  });
});
```

4) `tests/e2e/progress-roundtrip.spec.ts` L138：`expect(exported.schemaVersion).toBe(1);` 改为 `expect(exported.schemaVersion).toBe(2);`

5) 新建 `tests/e2e/progress-migration.spec.ts`：

```ts
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { seedProgress } from './helpers';

// 进度 v1→v2 自动迁移：页面加载时旧模块已读/记录/checkins 按设计迁移，导出即为 v2。
test('progress-migration: v1 数据在加载时迁移为 v2', async ({ page }, testInfo) => {
  await seedProgress(page, {
    settings: [
      { key: 'path', value: 'b' },
      { key: 'readNodes:communication/c5', value: ['c5-n6'] },
      { key: 'readNodes:investing/i4', value: ['i4-n2', 'i4-n4'] },
    ],
    quizRecords: [
      {
        id: 'legacy-quiz',
        module: 'communication/c5',
        score: 80,
        passScore: 80,
        passed: true,
        questionIds: ['c5-q1'],
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ],
    subjectives: [
      {
        id: 'legacy-sub',
        module: 'communication/c5',
        itemId: 'c5-s1',
        checkedPoints: [],
        note: '',
        score: 1,
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ],
    tasksRecords: [
      {
        id: 'legacy-task',
        module: 'communication/c5',
        taskId: 'c5-t1',
        deliverables: '',
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ],
    checkins: [{ date: '2026-12-15', modules: ['communication/c5'] }],
  });

  // seedProgress 已在首页建过连接：必须 reload 让应用在造数后首次 getBackend 时执行自动迁移
  await page.reload();
  await page.goto('/#/settings');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('settings-export').click(),
  ]);
  const exportPath = testInfo.outputPath('growth-progress-v2.json');
  await download.saveAs(exportPath);
  const exported = JSON.parse(readFileSync(exportPath, 'utf8')) as {
    schemaVersion: number;
    tables: {
      settings: Array<{ key: string; value: unknown }>;
      quizRecords: unknown[];
      subjectives: unknown[];
      tasksRecords: unknown[];
      checkins: unknown[];
    };
  };
  expect(exported.schemaVersion).toBe(2);
  expect(exported.tables.quizRecords).toEqual([]);
  expect(exported.tables.subjectives).toEqual([]);
  expect(exported.tables.tasksRecords).toEqual([]);
  expect(exported.tables.checkins).toEqual([{ date: '2026-12-15', modules: ['communication/c5'] }]);
  expect(exported.tables.settings).toContainEqual({ key: 'path', value: 'b' });
  expect(exported.tables.settings).toContainEqual({ key: 'progressMigration', value: 2 });
  expect(
    exported.tables.settings.find((item) => item.key === 'readNodes:communication/c5'),
  ).toBeUndefined();
  expect(
    exported.tables.settings.find((item) => item.key === 'readNodes:investing/i4'),
  ).toBeUndefined();
  expect(exported.tables.settings).toContainEqual({ key: 'readNodes:family/f2', value: ['f2-n10'] });
  expect(exported.tables.settings).toContainEqual({ key: 'readNodes:business/b1', value: ['b1-n3'] });
  expect(exported.tables.settings).toContainEqual({ key: 'readNodes:investing/i1', value: ['i1-n2'] });
  const archive = exported.tables.settings.find((item) => item.key === 'legacyRecords:v1')?.value as {
    quizRecords: Array<{ id: string }>;
    subjectives: Array<{ id: string }>;
    tasksRecords: Array<{ id: string }>;
  };
  expect(archive.quizRecords.map((item) => item.id)).toEqual(['legacy-quiz']);
  expect(archive.subjectives.map((item) => item.id)).toEqual(['legacy-sub']);
  expect(archive.tasksRecords.map((item) => item.id)).toEqual(['legacy-task']);
});
```

- [ ] **Step 2: 运行单元测试确认失败**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && npx vitest run tests/progress-migration.test.ts tests/storage.test.mjs`
Expected: FAIL（`migrate` 不存在、`parseProgressExport` 不接受 v1、`schemaVersion` 仍为 1）。

- [ ] **Step 3: 改 `src/storage.ts`（7 处）**

(a) L1–2 顶部加 import：

```ts
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AITier, CurriculumIndex } from './types';
import { migrateProgress } from './lib/progressMigration';
```

(b) L165 版本号：

```ts
export const PROGRESS_SCHEMA_VERSION = 2;
```

(c) `parseProgressExport`（L304–329）：版本校验改为接受 1 与当前版本，并在校验五表后迁移：

```ts
export function parseProgressExport(raw: unknown): ProgressExport {
  if (!isRecord(raw)) fail('根节点必须为 JSON 对象');
  const version = raw.schemaVersion;
  if (version !== 1 && version !== PROGRESS_SCHEMA_VERSION) {
    fail(`不支持的 schemaVersion：${String(version)}（当前支持 1、${PROGRESS_SCHEMA_VERSION}）`);
  }
  if (!isRecord(raw.tables)) fail('缺少 tables 对象');
  const tables: ProgressTables = {
    settings: parseSettings(raw.tables.settings),
    quizRecords: parseQuizRecords(raw.tables.quizRecords),
    subjectives: parseSubjectives(raw.tables.subjectives),
    tasksRecords: parseTasksRecords(raw.tables.tasksRecords),
    checkins: parseCheckins(raw.tables.checkins),
  };
  const migrated = migrateProgress(tables);
  const result: ProgressExport = {
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : nowIso(),
    tables: migrated.tables,
  };
  if (raw.partial === true) {
    result.partial = true;
    result.failedTables = Array.isArray(raw.failedTables)
      ? raw.failedTables.filter((item): item is string => typeof item === 'string')
      : [];
  }
  return result;
}
```

(d) `ProgressStore` 接口在 `unmarkNodeRead` 之后加一行：

```ts
  /** 旧版进度迁移（v1→v2），幂等；返回是否实际发生迁移 */
  migrate(): Promise<{ migrated: boolean }>;
```

(e) 内存后端 `createMemoryBackend` 在 `unmarkNodeRead` 方法之后、`exportAll` 之前插入：

```ts
    async migrate() {
      const snapshot: ProgressTables = {
        settings: [...settings.entries()].map(([key, value]) => ({ key, value })),
        quizRecords: quizRecords.map((record) => ({ ...record, questionIds: [...record.questionIds] })),
        subjectives: subjectives.map((record) => ({ ...record, checkedPoints: [...record.checkedPoints] })),
        tasksRecords: tasksRecords.map((record) => ({ ...record })),
        checkins: [...checkins.values()].map((record) => ({
          ...record,
          modules: [...record.modules],
        })),
      };
      const result = migrateProgress(snapshot);
      if (!result.changed) return { migrated: false };
      settings.clear();
      for (const item of result.tables.settings) settings.set(item.key, item.value);
      quizRecords.length = 0;
      quizRecords.push(...result.tables.quizRecords);
      subjectives.length = 0;
      subjectives.push(...result.tables.subjectives);
      tasksRecords.length = 0;
      tasksRecords.push(...result.tables.tasksRecords);
      return { migrated: true };
    },
```

(f) IDB 后端 `createIdbBackend` 在 `unmarkNodeRead` 方法之后、`exportAll` 之前插入：

```ts
    async migrate() {
      let tables: ProgressTables;
      try {
        const [settingsRows, quizRows, subjectiveRows, taskRows, checkinRows] = await Promise.all([
          db.getAll('settings'),
          db.getAll('quizRecords'),
          db.getAll('subjectives'),
          db.getAll('tasksRecords'),
          db.getAll('checkins'),
        ]);
        tables = {
          settings: settingsRows,
          quizRecords: quizRows.sort(byCreatedAt),
          subjectives: subjectiveRows.sort(byCreatedAt),
          tasksRecords: taskRows.sort(byCreatedAt),
          checkins: checkinRows.sort((a, b) => a.date.localeCompare(b.date)),
        };
      } catch (err) {
        console.warn('[storage] 自动迁移读取进度失败', err);
        return { migrated: false };
      }
      const result = migrateProgress(tables);
      if (!result.changed) return { migrated: false };
      const tx = db.transaction(
        ['settings', 'quizRecords', 'subjectives', 'tasksRecords'],
        'readwrite',
      );
      await Promise.all([
        tx.objectStore('settings').clear(),
        tx.objectStore('quizRecords').clear(),
        tx.objectStore('subjectives').clear(),
        tx.objectStore('tasksRecords').clear(),
      ]);
      await Promise.all([
        ...result.tables.settings.map((item) => tx.objectStore('settings').put(item)),
        ...result.tables.quizRecords.map((record) => tx.objectStore('quizRecords').put(record)),
        ...result.tables.subjectives.map((record) => tx.objectStore('subjectives').put(record)),
        ...result.tables.tasksRecords.map((record) => tx.objectStore('tasksRecords').put(record)),
      ]);
      await tx.done;
      return { migrated: true };
    },
```

(g) `createProgressStore`：`getBackend` 之前加 `autoMigrate`，三处 `return createXxxBackend(...)` 包一层，返回对象补 `migrate`：

```ts
  const autoMigrate = (backend: ProgressStore): Promise<ProgressStore> =>
    backend
      .migrate()
      .then(({ migrated }) => {
        if (migrated && typeof window !== 'undefined') {
          window.dispatchEvent(new Event(PROGRESS_EVENT));
        }
        return backend;
      })
      .catch((err) => {
        console.warn('[storage] 进度自动迁移失败，保持原数据', err);
        return backend;
      });

  const getBackend = (): Promise<ProgressStore> => {
    if (!backendPromise) {
      backendPromise = (async () => {
        if (typeof indexedDB === 'undefined') {
          storageDegraded = true;
          return autoMigrate(createMemoryBackend());
        }
        try {
          const db = await openDB<ProgressDB>(DB_NAME, DB_VERSION, {
            /* upgrade 定义保持原样，不改动 */
          });
          return autoMigrate(createIdbBackend(db));
        } catch (err) {
          storageDegraded = true;
          console.warn('[storage] IndexedDB 不可用，降级为内存实现（刷新后进度不保留）', err);
          return autoMigrate(createMemoryBackend());
        }
      })();
    }
    return backendPromise;
  };
```

> 说明：上面 `openDB` 调用块只示意位置，实施时只替换三处 `return createMemoryBackend();` / `return createIdbBackend(db);` / `return createMemoryBackend();` 为 `return autoMigrate(createMemoryBackend());` / `return autoMigrate(createIdbBackend(db));` / `return autoMigrate(createMemoryBackend());`，原有 `openDB(...)` 代码一字不改。

返回对象在 `unmarkNodeRead` 条目之后加：

```ts
    migrate: () => getBackend().then((backend) => backend.migrate()),
```

- [ ] **Step 4: 运行单元测试、构建与两个 e2e**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && npx vitest run tests/progress-migration.test.ts tests/storage.test.mjs`
Expected: PASS（progress-migration 10 passed，storage 全通过）。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && npm run build`
Expected: 构建成功，无 TS 错误。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && npx playwright test tests/e2e/progress-migration.spec.ts tests/e2e/progress-roundtrip.spec.ts`
Expected: PASS（2 passed）。

- [ ] **Step 5: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add src/storage.ts tests/progress-migration.test.ts tests/storage.test.mjs tests/e2e/progress-roundtrip.spec.ts tests/e2e/progress-migration.spec.ts && git commit -m "feat(storage): 进度 schema v2 与加载时自动迁移"
```

---

### Task 3: content-check 新增 humanGuide 五段与每节点 ≥3 题硬门，7 课题 / 24 模块常量

**Files:**
- Modify: `scripts/content-check.mjs`（L2–11 头注释、L25–29 QUOTA 后、L64 后、L125–127、L181–187、L190–202、L304–354 `main`）
- Modify: `scripts/export-pack.mjs`（L7 注释、L19）
- Modify: `schemas/curriculum.schema.json`（L5、L17–18、L32）
- Modify: `schemas/content-pack.schema.json`（L26）
- Modify: `content/lessons/communication/c1.yaml`（n4–n8 的 `humanGuide` 补段，L225–424）
- Modify: `tests/content.test.mjs`

**Interfaces:**
- Consumes: `validateLesson(lesson, moduleConfig, options)` 现有签名与返回 `{ errors, counts }`（不改签名）
- Produces:
  - `MIN_QUESTIONS_PER_NODE = 3`
  - `HUMAN_GUIDE_MARKERS = ['**为什么必须由人掌握**', '**要练到什么程度**', '**常见误区**', '**自检**']`
  - `checkHumanGuide(guide: unknown): string | null`（合法返回 null，否则返回错误文案）
  - `validateLesson` 硬门：humanGuide 五段体例、题目 `nodeId` 必填且在本模块节点中、每节点关联题目 ≥ `MIN_QUESTIONS_PER_NODE`（不再受 `enforceQuota` 开关影响）
  - `main` 支持 `--require-24`，校验 `subjects.length === 7`、`modules.length === 24`、`full === 24`
  - `EXPECTED_MODULES = 24`（`scripts/export-pack.mjs`）

- [ ] **Step 1: 先改测试 `tests/content.test.mjs`（预期失败）**

(a) 把「c1 每道题带合法 nodeId，覆盖全部节点并写入生成物」整段替换为：

```js
  it('c1 每道题带合法 nodeId，每节点至少 3 题并写入生成物', () => {
    const { lesson } = loadC1();
    const nodeIds = new Set(lesson.nodes.map((n) => n.id));
    const countByNode = new Map();
    for (const question of lesson.questions) {
      expect(typeof question.nodeId, `${question.id} 应标注 nodeId`).toBe('string');
      expect(nodeIds.has(question.nodeId), `${question.id} 的 nodeId 应是本模块节点`).toBe(true);
      countByNode.set(question.nodeId, (countByNode.get(question.nodeId) || 0) + 1);
    }
    for (const nodeId of nodeIds) {
      const count = countByNode.get(nodeId) || 0;
      expect(count, `节点 ${nodeId} 至少关联 3 道题`).toBeGreaterThanOrEqual(3);
    }
    const questions = JSON.parse(fs.readFileSync(path.join(C1_DIR, 'questions.json'), 'utf8'));
    expect(questions.length).toBeGreaterThanOrEqual(48);
    expect(questions.every((q) => typeof q.nodeId === 'string')).toBe(true);
  });
```

(b) 文件末尾追加：

```js
describe('content pipeline: 新增硬门反例', () => {
  it('节点关联题目不足 3 道被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    let kept = 0;
    broken.questions = broken.questions.filter((q) => {
      if (q.nodeId !== 'c1-n1') return true;
      kept += 1;
      return kept <= 2;
    });
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('c1-n1') && e.includes('2/3'))).toBe(true);
  });

  it('题目缺少 nodeId 被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    delete broken.questions[0].nodeId;
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('缺少 nodeId'))).toBe(true);
  });

  it('humanGuide 缺少小节标记被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.nodes[0].humanGuide = broken.nodes[0].humanGuide.replace('**常见误区**', '**误区**');
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(
      errors.some((e) => e.includes('c1-n1') && e.includes('humanGuide') && e.includes('常见误区')),
    ).toBe(true);
  });

  it('humanGuide 小节标记之间缺正文被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.nodes[0].humanGuide = [
      '**为什么必须由人掌握**：原因',
      '',
      '**要练到什么程度**：',
      '',
      '**常见误区**：误区',
      '',
      '**自检**：自检',
    ].join('\n');
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('humanGuide') && e.includes('缺正文'))).toBe(true);
  });

  it('节点缺少 humanGuide 被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    delete broken.nodes[0].humanGuide;
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('humanGuide'))).toBe(true);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && npx vitest run tests/content.test.mjs`
Expected: FAIL（c1-n4..n8 缺「要练到什么程度」等，新反例断言不成立）。

- [ ] **Step 3: 改实现**

(a) `scripts/content-check.mjs` 头注释（L3–11）：

```js
 * 用法：
 *   node scripts/content-check.mjs --all                    仅校验 curriculum 中 contentStatus=full 的模块
 *   node scripts/content-check.mjs --all --require-24       额外要求 full 模块数达到 24（收口阶段使用）
 *   node scripts/content-check.mjs --module c1             只校验指定模块（draft 也校验，覆盖 --all）
 *
 * 注意（裁决 R2）：--all 不硬编码“full<24 失败”，该断言只在显式传 --require-24 时启用。
 * 语义校验以 lesson YAML 为准，同时核对 public/content/growth 下的 6 个生成物是否与之一致。
```

(b) `QUOTA` 定义之后（L29 之后）插入：

```js
/** 每节点最少关联题目数（D5 硬门） */
export const MIN_QUESTIONS_PER_NODE = 3;
/** humanGuide 五段体例的四个小节标记（按顺序出现） */
export const HUMAN_GUIDE_MARKERS = [
  '**为什么必须由人掌握**',
  '**要练到什么程度**',
  '**常见误区**',
  '**自检**',
];

/** humanGuide 体例校验：非空、四标记按序、相邻标记间与末段均有正文；合法返回 null */
export function checkHumanGuide(guide) {
  if (typeof guide !== 'string' || !guide.trim()) return 'humanGuide 必须为非空字符串';
  const positions = [];
  for (const marker of HUMAN_GUIDE_MARKERS) {
    const index = guide.indexOf(marker);
    if (index < 0) return `humanGuide 缺少小节标记: ${marker}`;
    positions.push(index);
  }
  for (let i = 1; i < positions.length; i += 1) {
    if (positions[i] <= positions[i - 1]) return 'humanGuide 小节标记顺序不对';
  }
  const stripLead = (text) => text.replace(/^[:：\s]*/, '');
  for (let i = 0; i < positions.length - 1; i += 1) {
    const start = positions[i] + HUMAN_GUIDE_MARKERS[i].length;
    const body = stripLead(guide.slice(start, positions[i + 1]));
    if (!body.trim()) {
      return `humanGuide 「${HUMAN_GUIDE_MARKERS[i]}」与「${HUMAN_GUIDE_MARKERS[i + 1]}」之间缺正文`;
    }
  }
  const lastIndex = positions.length - 1;
  const lastStart = positions[lastIndex] + HUMAN_GUIDE_MARKERS[lastIndex].length;
  if (!stripLead(guide.slice(lastStart)).trim()) {
    return `humanGuide 「${HUMAN_GUIDE_MARKERS[lastIndex]}」缺少正文`;
  }
  return null;
}
```

(c) 节点循环（L125–127）替换：

```js
    const guideError = checkHumanGuide(n.humanGuide);
    if (guideError) errors.push(`${nid}: ${guideError}`);
```

(d) 题目循环 `nodeId` 检查（L181–187）替换：

```js
    if (q.nodeId === undefined) {
      errors.push(`${qid}: 缺少 nodeId`);
    } else if (typeof q.nodeId !== 'string' || !q.nodeId.trim()) {
      errors.push(`${qid}: nodeId 必须为非空字符串`);
    } else if (!seenNode.has(q.nodeId)) {
      errors.push(`${qid}: nodeId 不在本模块节点中（${q.nodeId}）`);
    }
```

(e) 节点覆盖检查（L190–202 整段 `if (enforceQuota) { ... }`）替换为无条件硬门：

```js
  // 每个节点至少 MIN_QUESTIONS_PER_NODE 道关联题目（学习页「本节小测」按 nodeId 抽题）
  const questionCountByNode = new Map();
  for (const q of questions) {
    if (q && typeof q.nodeId === 'string' && seenNode.has(q.nodeId)) {
      questionCountByNode.set(q.nodeId, (questionCountByNode.get(q.nodeId) || 0) + 1);
    }
  }
  for (const nid of seenNode) {
    const count = questionCountByNode.get(nid) || 0;
    if (count === 0) {
      errors.push(
        `${id}: 节点 ${nid} 没有关联题目（需在 questions 中为该节点至少标注 ${MIN_QUESTIONS_PER_NODE} 道题的 nodeId）`,
      );
    } else if (count < MIN_QUESTIONS_PER_NODE) {
      errors.push(
        `${id}: 节点 ${nid} 关联题目 ${count}/${MIN_QUESTIONS_PER_NODE}（需在 questions 中为该节点至少标注 ${MIN_QUESTIONS_PER_NODE} 道题的 nodeId）`,
      );
    }
  }
```

(f) `main`（L304–354）：

```js
export function main(argv = process.argv.slice(2), options = {}) {
  const root = options.root || process.cwd();
  const all = argv.includes('--all');
  const require24 = argv.includes('--require-24');
  const idx = argv.indexOf('--module');
  const only = idx >= 0 ? argv[idx + 1] : null;

  if (!all && !only) {
    console.error('用法: node scripts/content-check.mjs --all [--require-24] | --module <id>');
    return 2;
  }

  const curriculum = loadCurriculum(root);
  const modules = flattenModules(curriculum);
  const errors = [];
  let checked = 0;
  let full = 0;

  if (only) {
    const hit = modules.find((m) => m.id === only);
    if (!hit) {
      errors.push(`未知模块: ${only}（不在 curriculum 中）`);
    } else {
      const r = checkModule(hit, hit.subjectId, { root, enforceQuota: true });
      errors.push(...r.errors);
      checked += 1;
      if (hit.contentStatus === 'full') full += 1;
    }
  } else {
    if ((curriculum.subjects || []).length !== 7) {
      errors.push(`课题数 ${(curriculum.subjects || []).length}/7`);
    }
    if (modules.length !== 24) errors.push(`模块数 ${modules.length}/24`);
    for (const m of modules) {
      if (m.contentStatus !== 'full') continue;
      full += 1;
      const r = checkModule(m, m.subjectId, { root, enforceQuota: true });
      errors.push(...r.errors);
      checked += 1;
    }
    if (require24 && full < 24) errors.push(`full 模块 ${full}/24（--require-24）`);
  }

  if (errors.length) {
    console.error(errors.join('\n'));
    return 1;
  }
  const scope = only ? `module ${only}` : `all(full-only, require24=${require24})`;
  console.log(`content-check ok (${scope}, checked=${checked}, full=${full})`);
  return 0;
}
```

(g) `scripts/export-pack.mjs`：L7 注释 `23 个模块` → `24 个模块`；L19 `const EXPECTED_MODULES = 23;` → `const EXPECTED_MODULES = 24;`

(h) `schemas/curriculum.schema.json`：
- L5 `"description"` → `"7 课题 × 24 模块的课程配置。站点与 Agent 共享同一份 curriculum.yaml，是内容事实源。"`
- L17–18 `"minItems": 6, "maxItems": 6` → 均改 `7`
- L32 `"enum": ["communication", "leadership", "metacognition", "career", "investing", "family"]` → 追加 `"business"`（`["communication", "leadership", "metacognition", "career", "investing", "family", "business"]`）

(i) `schemas/content-pack.schema.json` L26 `"maxItems": 23` → `"maxItems": 24`

(j) `content/lessons/communication/c1.yaml` 补 5 个节点的 humanGuide 段落（YAML 块缩进 6 空格，与现有段落一致）：

c1-n4：在 `**常见误区**：只说...` 之前插入：

```yaml
      **要练到什么程度**
      - 五个触发信号能脱口而出，出现任意一个就知道该“收”和“停”。
      - 五类暂停话术每类能自然说出两句，不临时现编。
      - 用过的暂停句都包含三件事：先停、何时再谈、谈什么。
      - 会议场景能把局拉回“问题管理”，而不是变成吵架现场。
      - 每周至少在真实对话中用出一次暂停句，并在复盘里记下是哪句。
```

c1-n5：在 `**常见误区**：按性格测试...` 之前插入：

```yaml
      **要练到什么程度**
      - 对任一对象能在 1 分钟内说出判断，并给出至少两条行为证据（如语速变化、偏事实还是偏感受）。
      - 针对该对象能选对开场白，并避开对应禁忌句（结果型少铺垫、关系型先接感受）。
      - 每个判断都写明“下次互动验证/修正点”，不允许一次性定死。
      - 至少 3 种不同类型对象的开场白能张口就用。
```

c1-n6：在 `**自检**：每条判断...` 之前插入：

```yaml
      **要练到什么程度**
      - 每条判断都能写出至少两个不同场景的行为证据。
      - 笔记里只有行为与情境，不出现“他就是××的人”这类定性词。
      - 遇到证据不足时，明确写“观察不足”，而不是凭一次印象下结论。
      - 在需要流程把关的场合，能主动加检查或交叉验证，而不是只靠识人。
      - 能用“直接问对问题”代替自己猜，至少在一个真实场景中实践。

      **常见误区**：把“一次表现”当“稳定性格”；用自己的投射去解释别人的行为；把识人当作可以替代制度与流程的捷径。
```

c1-n7：在 `**常见误区**：同时改三项...` 之前插入：

```yaml
      **要练到什么程度**
      - 只锁定一个本周训练动作，说得清它的触发点（如“被否定就急着解释”）。
      - 能把选定的最小动作改写成正向、可直接说出口的一句话（如“我先复述一下你的意思”）。
      - 先在低压场景练熟（如和熟悉同事闲聊），再带去高压场景（如和领导/伴侣）。
      - 打卡表每周至少 3 条记录，命中触发点但用出新动作的次数 ≥1。
      - 每周至少一次在真实对话中用出新反应。
```

c1-n8：在 `**自检**：三行都指向...` 之前插入：

```yaml
      **要练到什么程度**
      - 每次较重要对话后当天就能写出三行复盘，且指向具体对话与具体句子。
      - 八维度改善表每行都有可核对的证据，不写“我就是这样的人”。
      - 三行复盘能落到某一句候选话术（加分句/减分句/暂停句）上，而不是泛泛而谈。
      - 下周改善项只有一个，且写得可观察、可达成。
      - 连续 2–3 周后能指出自己的 1–2 句“口头禅级加分句”或“雷区句”。

      **常见误区**：把复盘写成自我批判或自我安慰；一次列多个改善项；只记感受不记具体句子；八维度逐行泛泛而谈。
```

- [ ] **Step 4: 运行测试与 c1 模块校验**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && npx vitest run tests/content.test.mjs tests/build-content.test.mjs`
Expected: PASS（content 全部通过，含 6 个新增反例；build-content 全部通过）。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && node scripts/content-check.mjs --module c1`
Expected: `content-check ok (module c1, checked=1, full=1)`

> 注意：此时不要跑 `--all` / `npm run pack` / `npm test`——其余模块的 humanGuide 补齐在 T7–T16，curriculum 7/24 在 T11，全量收口在 T17。

- [ ] **Step 5: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add scripts/content-check.mjs scripts/export-pack.mjs schemas/curriculum.schema.json schemas/content-pack.schema.json content/lessons/communication/c1.yaml tests/content.test.mjs && git commit -m "feat(content): content-check 新增 humanGuide 五段与每节点 ≥3 题硬门"
```

---

### Task 4: 前端支持 business 课题与七课题文案

**Files:**
- Modify: `src/types.ts`（L3）
- Modify: `src/App.tsx`（lucide imports、L25–32 `SUBJECT_ICONS`）
- Modify: `src/lib/subjectColor.ts`（L1–8）
- Modify: `src/pages/Home.tsx`（L14–33 `PATH_PLANS`、L182 标题）

**Interfaces:**
- Consumes: `SubjectId`、`SUBJECT_ICONS`、`SUBJECT_COLORS`、`PATH_PLANS`（均为模块内/类型引用）
- Produces: `SubjectId` 含 `'business'`；`SUBJECT_ICONS.business = Briefcase`；`SUBJECT_COLORS.business = '#db2777'`；三条学习路径只引用新体系模块 id（无 c4/c5）

- [ ] **Step 1: 改类型 `src/types.ts` L3**

```ts
export type SubjectId =
  | 'communication'
  | 'leadership'
  | 'metacognition'
  | 'career'
  | 'investing'
  | 'family'
  | 'business';
```

- [ ] **Step 2: 改 `src/App.tsx`**

lucide-react 导入表 `BookOpen,` 之后加一行 `Briefcase,`；`SUBJECT_ICONS` 改为：

```ts
const SUBJECT_ICONS: Record<SubjectId, React.ElementType> = {
  communication: MessagesSquare,
  leadership: Users,
  metacognition: Lightbulb,
  career: Compass,
  investing: TrendingUp,
  family: Heart,
  business: Briefcase,
};
```

- [ ] **Step 3: 改 `src/lib/subjectColor.ts`**

```ts
const SUBJECT_COLORS: Record<string, string> = {
  communication: '#2563eb',
  leadership: '#7c3aed',
  metacognition: '#0891b2',
  career: '#059669',
  investing: '#d97706',
  family: '#e11d48',
  business: '#db2777',
};
```

- [ ] **Step 4: 改 `src/pages/Home.tsx`**

`PATH_PLANS` 替换为：

```ts
// 三条路径的模块序列（7 课题 / 24 模块体系，按顺序学习）
const PATH_PLANS: PathPlan[] = [
  {
    id: 'a',
    name: '职场新人',
    summary: '先练沟通基本功与识人，再补面试、向上沟通与情商',
    modules: ['m1', 'c1', 'l3', 'j1', 'j3', 'l1', 'c2', 'j4'],
  },
  {
    id: 'b',
    name: '中层管理者',
    summary: '领导力与职场协作优先，兼顾系统决策与家庭沟通',
    modules: ['l1', 'l2', 'l3', 'c3', 'm2', 'i1', 'f1'],
  },
  {
    id: 'c',
    name: '转型/迷茫期',
    summary: '先建立系统思维，再探索职业定位与副业方向',
    modules: ['m2', 'f2', 'f4', 'j4', 'j2', 'b1', 'm3'],
  },
];
```

L182 标题：`<h2 className="text-lg font-semibold">六个课题</h2>` → `<h2 className="text-lg font-semibold">七个课题</h2>`

- [ ] **Step 5: 验证构建并确认无旧模块引用**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && npm run build`
Expected: `tsc -b && vite build` 成功。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && grep -rn "'c4'\|'c5'\|六个课题" src || echo NO_OLD_REFS`
Expected: 输出 `NO_OLD_REFS`。

- [ ] **Step 6: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add src/types.ts src/App.tsx src/lib/subjectColor.ts src/pages/Home.tsx && git commit -m "feat(web): 新增 business 课题图标/配色与七课题学习路径"
```

---

### Task 5: 回填 14 篇语雀快照（c3 / b3 / f2 / f3 / f4）

**Files:**
- Create: `content/sources/communication/c3-具体能力.md`
- Create: `content/sources/communication/c3-包含内容.md`
- Create: `content/sources/communication/c3-短期内需要提升.md`
- Create: `content/sources/communication/c3-补充技能.md`
- Create: `content/sources/communication/c3-练习.md`
- Create: `content/sources/communication/c3-如何锻炼.md`
- Create: `content/sources/business/b3-如何向教培销售进阶.md`
- Create: `content/sources/business/b3-未来路径选择.md`
- Create: `content/sources/family/f2-精神弑父.md`
- Create: `content/sources/family/f2-如何应对父母的情绪反应.md`
- Create: `content/sources/family/f2-父母是否爱自己.md`
- Create: `content/sources/family/f2-如何与不爱自己的父母相处.md`
- Create: `content/sources/family/f3-东亚与英美民法典区别.md`
- Create: `content/sources/family/f4-婚姻问题.md`

**Interfaces:**
- Consumes: 语雀 MCP `mcp__yuque__yuque_get_doc_detail`（args `{ url_or_slug: 'lyf01553433/kh7y6h/<slug>', body_format: 'body' }`）
- Produces: 14 个带 front-matter 的快照文件（`yuque_url / title / word_count / fetched_at: 2026-12-17` + `# 快照说明` + 脱敏正文），供 T7/T8/T10/T11 的 `sourceRefs` 引用

**抓取清单（14 篇，主会话直接调用 MCP；新建 `content/sources/business/` 目录）**

| 目标快照文件 | slug | 语雀标题 |
| --- | --- | --- |
| `content/sources/communication/c3-具体能力.md` | `cu9u1gyk6xya8l8w` | 具体能力 |
| `content/sources/communication/c3-包含内容.md` | `av4eq7yhgazwh93c` | 包含内容 |
| `content/sources/communication/c3-短期内需要提升.md` | `pun8nyc5gneferi1` | 短期内需要提升 |
| `content/sources/communication/c3-补充技能.md` | `nkexkg23tq4wb689` | 补充技能 |
| `content/sources/communication/c3-练习.md` | `qt8tenmlqal1a1t9` | 练习 |
| `content/sources/communication/c3-如何锻炼.md` | `agtvp9g4r6ggp6x3` | 如何锻炼 |
| `content/sources/business/b3-如何向教培销售进阶.md` | `kuihl83zy3h9tzn8` | 如何向教培销售进阶 |
| `content/sources/business/b3-未来路径选择.md` | `dbu2ze02murpbzqz` | 未来路径选择 |
| `content/sources/family/f2-精神弑父.md` | `ib6btll9kqgr2a8p` | 精神弑父 |
| `content/sources/family/f2-如何应对父母的情绪反应.md` | `bfqxo8gwstoq429u` | 如何应对父母的情绪反应 |
| `content/sources/family/f2-父母是否爱自己.md` | `hclfgd5vl60vse2u` | 父母是否爱自己 |
| `content/sources/family/f2-如何与不爱自己的父母相处.md` | `khgliv28q5bws7dg` | 如何与不爱自己的父母相处 |
| `content/sources/family/f3-东亚与英美民法典区别.md` | `rgchzq93va3eaoh7` | 东亚与英美民法典区别 |
| `content/sources/family/f4-婚姻问题.md` | `hlnxwrlz8ugelptn` | 婚姻问题 |

**分配约定（T7/T8/T10/T11 引用时照此）**
- c3：`c3-如何锻炼` 主引 c3-n9；`c3-具体能力` → c3-n1/c3-n2；`c3-包含内容` → c3-n1；`c3-短期内需要提升` → c3-n3；`c3-补充技能` → c3-n5/c3-n7；`c3-练习` → c3-n8/c3-n9（5 篇回填均至少被一节点引用）
- b3：`b3-如何向教培销售进阶` → b3-n3；`b3-未来路径选择` → b3-n6
- f2：`f2-父母是否爱自己` → f2-n1；`f2-如何与不爱自己的父母相处` → f2-n2；`f2-精神弑父` → f2-n3；`f2-如何应对父母的情绪反应` → f2-n4
- f3：`f3-东亚与英美民法典区别` → f3-n7
- f4：`f4-婚姻问题` → f4-n1

**文件格式（每个文件都按此结构）**

```markdown
---
yuque_url: https://aliyuque.antfin.com/lyf01553433/kh7y6h/<slug>
title: <语雀标题>
word_count: <正文去空白字符数>
fetched_at: 2026-12-17
---

# 快照说明

- 来源：语雀《<语雀标题>》，2026-12-17 抓取。
- 处理：Markdown 清洗；如涉及个人/家庭具体情节，改写为匿名表述并在此注明「已脱敏改写：…」。

<脱敏正文（保留原文标题层级、列表与关键结论）>
```

- [ ] **Step 1: 抓取并写文件**

主会话对清单 14 个 slug 逐个调用 `mcp__yuque__yuque_get_doc_detail`，按上方格式用 `Write` 写入对应路径。约束：
- `word_count` = front-matter 之后正文（含 `# 快照说明` 一节）去掉所有空白字符后的字符数（完成后用 Step 2 脚本核对并回填准确值）
- 隐私红线：不得出现 denyTerms（阿里巴巴/阿里/蚂蚁/支付宝/阿里云/淘宝/天猫/Lazada/LazPay/Antom/AliExpress/钉钉）、`\d+(\.\d+)?\s*万`、`\d{6,}`、手机号、email、`(持仓|成本价|账户余额|总资产|收益率\s*\d)`、`(总资产|家庭住址|身份证)`、家庭成员称呼+姓名（真实姓名）；命中即脱敏改写
- 原文若为空或仅一句占位（不足 400 字符），停止并在汇报中说明，不要伪造内容

- [ ] **Step 2: 校验 14 个文件**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e '
import fs from "node:fs";
const docs = [
  ["communication/c3-具体能力.md", "cu9u1gyk6xya8l8w"],
  ["communication/c3-包含内容.md", "av4eq7yhgazwh93c"],
  ["communication/c3-短期内需要提升.md", "pun8nyc5gneferi1"],
  ["communication/c3-补充技能.md", "nkexkg23tq4wb689"],
  ["communication/c3-练习.md", "qt8tenmlqal1a1t9"],
  ["communication/c3-如何锻炼.md", "agtvp9g4r6ggp6x3"],
  ["business/b3-如何向教培销售进阶.md", "kuihl83zy3h9tzn8"],
  ["business/b3-未来路径选择.md", "dbu2ze02murpbzqz"],
  ["family/f2-精神弑父.md", "ib6btll9kqgr2a8p"],
  ["family/f2-如何应对父母的情绪反应.md", "bfqxo8gwstoq429u"],
  ["family/f2-父母是否爱自己.md", "hclfgd5vl60vse2u"],
  ["family/f2-如何与不爱自己的父母相处.md", "khgliv28q5bws7dg"],
  ["family/f3-东亚与英美民法典区别.md", "rgchzq93va3eaoh7"],
  ["family/f4-婚姻问题.md", "hlnxwrlz8ugelptn"],
];
let bad = 0;
for (const [rel, slug] of docs) {
  const p = `content/sources/${rel}`;
  if (!fs.existsSync(p)) { console.log("MISSING", p); bad++; continue; }
  const text = fs.readFileSync(p, "utf8");
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) { console.log("NO_FRONTMATTER", p); bad++; continue; }
  const fm = m[1];
  const body = m[2];
  const declared = Number((fm.match(/word_count:\s*(\d+)/) || [])[1]);
  const actual = body.replace(/\s/g, "").length;
  const ok =
    fm.includes(`yuque_url: https://aliyuque.antfin.com/lyf01553433/kh7y6h/${slug}`) &&
    /title:\s*\S/.test(fm) &&
    fm.includes("fetched_at: 2026-12-17") &&
    body.includes("# 快照说明") &&
    actual >= 400 &&
    declared === actual;
  if (!ok) { console.log("INVALID", p, `declared=${declared}`, `actual=${actual}`); bad++; }
  else console.log("OK", p, actual);
}
process.exitCode = bad ? 1 : 0;
'
```

Expected: 14 行 `OK ... <n≥400>`，退出码 0（若报 `WORDCOUNT`/字数不等，按 `actual` 回填 `word_count` 后重跑）。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && node scripts/privacy-check.mjs --all`
Expected: 通过（无命中；若命中按 Step 1 隐私红线脱敏改写后重跑）。

- [ ] **Step 3: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/sources/communication/c3-具体能力.md content/sources/communication/c3-包含内容.md content/sources/communication/c3-短期内需要提升.md content/sources/communication/c3-补充技能.md content/sources/communication/c3-练习.md content/sources/communication/c3-如何锻炼.md content/sources/business/b3-如何向教培销售进阶.md content/sources/business/b3-未来路径选择.md content/sources/family/f2-精神弑父.md content/sources/family/f2-如何应对父母的情绪反应.md content/sources/family/f2-父母是否爱自己.md content/sources/family/f2-如何与不爱自己的父母相处.md content/sources/family/f3-东亚与英美民法典区别.md content/sources/family/f4-婚姻问题.md && git commit -m "docs(content): 回填 14 篇语雀快照（c3/b3/f2/f3/f4）"
```

---

### Task 6: 快照按新体系归位（26 个 git mv + 1 个 git rm）并替换引用路径

**Files:**
- Rename（`git mv`）：26 个快照文件（见下表）
- Delete（`git rm`）：`content/sources/family/f4-核心能力清单.md`
- Modify（引用路径替换）：`content/curriculum.yaml`、`content/lessons/communication/c3.yaml`、`content/lessons/communication/c4.yaml`、`content/lessons/communication/c5.yaml`、`content/lessons/family/f2.yaml`、`content/lessons/family/f3.yaml`、`content/lessons/family/f4.yaml`、`content/lessons/investing/i3.yaml`

**Interfaces:**
- Consumes: T5 已建立 `content/sources/business/` 目录
- Produces: 新路径快照文件（T7–T11 的 `sourceRefs` 使用的新路径）；旧路径在 `content/curriculum.yaml` 与 `content/lessons/**/*.yaml` 中零残留

**26 条移动 + 1 条删除 + 1 条删除后引用改指（逐条执行，源文件当前均在磁盘）**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path \
&& git mv content/sources/communication/c4-向上沟通.md content/sources/leadership/l3-向上沟通.md \
&& git mv content/sources/communication/c4-向下沟通.md content/sources/leadership/l3-向下沟通.md \
&& git mv content/sources/communication/c4-横向协作沟通.md content/sources/leadership/l3-横向协作沟通.md \
&& git mv content/sources/communication/c4-面对沟通能力差的人怎么办.md content/sources/leadership/l3-面对沟通能力差的人怎么办.md \
&& git mv content/sources/communication/c5-婚后关系.md content/sources/family/f4-婚后关系.md \
&& git mv content/sources/communication/c5-婆媳关系处理.md content/sources/family/f4-婆媳关系处理.md \
&& git mv content/sources/communication/c5-家庭沟通方法.md content/sources/family/f4-家庭沟通方法.md \
&& git mv content/sources/communication/c5-实战-关于父母的沟通.md content/sources/family/f3-实战-关于父母的沟通.md \
&& git mv "content/sources/communication/c5-经济不独立时，如何平衡对与父母的依赖和自我边界的建立.md" "content/sources/family/f2-经济不独立时，如何平衡对与父母的依赖和自我边界的建立.md" \
&& git mv content/sources/communication/c3-和销售的关系.md content/sources/business/b3-和销售的关系.md \
&& git mv content/sources/family/f4-营销技能.md content/sources/business/b2-营销技能.md \
&& git mv content/sources/family/f4-营销文优化SOP.md content/sources/business/b2-营销文优化SOP.md \
&& git mv content/sources/family/f4-SOP-1.2.md content/sources/business/b2-SOP-1.2.md \
&& git mv content/sources/family/f4-诊断报告模版.md content/sources/business/b2-诊断报告模版.md \
&& git mv content/sources/family/f4-分发选品获客.md content/sources/business/b2-分发选品获客.md \
&& git mv content/sources/family/f4-营销代码投资.md content/sources/business/b2-营销代码投资.md \
&& git mv content/sources/family/f4-副业选择.md content/sources/business/b1-副业选择.md \
&& git mv content/sources/family/f4-暴利与坑人.md content/sources/business/b1-暴利与坑人.md \
&& git mv content/sources/family/f4-暴利类型选择.md content/sources/business/b1-暴利类型选择.md \
&& git mv content/sources/investing/i4-量化副业.md content/sources/business/b1-量化副业.md \
&& git mv content/sources/investing/i4-理财副业.md content/sources/business/b1-理财副业.md \
&& git mv content/sources/investing/i3-三维量化指标方案.md content/sources/investing/i4-三维量化指标方案.md \
&& git mv content/sources/investing/i3-动量效应与BOLL均值回归.md content/sources/investing/i4-动量效应与BOLL均值回归.md \
&& git mv content/sources/investing/i3-基本面过滤与布林带均值回归.md content/sources/investing/i4-基本面过滤与布林带均值回归.md \
&& git mv content/sources/investing/i3-美股波段具体策略.md content/sources/investing/i4-美股波段具体策略.md \
&& git mv content/sources/investing/i3-银行股与BOLL策略.md content/sources/investing/i4-银行股与BOLL策略.md \
&& git rm content/sources/family/f4-核心能力清单.md
```

- [ ] **Step 1: 执行上方的 26 条 `git mv` + 1 条 `git rm` 命令**

- [ ] **Step 2: 批量替换 `content/curriculum.yaml` 与 `content/lessons/**/*.yaml` 中的旧路径**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
const mapping = [
  ["content/sources/communication/c4-向上沟通.md", "content/sources/leadership/l3-向上沟通.md"],
  ["content/sources/communication/c4-向下沟通.md", "content/sources/leadership/l3-向下沟通.md"],
  ["content/sources/communication/c4-横向协作沟通.md", "content/sources/leadership/l3-横向协作沟通.md"],
  ["content/sources/communication/c4-面对沟通能力差的人怎么办.md", "content/sources/leadership/l3-面对沟通能力差的人怎么办.md"],
  ["content/sources/communication/c5-婚后关系.md", "content/sources/family/f4-婚后关系.md"],
  ["content/sources/communication/c5-婆媳关系处理.md", "content/sources/family/f4-婆媳关系处理.md"],
  ["content/sources/communication/c5-家庭沟通方法.md", "content/sources/family/f4-家庭沟通方法.md"],
  ["content/sources/communication/c5-实战-关于父母的沟通.md", "content/sources/family/f3-实战-关于父母的沟通.md"],
  ["content/sources/communication/c5-经济不独立时，如何平衡对与父母的依赖和自我边界的建立.md", "content/sources/family/f2-经济不独立时，如何平衡对与父母的依赖和自我边界的建立.md"],
  ["content/sources/communication/c3-和销售的关系.md", "content/sources/business/b3-和销售的关系.md"],
  ["content/sources/family/f4-营销技能.md", "content/sources/business/b2-营销技能.md"],
  ["content/sources/family/f4-营销文优化SOP.md", "content/sources/business/b2-营销文优化SOP.md"],
  ["content/sources/family/f4-SOP-1.2.md", "content/sources/business/b2-SOP-1.2.md"],
  ["content/sources/family/f4-诊断报告模版.md", "content/sources/business/b2-诊断报告模版.md"],
  ["content/sources/family/f4-分发选品获客.md", "content/sources/business/b2-分发选品获客.md"],
  ["content/sources/family/f4-营销代码投资.md", "content/sources/business/b2-营销代码投资.md"],
  ["content/sources/family/f4-副业选择.md", "content/sources/business/b1-副业选择.md"],
  ["content/sources/family/f4-暴利与坑人.md", "content/sources/business/b1-暴利与坑人.md"],
  ["content/sources/family/f4-暴利类型选择.md", "content/sources/business/b1-暴利类型选择.md"],
  ["content/sources/investing/i4-量化副业.md", "content/sources/business/b1-量化副业.md"],
  ["content/sources/investing/i4-理财副业.md", "content/sources/business/b1-理财副业.md"],
  ["content/sources/investing/i3-三维量化指标方案.md", "content/sources/investing/i4-三维量化指标方案.md"],
  ["content/sources/investing/i3-动量效应与BOLL均值回归.md", "content/sources/investing/i4-动量效应与BOLL均值回归.md"],
  ["content/sources/investing/i3-基本面过滤与布林带均值回归.md", "content/sources/investing/i4-基本面过滤与布林带均值回归.md"],
  ["content/sources/investing/i3-美股波段具体策略.md", "content/sources/investing/i4-美股波段具体策略.md"],
  ["content/sources/investing/i3-银行股与BOLL策略.md", "content/sources/investing/i4-银行股与BOLL策略.md"],
  ["content/sources/family/f4-核心能力清单.md", "content/sources/metacognition/m2-核心能力刻意训练清单：批判性思维、表达、自驱学习.md"],
];
function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (p.endsWith(".yaml")) out.push(p);
  }
  return out;
}
let changed = 0;
for (const file of ["content/curriculum.yaml", ...walk("content/lessons")]) {
  const before = fs.readFileSync(file, "utf8");
  let text = before;
  for (const [from, to] of mapping) text = text.split(from).join(to);
  if (text !== before) {
    fs.writeFileSync(file, text);
    changed += 1;
    console.log("rewrote", file);
  }
}
console.log("files changed:", changed);
'
```

Expected: 打印 `rewrote` 8 个文件（curriculum + c3/c4/c5/f2/f3/f4/i3 中命中旧路径的文件，实际以输出为准），`files changed: 8`（若 c4/c5 之外的某个未命中文件未打印则以其输出为准，不视为失败）。

- [ ] **Step 3: 校验移动结果与零残留**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git status --short | head -50
```

Expected: 26 行 `R  content/sources/... -> content/sources/...`、1 行 `D  content/sources/family/f4-核心能力清单.md`、8 个 ` M` 修改文件。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && grep -rnE "communication/c4-|communication/c5-|investing/i3-三维|investing/i3-动量效应与BOLL|investing/i3-基本面|investing/i3-美股波段|investing/i3-银行股|family/f4-营销|family/f4-SOP|family/f4-诊断|family/f4-分发|family/f4-副业|family/f4-暴利|family/f4-核心能力|communication/c3-和销售|investing/i4-量化副业|investing/i4-理财副业" content/curriculum.yaml content/lessons || echo NO_OLD_PATHS
```

Expected: `NO_OLD_PATHS`。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && node scripts/privacy-check.mjs --all`
Expected: 通过。

- [ ] **Step 4: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/curriculum.yaml content/lessons/communication/c3.yaml content/lessons/communication/c4.yaml content/lessons/communication/c5.yaml content/lessons/family/f2.yaml content/lessons/family/f3.yaml content/lessons/family/f4.yaml content/lessons/investing/i3.yaml && git commit -m "chore(content): 快照按新体系归位与去重删除"
```

---

### Task 7: 重建 l3（合并旧 c4，10 节点）与 c3（9 节点 + 谈判刻意练习）

**Files:**
- Modify: `content/lessons/leadership/l3.yaml`（全量重写 `nodes` / `questions` / `manual`；保留 `l3-s1..s5`、`l3-t1..t2`、`l3-g1..g9` 并追加）
- Modify: `content/lessons/communication/c3.yaml`（`nodes` 9 个、`questions` 保留 `c3-q1..q48` 并追加 `c3-q49..`、`manual` 裁剪）
- Read-only（子代理读取，禁止修改）：`git show HEAD:content/lessons/leadership/l3.yaml`、`git show HEAD:content/lessons/communication/c4.yaml`、`content/sources/leadership/l3-*.md`（9 篇）、`content/sources/communication/c3-*.md`（13 篇）、`content/sources/communication/c2-影响力与说服.md`

**Interfaces:**
- Consumes: Task 5 回填的 `c3-具体能力.md`、`c3-包含内容.md`、`c3-短期内需要提升.md`、`c3-补充技能.md`、`c3-练习.md`、`c3-如何锻炼.md`；Task 6 移动后的 `content/sources/leadership/l3-向上沟通.md`、`l3-向下沟通.md`、`l3-横向协作沟通.md`、`l3-面对沟通能力差的人怎么办.md`
- Produces: `content/lessons/leadership/l3.yaml`（10 节点 / ≥48 题 / 每节点 ≥3 题 / ≥2 道 `isEnglish: true` / ≥6 主观 / ≥3 任务 / ≥8 术语）；`content/lessons/communication/c3.yaml`（9 节点 / `c3-q1..c3-q48` 原样保留 / `c3-q49..` ≥3 道挂 `c3-n9` / 每节点 ≥3 题）

- [ ] **Step 1: 并行派发两个内容子代理（l3、c3）**

用 `Agent` 工具在**同一条消息**里发起两个 `general-purpose` 子代理（并行）。两个子代理都只改各自的一个 lesson YAML，**不做任何 git 操作**，不运行 `npm test` / `npm run content:build` / `node scripts/content-check.mjs --all` / `node scripts/privacy-check.mjs` / `npm run pack`；它们只运行自己的 GATE 自验。

**子代理 A（`content/lessons/leadership/l3.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「完全重建」 content/lessons/leadership/l3.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（add/commit/checkout/stash/mv/rm 都不行）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack（主会话统一做）。
隐私红线：内容里不得出现个人金额/经历/姓名/联系方式；不得出现这些词：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

背景：内容体系重构把旧 leadership/l3（向上管理与层级进阶，6 节点）与旧 communication/c4（职场向上/向下/横向沟通，6 节点）合并为新 l3「向上管理与职场协作」：deep 档、模块 aiTier=collaborate、10 节点。旧 c4.yaml 仍在原路径（内容用 `git show HEAD:content/lessons/communication/c4.yaml` 读，不要改它，T11 才会删除）；快照已被 Task 6 移动到 content/sources/leadership/ 下。

第一步：读取
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/leadership/l3.yaml
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/communication/c4.yaml
逐篇读完这 10 篇快照：content/sources/leadership/{l3-向上管理与权谋.md, l3-领导的真正难处.md, l3-如何向老板进阶.md, l3-如何向高管进阶.md, l3-不同领导层级的区别.md, l3-向上沟通.md, l3-向下沟通.md, l3-横向协作沟通.md, l3-面对沟通能力差的人怎么办.md} 与 content/sources/communication/c2-影响力与说服.md

第二步：产出 10 个节点（id、seq、title、aiTier、sourceRefs 严格按下表；content 写 4–6 条要点；humanGuide 五段；aiRole 四件套；durationMin 10–18）：

| id | seq | title | aiTier | sourceRefs（均在 content/sources/ 下） |
|---|---|---|---|---|
| l3-n1 | 1 | 向上管理原则：看局、留余地、少表态 | human | leadership/l3-向上管理与权谋.md |
| l3-n2 | 2 | 读懂老板：目标、考核与压力源 | human | leadership/l3-领导的真正难处.md；leadership/l3-不同领导层级的区别.md |
| l3-n3 | 3 | 向上汇报与预期管理：结论先行、坏消息与主动预判 | collaborate | leadership/l3-向上沟通.md；leadership/l3-领导的真正难处.md；leadership/l3-向上管理与权谋.md |
| l3-n4 | 4 | 向下沟通：布置任务、反馈与授权 | collaborate | leadership/l3-向下沟通.md；leadership/l3-向上沟通.md |
| l3-n5 | 5 | 横向协作：没有职权时的影响力 | human | leadership/l3-横向协作沟通.md；communication/c2-影响力与说服.md |
| l3-n6 | 6 | 面对沟通能力差的人：四类对象四套打法 | human | leadership/l3-面对沟通能力差的人怎么办.md |
| l3-n7 | 7 | 向老板进阶：优势、短板与互补班子 | human | leadership/l3-如何向老板进阶.md |
| l3-n8 | 8 | 向高管进阶：权力地图、可见贡献与三层底线 | human | leadership/l3-如何向高管进阶.md |
| l3-n9 | 9 | 层级差异与权谋边界：三层领导与伦理红线 | human | leadership/l3-不同领导层级的区别.md；leadership/l3-向上管理与权谋.md |
| l3-n10 | 10 | 复盘与检查表：把向上/向下/横向沟通变成习惯 | collaborate | leadership/l3-向上沟通.md；leadership/l3-面对沟通能力差的人怎么办.md |

来源映射（旧内容必须吸收进新节点，但 humanGuide 要写成五段新体例）：
- n1 ← 旧 l3-n1；n2 ← 旧 l3-n2；n7 ← 旧 l3-n4；n8 ← 旧 l3-n5；n9 ← 旧 l3-n6。
- n3 合并旧 l3-n3（结论/坏消息/节奏）与旧 c4-n1（结论先行与结构化汇报）、旧 c4-n2（管理预期与主动预判）。
- n4 ← 旧 c4-n3；n5 ← 旧 c4-n4；n6 ← 旧 c4-n5；n10 ← 旧 c4-n6（检查表要同时覆盖向上、向下、横向三个方向）。
每个节点要点都必须能在其 sourceRefs 快照中找到依据；不要写具体公司或个人经历；不得引用旧 c4-nX 或旧模块名。

节点体例（10 个节点全部必须满足）：
- id / seq / title / durationMin(10–18) / content（4–6 条要点）/ humanGuide / aiTier / aiRole / sourceRefs。
- humanGuide 必须严格按下面五段模板，四个标记按顺序出现，且任意两个标记之间、最后一个标记之后都必须有正文：
  **为什么必须由人掌握**：……（1–2 句：为什么 AI 做不了这一判断）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，用分号分隔）
  **自检**：……（一句能当场验证自己的问题）
- aiRole 必须有：aiDoes（≥2 条）、humanMust（≥2 条）、verify（≥2 条）、prompt（含 {{占位符}} 的中文提示词模板）。
- sourceRefs 只能使用上表给该节点的路径，逐条写成 content/sources/... 完整相对路径。

第三步：题目（模块已重组，题号从 l3-q1 重新连续编号）
- 写 ≥48 道题：id 形如 l3-q1、l3-q2……连续且唯一；每题含 nodeId、type（single|multiple|boolean）、stem、options、answer（0 起始下标数组）、explanation（必填）、aiTier（human 或 collaborate）、difficulty（1–3，可选）。
- boolean 题 options 必须恰好是 ["对","错"]；每题 nodeId 必须属于上表 10 个节点；10 个节点每个至少 3 道带自己 nodeId 的题（不许有孤儿题）。
- 至少 2 道题标 `isEnglish: true`（题干与选项写英文，explanation 必须非空）。
- 题干不得照抄旧 c4/l3 的旧题原文。

第四步：subjectives / tasks / glossary / manual
- 保留旧 l3 的 l3-s1..l3-s5、l3-t1..l3-t2、l3-g1..l3-g9（id 不变；如题干与新体系冲突可微调文字）；新增 l3-s6（向下沟通或横向协作场景，字段与旧 subjectives 同构）、新增 l3-t3（一次真实「向上/向下/横向」沟通的交付物，字段与旧 tasks 同构）；glossary 保留 9 条即可（可补 1–2 条）。
- 重写 manual（顶层纯文本，至少 8 个以「- 」开头的非空行，更推荐 12 行左右）：保留旧 l3 manual 的看局/留余地/少表态、读懂老板三件事、坏消息结构、三层底线、权谋当案例库；合并旧 c4 manual 的向上沟通、向下沟通、横向协作、面对沟通能力差的人要点；不得引用旧 c4 或旧模块名。

第五步：自验（必须在 /Users/liyunfei/IdeaProjects/growth-learning-path 下运行）
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/leadership/l3.yaml deep collaborate
  再用 node 统计每个 nodeId 的题目数（全部 ≥3）、题目总数（≥48）、isEnglish 数（≥2）。
最后只回复：修改的文件、节点数、题目数、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

**子代理 B（`content/lessons/communication/c3.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中修改 content/lessons/communication/c3.yaml（只允许修改这一个文件；不要新建或删除其他文件）。
硬性禁令：不做任何 git 写操作（add/commit/checkout/stash/mv/rm 都不行）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得出现个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

背景：c3「谈判与博弈」是 deep 档、模块 aiTier=human。本次由 8 节点扩为 9 节点：n1–n8 保留 id，n7 改标题且只保留谈判视角（原「和销售的关系」内容已迁去 b3，不再引用）；新增 n9「谈判刻意练习：低成本场景、赛前三个数字与复盘」。Task 5 已回填 6 篇新快照（content/sources/communication/ 下的 c3-具体能力.md、c3-包含内容.md、c3-短期内需要提升.md、c3-补充技能.md、c3-练习.md、c3-如何锻炼.md）。

第一步：读取
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/communication/c3.yaml
逐篇读完 content/sources/communication/ 下：c3-薪资谈判.md、c3-合作谈判.md、c3-克服低自尊.md、c3-高级沟通与谈判.md、c3-INTJ如何成为谈判专家.md、c3-ENFP如何成为谈判专家.md、c3-ENFP在谈判中更好地驾驭情绪.md、c3-具体能力.md、c3-包含内容.md、c3-短期内需要提升.md、c3-补充技能.md、c3-练习.md、c3-如何锻炼.md

第二步：9 个节点（id、seq 保持不变；sourceRefs 按下表；content 写 4–6 条要点；humanGuide 五段重写）：

| id | seq | title | sourceRefs（均在 content/sources/communication/ 下） |
|---|---|---|---|
| c3-n1 | 1 | 谈判基本盘：目标区间、底线与 BATNA | c3-薪资谈判.md；c3-INTJ如何成为谈判专家.md；c3-具体能力.md；c3-包含内容.md |
| c3-n2 | 2 | 合作谈判：把蛋糕做大与搭档互补 | c3-合作谈判.md；c3-ENFP如何成为谈判专家.md；c3-具体能力.md |
| c3-n3 | 3 | 薪资谈判：信息、锚定与换筹码 | c3-薪资谈判.md；c3-克服低自尊.md；c3-短期内需要提升.md |
| c3-n4 | 4 | 类型化谈判一：INTJ 的策略型打法 | c3-INTJ如何成为谈判专家.md；c3-合作谈判.md |
| c3-n5 | 5 | 类型化谈判二：ENFP 的情绪驾驭与创意方案 | c3-ENFP在谈判中更好地驾驭情绪.md；c3-ENFP如何成为谈判专家.md；c3-补充技能.md |
| c3-n6 | 6 | 低自尊与谈判心态：先建价值感，再谈条件 | c3-克服低自尊.md；c3-薪资谈判.md |
| c3-n7 | 7 | 与销售/供应商谈：信任建立与区分人和问题 | c3-高级沟通与谈判.md；c3-补充技能.md |
| c3-n8 | 8 | 让步、条件交换与复盘 checklist | c3-高级沟通与谈判.md；c3-INTJ如何成为谈判专家.md；c3-练习.md |
| c3-n9 | 9 | 谈判刻意练习：低成本场景、赛前三个数字与复盘 | c3-如何锻炼.md；c3-练习.md |

规则：
- n1–n6、n8 的 humanGuide 当前是「原文摘录块」式长文，必须整体重写为五段体例（**为什么必须由人掌握**：… / **要练到什么程度** + 3 条「- 」标准 / **常见误区**：… / **自检**：…）；n4、n6 同样写成五段。四标记按顺序出现，标记之间与末段必须有正文。
- n1–n8 的 aiTier 保持 human；n9 的 aiTier 用 human（模块 aiTier=human，节点只能 human）。每个节点都要有 aiRole（aiDoes ≥2、humanMust ≥2、verify ≥2、prompt 含 {{占位符}}），缺的补齐。
- n7 只写与销售/供应商谈判的谈判视角（信任建立、区分人与问题、异议处理、给出清晰下一步）；不要写「要不要做销售 / 销售职业路径」。同时检查现有 c3-q37..c3-q42 的题干：若在问销售职业选择或「和销售的关系」，改写为谈判视角的题（id 与 nodeId 不变）。
- n9 是新节点：要点来自 c3-如何锻炼.md 与 c3-练习.md（低成本练习场景、练习顺序、赛前写下三个数字、复盘方法等）；content 4–6 条，humanGuide 五段，aiRole 四件套。

第三步：题目
- 保留现有 c3-q1..c3-q48 的 id 与 nodeId 分配不变（不得重排、不得删除、不得改 nodeId）；除 n7 销售视角题目外，其余题目文字尽量不动。
- 追加 c3-q49 起至少 3 道挂在 c3-n9（nodeId: c3-n9），type 用 single/multiple/boolean 组合，含 explanation、aiTier: human。
- 保留现有 isEnglish 题（c3-q18、c3-q42）的 isEnglish: true 与英文题干；若因 n7 视角改写了 c3-q42，必须保持英文题干、英文选项并保留 isEnglish: true。
- 最终总题数 ≥51，9 个节点每个 ≥3 道带该 nodeId 的题，无孤儿题、题 id 唯一。

第四步：manual 裁剪（顶层纯文本，至少 8 个以「- 」开头的非空行）
现有 manual 混入了属于其他模块的内容，重写为只覆盖谈判与高级沟通。保留：谈判三数（理想/可接受/底线）与 ZOPA、BATNA、可交换变量、开局锚定、等价交换让步、合作谈判、薪资谈判四阶段、类型化适配、低自尊、高级沟通四维框架、信任三招、高级沟通六类能力、补充技能与现场回答训练法、刻意练习与复盘四问。删除：高级沟通能力群 8 大模块地图整段、向上沟通 / 向下沟通 / 横向协作沟通整段、销售硬实力 / 销售岗位选型与试水 / 教培销售进阶 / 未来路径选择整段、共情最小练习五步整段。不得出现旧模块名 c4 / c5。

subjectives（c3-s1..c3-s6）、tasks（c3-t1..c3-t3）、glossary（c3-g1..c3-g9）保持不动；如个别 scenario/desc 引用了已迁走的销售职业内容，只微调文字，保持 id 与字段结构不变。

第五步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/communication/c3.yaml deep human
  再用 node 校验：c3-q1..c3-q48 全部存在、nodeId 与旧文件一致、c3-n9 至少 3 题、每节点 ≥3 题、isEnglish 至少 2 道。
最后只回复：修改的文件、节点数、题目数、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

- [ ] **Step 2: 主会话运行 GATE（两个模块）**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/leadership/l3.yaml deep collaborate
```

Expected: `VALID content/lessons/leadership/l3.yaml {"nodes":10,...}`（进程退出码 0）。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/communication/c3.yaml deep human
```

Expected: `VALID content/lessons/communication/c3.yaml {"nodes":9,...}`。

- [ ] **Step 3: 主会话结构回归校验**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { execSync } from 'node:child_process';
const checks = [
  { file: 'content/lessons/leadership/l3.yaml', nodes: 10, minQ: 48, minSubj: 6, minTasks: 3, minGloss: 8, keepOldQ: false, minEn: 2 },
  { file: 'content/lessons/communication/c3.yaml', nodes: 9, minQ: 51, minSubj: 6, minTasks: 3, minGloss: 8, keepOldQ: true, minEn: 2 },
];
let bad = 0;
for (const c of checks) {
  const l = yaml.load(fs.readFileSync(c.file, 'utf8'));
  const errs = [];
  if (l.nodes.length !== c.nodes) errs.push('nodes ' + l.nodes.length + ' != ' + c.nodes);
  if (l.questions.length < c.minQ) errs.push('questions ' + l.questions.length + ' < ' + c.minQ);
  if ((l.subjectives || []).length < c.minSubj) errs.push('subjectives ' + (l.subjectives || []).length);
  if ((l.tasks || []).length < c.minTasks) errs.push('tasks ' + (l.tasks || []).length);
  if ((l.glossary || []).length < c.minGloss) errs.push('glossary ' + (l.glossary || []).length);
  const ids = new Set(l.nodes.map((n) => n.id));
  for (const n of l.nodes) {
    const cnt = l.questions.filter((q) => q.nodeId === n.id).length;
    if (cnt < 3) errs.push(n.id + ' questions ' + cnt + '/3');
    const hg = String(n.humanGuide || '');
    const marks = ['**为什么必须由人掌握**：', '**要练到什么程度**', '**常见误区**：', '**自检**：'];
    let pos = -1;
    for (const m of marks) { const i = hg.indexOf(m); if (i <= pos) errs.push(n.id + ' hg order ' + m); pos = i; }
    const seg = hg.slice(hg.indexOf('**要练到什么程度**')).split('**常见误区**')[0];
    if ((seg.match(/^- /gm) || []).length < 3) errs.push(n.id + ' hg bullets <3');
  }
  if (l.questions.some((q) => !ids.has(q.nodeId))) errs.push('orphan nodeId');
  if (new Set(l.questions.map((q) => q.id)).size !== l.questions.length) errs.push('dup qid');
  if (l.questions.filter((q) => q.isEnglish === true).length < c.minEn) errs.push('isEnglish < ' + c.minEn);
  if (l.module !== c.file.split('/').pop().replace('.yaml', '')) errs.push('module mismatch ' + l.module);
  if (c.keepOldQ) {
    const old = yaml.load(execSync('git show HEAD:' + c.file, { encoding: 'utf8' }));
    const cur = new Map(l.questions.map((q) => [q.id, q.nodeId]));
    for (const q of old.questions) {
      if (!cur.has(q.id)) errs.push('missing old ' + q.id);
      else if (cur.get(q.id) !== q.nodeId) errs.push(q.id + ' nodeId changed');
    }
  }
  if (errs.length) { bad += 1; console.error('FAIL', c.file, errs.join('; ')); } else console.log('OK', c.file, l.nodes.length, l.questions.length);
}
process.exit(bad ? 1 : 0);
"
```

Expected: 两行 `OK content/lessons/leadership/l3.yaml 10 ...` / `OK content/lessons/communication/c3.yaml 9 ...`（退出码 0）。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node scripts/privacy-check.mjs --all && git status --short && git diff --stat
```

Expected: privacy-check 通过；`git status --short` 仅显示 ` M content/lessons/leadership/l3.yaml` 与 ` M content/lessons/communication/c3.yaml`；`git diff --stat` 仅这两文件。

- [ ] **Step 4: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/lessons/leadership/l3.yaml content/lessons/communication/c3.yaml && git commit -m "feat(content): 重组 l3（合并旧 c4）与 c3（谈判视角拆分+刻意练习）"
```

---

### Task 8: 重建 i4（量化投研）、补全 i1、新建 b1（副业选择与变现路径）

**Files:**
- Modify: `content/lessons/investing/i1.yaml`（8 节点补五段 `humanGuide`；n2 吸收旧 `i4-n4`、n8 吸收旧 `i4-n1`；`i1-q1..q48` 原样保留）
- Modify（全量重写）: `content/lessons/investing/i4.yaml`（全新 6 节点 / ≥36 题 / `i4-q1..`）
- Create: `content/lessons/business/b1.yaml`（新模块，6 节点 / ≥36 题 / `b1-q1..`；需先建目录 `content/lessons/business/`）
- Read-only: `git show HEAD:content/lessons/investing/i4.yaml`、`git show HEAD:content/lessons/family/f4.yaml`、`content/sources/investing/*.md`（i1 与 corpus/i4 共 28 篇）、`content/sources/business/b1-*.md`（5 篇）

**Interfaces:**
- Consumes: Task 6 归位后的 `content/sources/business/b1-副业选择.md`、`b1-暴利与坑人.md`、`b1-暴利类型选择.md`、`b1-量化副业.md`、`b1-理财副业.md` 与 `content/sources/investing/i4-*.md`（5 篇）、`corpus-*.md`（12 篇）
- Produces: `content/lessons/investing/i1.yaml`（8 节点 / 48 题不变 / 全节点五段 humanGuide / 手工吸收旧 i4 的财务规划与投资分布要点）；`content/lessons/investing/i4.yaml`（6 节点 / ≥36 题 / `i4-q1..`）；`content/lessons/business/b1.yaml`（6 节点 / ≥36 题 / `b1-q1..`）

- [ ] **Step 1: 建目录并并行派发三个内容子代理（i1、i4、b1）**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && mkdir -p content/lessons/business`

用 `Agent` 工具在**同一条消息**里发起三个 `general-purpose` 子代理（并行）。三个子代理各自只改一个 lesson YAML，**不做任何 git 操作**，不运行 `npm test` / `npm run content:build` / `node scripts/content-check.mjs --all` / `node scripts/privacy-check.mjs` / `npm run pack`。

**子代理 A（`content/lessons/investing/i1.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中补全 content/lessons/investing/i1.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入任何个人金额、账户规模、收益率数字、回测业绩数字、个人经历、姓名、联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式（「收益率」三个字后面不得紧跟数字）。

背景：i1「投资体系与自我认知」是 deep 档、模块 aiTier=human、8 节点 48 题。本次只做三件事：① 8 个节点当前 humanGuide 全为空，全部补成五段体例；② i1-n2 吸收旧 i4-n4（投资分布：三账户分仓与资金规则）的要点；③ i1-n8 吸收旧 i4-n1（财务规划：双轨制账务风险与四重隔离）的要点。既有 i1-q1..i1-q48 不重排、不删除、不新增，nodeId 不变。节点标题与 id 保持不变，sourceRefs 保持现有即可（如需要可补充已有快照路径）。

第一步：读取
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/investing/i1.yaml
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/investing/i4.yaml   （看旧 i4-n1「财务规划：双轨制账务风险与四重隔离」与旧 i4-n4「投资分布：三账户分仓与资金规则」的 content、aiRole）
逐篇读完 i1 各节点 sourceRefs 指向的 content/sources/investing/ 快照（i1-*.md、i2-*.md）。

第二步：改写节点
- 8 个节点逐个写五段 humanGuide（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
- 每个节点保留 aiTier: human（模块 aiTier=human），确保 aiRole 齐全：aiDoes ≥2、humanMust ≥2、verify ≥2、prompt（含 {{占位符}}）。缺的补齐。
- i1-n2：content 融入旧 i4-n4 的「三账户分仓与资金规则」要点（从快照 i1-投资分布.md 取依据），humanGuide 覆盖「分仓规则是人给自己定的纪律」。
- i1-n8：content 融入旧 i4-n1 的「双轨制账务风险与四重隔离」要点（从快照 i1-双轨制账务风险.md 取依据），humanGuide 覆盖「隔离是风险底线」。
- 其余 6 个节点 content 可保留原文，是否微调由你决定；不得删除既有要点。
- 不得写入个人金额/收益数字；年度复盘类要点只写方法与口径，不写具体数字。

第三步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/investing/i1.yaml deep human
  再用 node 校验：i1 仍是 8 节点、48 题，题 id 与 nodeId 与 `git show HEAD:content/lessons/investing/i1.yaml` 完全相同，每个节点 6 题。
最后只回复：修改的文件、节点数/题数、GATE 输出。不要做任何 git 操作。
```

**子代理 B（`content/lessons/investing/i4.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「完全重建」 content/lessons/investing/i4.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得抄录快照中的个人金额、账户规模、收益率数字、回测业绩数字、个人经历、姓名、联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式（「收益率」三个字后面不得紧跟数字）。允许保留的是规则参数（如 21 日调仓、20% 移动止损、止损后冷却期等规则描述），不得写「收益率为 X」「年化 X%」这类业绩承诺；全模块口径是教育与方法，不构成投资建议、不构成买卖指令。

背景：i4 原为「财务规划与副业」（4 节点），重构后改为全新模块「量化投研与策略工程」：standard 档、模块 aiTier=collaborate、6 节点、模块标题「量化投研与策略工程」。旧 i4 的内容（财务规划、量化副业、理财副业、投资分布）已分别迁去 i1 与 b1；你只写量化投研。

第一步：读取
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/investing/i4.yaml   （只为看字段结构与 tasks/subjectives/glossary 体例，不复用旧节点）
逐篇读完下列 content/sources/investing/ 快照（按节点分组）：
  n1：corpus-股票数据解读.md、corpus-中期量化研究工程附录.md
  n2：corpus-情绪面数据采集.md、corpus-A股情绪博弈与交易系统.md
  n3：corpus-A股中短线波段趋势.md、corpus-A股月内交易策略.md、corpus-A股主升浪S0规则.md、corpus-A股投资策略实战.md、i4-三维量化指标方案.md、i4-动量效应与BOLL均值回归.md、i4-基本面过滤与布林带均值回归.md、i4-美股波段具体策略.md、i4-银行股与BOLL策略.md
  n4：corpus-多因子文献综述.md、corpus-多因子预注册研究计划.md
  n5：corpus-交易系统研究审计.md、corpus-中期量化研究工程附录.md
  n6：corpus-中期量化研究文档集.md、corpus-多因子预注册研究计划.md、corpus-中期量化研究工程附录.md

第二步：产出 6 个节点（id、seq、title、aiTier、sourceRefs 严格按下表；content 4–6 条要点；humanGuide 五段；aiRole 四件套；durationMin 10–18）：

| id | seq | title | aiTier | sourceRefs（均在 content/sources/investing/ 下） |
|---|---|---|---|---|
| i4-n1 | 1 | 股票数据解读与数据工程：口径、复权与因子数据 | collaborate | corpus-股票数据解读.md；corpus-中期量化研究工程附录.md |
| i4-n2 | 2 | 情绪面数据与情绪周期：采集、指标与博弈 | collaborate | corpus-情绪面数据采集.md；corpus-A股情绪博弈与交易系统.md |
| i4-n3 | 3 | A 股策略族：波段、月内与主升浪规则 | human | corpus-A股中短线波段趋势.md；corpus-A股月内交易策略.md；corpus-A股主升浪S0规则.md；corpus-A股投资策略实战.md；i4-三维量化指标方案.md；i4-动量效应与BOLL均值回归.md；i4-基本面过滤与布林带均值回归.md；i4-美股波段具体策略.md；i4-银行股与BOLL策略.md |
| i4-n4 | 4 | 多因子研究：文献证据与预注册计划 | human | corpus-多因子文献综述.md；corpus-多因子预注册研究计划.md |
| i4-n5 | 5 | 交易系统审计与回测口径 | human | corpus-交易系统研究审计.md；corpus-中期量化研究工程附录.md |
| i4-n6 | 6 | 研究边界、证据标签与能力圈 | human | corpus-中期量化研究文档集.md；corpus-多因子预注册研究计划.md；corpus-中期量化研究工程附录.md |

写法要求：
- n1 讲数据口径（复权、字段、数据质量、工程附录里的研究工程约束），n2 讲情绪面数据采集与情绪周期指标及博弈含义，n3 讲 A 股策略族的规则框架（波段/月内/主升浪规则、三维指标、BOLL 均值回归与失效场景、银行股为何不适合 BOLL、美股波段具体策略），n4 讲多因子文献证据与预注册研究计划，n5 讲交易系统审计与回测口径（回测偏差、样本内外、审计清单），n6 讲研究边界、证据标签与能力圈（不构成投资建议）。
- n3 的 9 篇快照只做「规则框架与机制说明」，不得把其中的个人回测收益或账户数字写进课程。
- 节点体例：humanGuide 必须五段（**为什么必须由人掌握**：… / **要练到什么程度** + 3 条「- 」标准 / **常见误区**：… / **自检**：…；四标记按顺序，标记之间与末段有正文）；aiRole 必须 aiDoes ≥2、humanMust ≥2、verify ≥2、prompt 含 {{占位符}}；aiTier 按上表（模块 aiTier=collaborate，节点只能是 collaborate 或 human）；sourceRefs 只用上表本节点路径，逐条写 content/sources/investing/... 完整相对路径。

第三步：题目 / subjectives / tasks / glossary / manual
- 题目：id 从 i4-q1 起连续唯一，全模块 ≥36 道（推荐 36–40），每题含 nodeId、type（single|multiple|boolean）、stem、options、answer、explanation、aiTier（human 或 collaborate）；boolean 题 options 必须是 ["对","错"]；6 个节点每个 ≥3 道带自己 nodeId 的题，无孤儿题；题干必须体现规则/机制，不出「保证赚钱/买哪只」这类题。
- subjectives：i4-s1..i4-s5（≥5 道，字段同旧 i4：id/mode/title/scenario/points/reference/aiAssist）。
- tasks：i4-t1..i4-t2（≥2 道，字段同旧 i4 tasks）。
- glossary：≥8 条（如 复权、前视偏差、样本外、预注册、情绪周期、多因子、Z-Score、审计清单、移动止损；字段 en/cn/meaning 同旧）。
- manual：顶层纯文本，≥8 个以「- 」开头的非空行，12 行左右；概述量化投研全流程（数据→情绪面→策略族→多因子→审计→边界），并写明「只讲方法与规则，不构成投资建议，不提供买卖指令」；不得引用个人业绩数字。

第四步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/investing/i4.yaml standard collaborate
  再用 node 确认：6 节点、≥36 题、每节点 ≥3 题、subjectives ≥5、tasks ≥2、glossary ≥8。
最后只回复：修改的文件、节点数/题数、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

**子代理 C（`content/lessons/business/b1.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「新建」 content/lessons/business/b1.yaml（只允许创建/修改这一个文件；目录 content/lessons/business/ 已由主会话建好）。
硬性禁令：不做任何 git 写操作；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人收入/金额/副业收入数字/个人经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

背景：新课题 business「副业与商业化」下第一个模块 b1「副业选择与变现路径」：standard 档、模块 aiTier=collaborate、6 节点。素材来自旧 family/f4 的副业选择与暴利识坑（旧 f4-n5）、旧 investing/i4 的量化副业（旧 i4-n2）与理财副业（旧 i4-n3），以及 Task 6 归位后的 5 篇快照（content/sources/business/ 下）。

第一步：读取
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/family/f4.yaml   （看旧 f4-n5「副业选择与暴利识坑」的 content/aiRole；也看 subjectives/tasks/glossary 的字段体例）
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/investing/i4.yaml   （看旧 i4-n2「量化副业」与旧 i4-n3「理财副业」的 content/aiRole）
逐篇读完 content/sources/business/ 下：b1-副业选择.md、b1-暴利与坑人.md、b1-暴利类型选择.md、b1-量化副业.md、b1-理财副业.md

第二步：产出 6 个节点（id、seq、title、aiTier、sourceRefs 严格按下表；content 4–6 条要点；humanGuide 五段；aiRole 四件套；durationMin 10–18）：

| id | seq | title | aiTier | sourceRefs（均在 content/sources/business/ 下） |
|---|---|---|---|---|
| b1-n1 | 1 | 副业选择：少社交、能赚钱、不易被抄 | human | b1-副业选择.md |
| b1-n2 | 2 | 信息差与暴利：暴利来源、坑人信号与类型选择 | human | b1-暴利与坑人.md；b1-暴利类型选择.md |
| b1-n3 | 3 | 量化副业：主业筛选、合规边界与两条主线 | collaborate | b1-量化副业.md |
| b1-n4 | 4 | 量化副业：三个月最小闭环 | collaborate | b1-量化副业.md |
| b1-n5 | 5 | 内容副业：三平台飞轮与一份素材多次分发 | collaborate | b1-理财副业.md |
| b1-n6 | 6 | 内容副业：平台分工判断与 P0–P2 启动优先级 | collaborate | b1-理财副业.md |

来源映射：n1、n2 ← 旧 f4-n5 拆出（副业选择三原则、暴利来源、坑人信号、暴利类型选择）；n3、n4 ← 旧 i4-n2 拆出（适合搞副业的主业特征、合规边界、两条主线、三个月最小闭环）；n5、n6 ← 旧 i4-n3 拆出（内容飞轮、平台分工、一份素材多次分发、P0–P2 优先级）。

节点体例（6 个节点全部必须满足）：
- id / seq / title / durationMin(10–18) / content（4–6 条要点）/ humanGuide / aiTier / aiRole / sourceRefs。
- humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
- aiRole 必须有 aiDoes ≥2、humanMust ≥2、verify ≥2、prompt（含 {{占位符}} 的中文提示词模板）。
- aiTier 按上表（模块 aiTier=collaborate，节点只能是 collaborate 或 human）；sourceRefs 只用上表本节点路径，逐条写 content/sources/business/... 完整相对路径。

第三步：题目 / subjectives / tasks / glossary / manual
- 题目：id 从 b1-q1 起连续唯一，全模块 ≥36 道（推荐 36–40），每题含 nodeId、type（single|multiple|boolean）、stem、options、answer、explanation、aiTier（human 或 collaborate）；boolean 题 options 必须是 ["对","错"]；6 个节点每个 ≥3 道带自己 nodeId 的题，无孤儿题。
- subjectives：b1-s1..b1-s5（≥5 道，字段：id/mode/title/scenario/points/reference/aiAssist，结构参考旧 i4/f4）。
- tasks：b1-t1..b1-t2（≥2 道，字段：id/mode/title/desc/deliverables/evaluateHint/aiWorkflow/humanCheck 等，参考旧文件）。
- glossary：≥8 条（字段 en/cn/meaning）。
- manual：顶层纯文本，≥8 个以「- 」开头的非空行（12 行左右）：概述副业选择三原则、暴利与坑人信号、量化副业（主业筛选/合规/闭环）、内容副业（平台分工/素材复用/优先级）。
- 顶层键必须齐全：module（必须等于 b1）、manual、nodes、questions、subjectives、tasks、glossary。

第四步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/business/b1.yaml standard collaborate
  再用 node 确认：module=b1、6 节点、≥36 题、每节点 ≥3 题、subjectives ≥5、tasks ≥2、glossary ≥8、manual ≥8 行。
最后只回复：新建的文件、节点数/题数、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

- [ ] **Step 2: 主会话运行 GATE（三个模块）**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/investing/i1.yaml deep human && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/investing/i4.yaml standard collaborate && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/business/b1.yaml standard collaborate
```

Expected: 三行 `VALID ...`（退出码 0）。

- [ ] **Step 3: 主会话结构回归校验**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { execSync } from 'node:child_process';
const checks = [
  { file: 'content/lessons/investing/i1.yaml', nodes: 8, minQ: 48, maxQ: 48, minSubj: 6, minTasks: 3, minGloss: 8, keepOldQ: true, minEn: 2 },
  { file: 'content/lessons/investing/i4.yaml', nodes: 6, minQ: 36, maxQ: 60, minSubj: 5, minTasks: 2, minGloss: 8, keepOldQ: false, minEn: 0 },
  { file: 'content/lessons/business/b1.yaml', nodes: 6, minQ: 36, maxQ: 60, minSubj: 5, minTasks: 2, minGloss: 8, keepOldQ: false, minEn: 0 },
];
let bad = 0;
for (const c of checks) {
  const l = yaml.load(fs.readFileSync(c.file, 'utf8'));
  const errs = [];
  if (l.nodes.length !== c.nodes) errs.push('nodes ' + l.nodes.length + ' != ' + c.nodes);
  if (l.questions.length < c.minQ) errs.push('questions ' + l.questions.length + ' < ' + c.minQ);
  if (l.questions.length > c.maxQ) errs.push('questions ' + l.questions.length + ' > ' + c.maxQ);
  if ((l.subjectives || []).length < c.minSubj) errs.push('subjectives ' + (l.subjectives || []).length);
  if ((l.tasks || []).length < c.minTasks) errs.push('tasks ' + (l.tasks || []).length);
  if ((l.glossary || []).length < c.minGloss) errs.push('glossary ' + (l.glossary || []).length);
  const ids = new Set(l.nodes.map((n) => n.id));
  for (const n of l.nodes) {
    const cnt = l.questions.filter((q) => q.nodeId === n.id).length;
    if (cnt < 3) errs.push(n.id + ' questions ' + cnt + '/3');
    const hg = String(n.humanGuide || '');
    const marks = ['**为什么必须由人掌握**：', '**要练到什么程度**', '**常见误区**：', '**自检**：'];
    let pos = -1;
    for (const m of marks) { const i = hg.indexOf(m); if (i <= pos) errs.push(n.id + ' hg order ' + m); pos = i; }
    const seg = hg.slice(hg.indexOf('**要练到什么程度**')).split('**常见误区**')[0];
    if ((seg.match(/^- /gm) || []).length < 3) errs.push(n.id + ' hg bullets <3');
  }
  if (l.questions.some((q) => !ids.has(q.nodeId))) errs.push('orphan nodeId');
  if (new Set(l.questions.map((q) => q.id)).size !== l.questions.length) errs.push('dup qid');
  if (l.questions.filter((q) => q.isEnglish === true).length < c.minEn) errs.push('isEnglish < ' + c.minEn);
  if (l.module !== c.file.split('/').pop().replace('.yaml', '')) errs.push('module mismatch ' + l.module);
  if (c.keepOldQ) {
    const old = yaml.load(execSync('git show HEAD:' + c.file, { encoding: 'utf8' }));
    const cur = new Map(l.questions.map((q) => [q.id, q.nodeId]));
    for (const q of old.questions) {
      if (!cur.has(q.id)) errs.push('missing old ' + q.id);
      else if (cur.get(q.id) !== q.nodeId) errs.push(q.id + ' nodeId changed');
    }
  }
  if (errs.length) { bad += 1; console.error('FAIL', c.file, errs.join('; ')); } else console.log('OK', c.file, l.nodes.length, l.questions.length);
}
process.exit(bad ? 1 : 0);
"
```

Expected: 三行 `OK ...`（退出码 0）。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node scripts/privacy-check.mjs --all && git status --short && git diff --stat
```

Expected: privacy-check 通过；`git status --short` 仅显示 ` M content/lessons/investing/i1.yaml`、` M content/lessons/investing/i4.yaml`、`?? content/lessons/business/b1.yaml`（如主会话已 add 目录则显示 `?? content/lessons/business/`）；不得有其它改动。

- [ ] **Step 4: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/lessons/investing/i1.yaml content/lessons/investing/i4.yaml content/lessons/business/b1.yaml && git commit -m "feat(content): 重建 i4 量化投研、补全 i1 并新建 b1 副业选择与变现路径"
```

---

### Task 9: 新建 b2（营销与内容增长）与 b3（销售与创业路径）

**Files:**
- Create: `content/lessons/business/b2.yaml`（6 节点 / ≥36 题 / `b2-q1..`）
- Create: `content/lessons/business/b3.yaml`（6 节点 / ≥36 题 / `b3-q1..`）
- Read-only: `git show HEAD:content/lessons/family/f4.yaml`（旧营销×代码×投资等节点）、`content/sources/business/b2-*.md`（6 篇）、`b3-*.md`（3 篇）、`content/sources/metacognition/m2-核心能力刻意训练清单：批判性思维、表达、自驱学习.md`

**Interfaces:**
- Consumes: Task 6 归位后的 `content/sources/business/b2-营销技能.md`、`b2-营销文优化SOP.md`、`b2-SOP-1.2.md`、`b2-诊断报告模版.md`、`b2-分发选品获客.md`、`b2-营销代码投资.md`、`b3-和销售的关系.md`、`b3-如何向教培销售进阶.md`、`b3-未来路径选择.md`；Task 8 已建好的 `content/lessons/business/` 目录
- Produces: `content/lessons/business/b2.yaml`（6 节点 / ≥36 题 / `b2-q1..` / ≥5 主观 / ≥2 任务 / ≥8 术语）；`content/lessons/business/b3.yaml`（6 节点 / ≥36 题 / `b3-q1..`）

- [ ] **Step 1: 并行派发两个内容子代理（b2、b3）**

用 `Agent` 工具在**同一条消息**里发起两个 `general-purpose` 子代理（并行），**不做任何 git 操作**，不运行 `npm test` / `npm run content:build` / `node scripts/content-check.mjs --all` / `node scripts/privacy-check.mjs` / `npm run pack`。

**子代理 A（`content/lessons/business/b2.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「新建」 content/lessons/business/b2.yaml（只允许创建/修改这一个文件）。
硬性禁令：不做任何 git 写操作；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/收入数字/个人经历/姓名/联系方式/客户信息；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

背景：新课题 business「副业与商业化」第二个模块 b2「营销与内容增长」：standard 档、模块 aiTier=delegate、6 节点。素材来自旧 family/f4 的 n1–n4 与 n6（营销技能、营销文优化 SOP、SOP 1.2 与诊断报告、分发选品获客、营销×代码×投资），以及 Task 6 归位后的 6 篇快照。注意：旧 f4 的副业选择/暴利内容归 b1，旧 f4 的核心能力清单快照已删除，已用 metacognition/m2-核心能力刻意训练清单 副本取代。

第一步：读取
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/family/f4.yaml   （旧 f4-n1..n4、n6 的 content/aiRole 与 subjectives/tasks/glossary 体例）
逐篇读完 content/sources/business/ 下：b2-营销技能.md、b2-营销文优化SOP.md、b2-SOP-1.2.md、b2-诊断报告模版.md、b2-分发选品获客.md、b2-营销代码投资.md；以及 content/sources/metacognition/m2-核心能力刻意训练清单：批判性思维、表达、自驱学习.md

第二步：产出 6 个节点（id、seq、title、aiTier、sourceRefs 严格按下表；content 4–6 条要点；humanGuide 五段；aiRole 四件套；durationMin 10–18）：

| id | seq | title | aiTier | sourceRefs |
|---|---|---|---|---|
| b2-n1 | 1 | 营销技能栈与独立开发者最短路径 | delegate | content/sources/business/b2-营销技能.md |
| b2-n2 | 2 | 营销文优化 SOP：诊断、重构与质量门 | delegate | content/sources/business/b2-营销文优化SOP.md |
| b2-n3 | 3 | SOP 1.2 与诊断报告：发布后评分、对标与验收 | delegate | content/sources/business/b2-SOP-1.2.md；content/sources/business/b2-诊断报告模版.md |
| b2-n4 | 4 | 分发、选品、获客与销售：四个概念的分工 | delegate | content/sources/business/b2-分发选品获客.md |
| b2-n5 | 5 | 营销×代码：自动化内容管线与数据工具 | collaborate | content/sources/business/b2-营销代码投资.md |
| b2-n6 | 6 | 营销×投资：合规红线与核心能力边界 | human | content/sources/business/b2-营销代码投资.md；content/sources/metacognition/m2-核心能力刻意训练清单：批判性思维、表达、自驱学习.md |

节点体例（6 个节点全部必须满足）：
- id / seq / title / durationMin(10–18) / content（4–6 条要点）/ humanGuide / aiTier / aiRole / sourceRefs。
- humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
- aiRole 必须有 aiDoes ≥2、humanMust ≥2、verify ≥2、prompt（含 {{占位符}} 的中文提示词模板）。
- aiTier 按上表（模块 aiTier=delegate，节点可以是 delegate / collaborate / human）；sourceRefs 只用上表本节点路径，逐条写完整相对路径。
- n5、n6 必须做拆分：n5 只讲「营销×代码」的自动化内容管线与数据工具；n6 只讲「营销×投资」的合规红线与核心能力边界（引用核心能力刻意训练清单副本）。

第三步：题目 / subjectives / tasks / glossary / manual
- 题目：id 从 b2-q1 起连续唯一，全模块 ≥36 道（推荐 36–40），每题含 nodeId、type（single|multiple|boolean）、stem、options、answer、explanation、aiTier（按节点 aiTier ≤ 模块）；boolean 题 options 必须是 ["对","错"]；6 个节点每个 ≥3 道带自己 nodeId 的题，无孤儿题。
- subjectives：b2-s1..b2-s5（≥5 道，字段：id/mode/title/scenario/points/reference/aiAssist）。
- tasks：b2-t1..b2-t2（≥2 道，字段参考旧 f4.yaml 的 tasks）。
- glossary：≥8 条（字段 en/cn/meaning）。
- manual：顶层纯文本，≥8 个以「- 」开头的非空行（12 行左右）：概述营销技能栈、营销文优化 SOP（诊断→重构→质量门）、SOP 1.2 与诊断报告、分发/选品/获客/销售分工、营销×代码、营销×投资与合规红线。
- 顶层键必须齐全：module（必须等于 b2）、manual、nodes、questions、subjectives、tasks、glossary。

第四步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/business/b2.yaml standard delegate
  再用 node 确认：module=b2、6 节点、≥36 题、每节点 ≥3 题、subjectives ≥5、tasks ≥2、glossary ≥8、manual ≥8 行。
最后只回复：新建的文件、节点数/题数、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

**子代理 B（`content/lessons/business/b3.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「新建」 content/lessons/business/b3.yaml（只允许创建/修改这一个文件）。
硬性禁令：不做任何 git 写操作；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人收入/金额/个人经历/姓名/联系方式/客户信息；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

背景：新课题 business「副业与商业化」第三个模块 b3「销售与创业路径」：standard 档、模块 aiTier=human、6 节点。素材来自旧 communication/c3 的「和销售的关系」（快照已迁到 content/sources/business/b3-和销售的关系.md）以及 Task 5 回填的两篇快照（b3-如何向教培销售进阶.md、b3-未来路径选择.md）。

第一步：读取
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/communication/c3.yaml   （读 manual 中与销售/教培/未来路径相关的行作背景；再看 subjectives/tasks/glossary 的字段体例）
逐篇读完 content/sources/business/ 下：b3-和销售的关系.md、b3-如何向教培销售进阶.md、b3-未来路径选择.md

第二步：产出 6 个节点（id、seq、title、aiTier、sourceRefs 严格按下表；content 4–6 条要点；humanGuide 五段；aiRole 四件套；durationMin 10–18）：

| id | seq | title | aiTier | sourceRefs |
|---|---|---|---|---|
| b3-n1 | 1 | 销售的五项沟通能力：信任、提问、解释、异议、推进 | human | content/sources/business/b3-和销售的关系.md |
| b3-n2 | 2 | 销售硬实力与岗位选型：学习、分析、自驱、节奏与试水 | human | content/sources/business/b3-和销售的关系.md |
| b3-n3 | 3 | 教培销售进阶：K12 招生与咨询式销售的区别 | human | content/sources/business/b3-和销售的关系.md；content/sources/business/b3-如何向教培销售进阶.md |
| b3-n4 | 4 | 教育行业角色匹配与不违背底线的调整 | human | content/sources/business/b3-和销售的关系.md |
| b3-n5 | 5 | 创业潜质与避雷形态 | human | content/sources/business/b3-和销售的关系.md |
| b3-n6 | 6 | 三种创业路径与第一桶金 | human | content/sources/business/b3-和销售的关系.md；content/sources/business/b3-未来路径选择.md |

节点体例（6 个节点全部必须满足）：
- id / seq / title / durationMin(10–18) / content（4–6 条要点）/ humanGuide / aiTier / aiRole / sourceRefs。
- humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
- aiRole 必须有 aiDoes ≥2、humanMust ≥2、verify ≥2、prompt（含 {{占位符}} 的中文提示词模板）。
- aiTier 全部 human（模块 aiTier=human）；sourceRefs 只用上表本节点路径，逐条写完整相对路径；每个节点要点必须能在其 refs 快照中找到依据。
- b3-n4 写「角色匹配与不违背底线」：把「不适合做销售」改写成「不适合某类高压岗位」，给出与本人价值观不冲突的调整动作；依据快照中的教育行业角色与底线内容。

第三步：题目 / subjectives / tasks / glossary / manual
- 题目：id 从 b3-q1 起连续唯一，全模块 ≥36 道（推荐 36–40），每题含 nodeId、type（single|multiple|boolean）、stem、options、answer、explanation、aiTier: human；boolean 题 options 必须是 ["对","错"]；6 个节点每个 ≥3 道带自己 nodeId 的题，无孤儿题。
- subjectives：b3-s1..b3-s5（≥5 道，字段：id/mode/title/scenario/points/reference/aiAssist）。
- tasks：b3-t1..b3-t2（≥2 道，字段参考旧 c3.yaml 的 tasks）。
- glossary：≥8 条（字段 en/cn/meaning）。
- manual：顶层纯文本，≥8 个以「- 」开头的非空行（12 行左右）：概述销售五项沟通能力、销售硬实力与岗位选型与试水路径、教培销售/咨询式销售区别、教育行业角色匹配、创业潜质与避雷、三种创业路径与三大条件。
- 顶层键必须齐全：module（必须等于 b3）、manual、nodes、questions、subjectives、tasks、glossary。

第四步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/business/b3.yaml standard human
  再用 node 确认：module=b3、6 节点、≥36 题、每节点 ≥3 题、subjectives ≥5、tasks ≥2、glossary ≥8、manual ≥8 行。
最后只回复：新建的文件、节点数/题数、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

- [ ] **Step 2: 主会话运行 GATE（两个模块）**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/business/b2.yaml standard delegate
```

Expected: `VALID content/lessons/business/b2.yaml {"nodes":6,...}`。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/business/b3.yaml standard human
```

Expected: `VALID content/lessons/business/b3.yaml {"nodes":6,...}`。

- [ ] **Step 3: 主会话结构回归校验**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
const checks = ['content/lessons/business/b2.yaml', 'content/lessons/business/b3.yaml'];
let bad = 0;
for (const file of checks) {
  const l = yaml.load(fs.readFileSync(file, 'utf8'));
  const errs = [];
  if (l.nodes.length !== 6) errs.push('nodes ' + l.nodes.length + ' != 6');
  if (l.questions.length < 36) errs.push('questions ' + l.questions.length + ' < 36');
  if ((l.subjectives || []).length < 5) errs.push('subjectives ' + (l.subjectives || []).length);
  if ((l.tasks || []).length < 2) errs.push('tasks ' + (l.tasks || []).length);
  if ((l.glossary || []).length < 8) errs.push('glossary ' + (l.glossary || []).length);
  if (String(l.manual || '').split('\n').filter((x) => x.trim().startsWith('- ')).length < 8) errs.push('manual lines < 8');
  const ids = new Set(l.nodes.map((n) => n.id));
  for (const n of l.nodes) {
    const cnt = l.questions.filter((q) => q.nodeId === n.id).length;
    if (cnt < 3) errs.push(n.id + ' questions ' + cnt + '/3');
    const hg = String(n.humanGuide || '');
    const marks = ['**为什么必须由人掌握**：', '**要练到什么程度**', '**常见误区**：', '**自检**：'];
    let pos = -1;
    for (const m of marks) { const i = hg.indexOf(m); if (i <= pos) errs.push(n.id + ' hg order ' + m); pos = i; }
    const seg = hg.slice(hg.indexOf('**要练到什么程度**')).split('**常见误区**')[0];
    if ((seg.match(/^- /gm) || []).length < 3) errs.push(n.id + ' hg bullets <3');
  }
  if (l.questions.some((q) => !ids.has(q.nodeId))) errs.push('orphan nodeId');
  if (new Set(l.questions.map((q) => q.id)).size !== l.questions.length) errs.push('dup qid');
  if (l.module !== file.split('/').pop().replace('.yaml', '')) errs.push('module mismatch ' + l.module);
  if (errs.length) { bad += 1; console.error('FAIL', file, errs.join('; ')); } else console.log('OK', file, l.nodes.length, l.questions.length);
}
process.exit(bad ? 1 : 0);
"
```

Expected: 两行 `OK ...`（退出码 0）。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node scripts/privacy-check.mjs --all && git status --short
```

Expected: privacy-check 通过；`git status --short` 仅显示 `?? content/lessons/business/b2.yaml`、`?? content/lessons/business/b3.yaml`（若 T8 已提交 b1，则 business 目录不被整体列为未跟踪）。

- [ ] **Step 4: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/lessons/business/b2.yaml content/lessons/business/b3.yaml && git commit -m "feat(content): 新建 b2 营销与内容增长、b3 销售与创业路径"
```

---

### Task 10: 重建 f2（原生家庭与自我成长）、升级 f3（婚恋案例与决策）、重建 f4（亲密关系与婚后经营）

**Files:**
- Modify（全量重写）: `content/lessons/family/f2.yaml`（10 节点 / ≥36 题 / `f2-q1..`）
- Modify: `content/lessons/family/f3.yaml`（7 节点；`f3-q1..q36` 保留；新增 `f3-n7` 与 `f3-q37..` ≥3 题；全部节点补五段 humanGuide）
- Modify（全量重写）: `content/lessons/family/f4.yaml`（6 节点 / ≥36 题 / `f4-q1..`）
- Read-only: `git show HEAD:content/lessons/family/f2.yaml`（旧 6 节点）、`git show HEAD:content/lessons/communication/c5.yaml`（旧 6 节点）、`git show HEAD:content/lessons/family/f4.yaml`（旧营销 6 节点，仅看体例）、`content/sources/family/f2-*.md`、`f3-*.md`、`f4-*.md`

**Interfaces:**
- Consumes: Task 5 回填的 `family/f2-精神弑父.md`、`f2-如何应对父母的情绪反应.md`、`f2-父母是否爱自己.md`、`f2-如何与不爱自己的父母相处.md`、`f3-东亚与英美民法典区别.md`、`f4-婚姻问题.md`；Task 6 移动后的 `family/f4-婚后关系.md`、`f4-家庭沟通方法.md`、`f4-婆媳关系处理.md`、`f3-实战-关于父母的沟通.md`、`f2-经济不独立时，如何平衡对与父母的依赖和自我边界的建立.md`
- Produces: `content/lessons/family/f2.yaml`（10 节点 / ≥36 题 / `f2-q1..`）；`content/lessons/family/f3.yaml`（7 节点 / `f3-q1..q36` 原样 / `f3-q37..` ≥3 题挂 `f3-n7`）；`content/lessons/family/f4.yaml`（6 节点 / ≥36 题 / `f4-q1..`）

- [ ] **Step 1: 并行派发三个内容子代理（f2、f3、f4）**

用 `Agent` 工具在**同一条消息**里发起三个 `general-purpose` 子代理（并行），**不做任何 git 操作**，不运行 `npm test` / `npm run content:build` / `node scripts/content-check.mjs --all` / `node scripts/privacy-check.mjs` / `npm run pack`。

**子代理 A（`content/lessons/family/f2.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「完全重建」 content/lessons/family/f2.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/收入/具体家庭经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

背景：f2 由 6 节点扩为 10 节点，模块标题「原生家庭与自我成长」：standard 档、模块 aiTier=human。新 n1–n4 来自 Task 5 回填的 4 篇快照；新 n5–n9 承接旧 f2 的 n2–n6；新 n10 承接旧 communication/c5 的 n6「家庭边界：经济尚未独立时的自我边界」（须清掉旧「原文摘录块」式 humanGuide，改写成五段）。

第一步：读取
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/family/f2.yaml
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/communication/c5.yaml   （只取旧 c5-n6 的内容与 aiRole）
逐篇读完 content/sources/family/ 下：f2-父母是否爱自己.md、f2-如何与不爱自己的父母相处.md、f2-精神弑父.md、f2-如何应对父母的情绪反应.md、f2-打压式家庭与情绪化父母.md、f2-原生家庭四种类型的反驳.md、f2-原生家庭烂透了的人如何相处.md、f2-从权责缺失到自我修复.md、f2-原生家庭强弱标签与责任感.md、f2-家庭中的权责对等.md、f2-芒格三种危险心理结构.md、「f2-经济不独立时，如何平衡对与父母的依赖和自我边界的建立.md」

第二步：产出 10 个节点（id、seq、title、aiTier、sourceRefs 严格按下表；content 4–6 条要点；humanGuide 五段；aiRole 四件套；durationMin 10–18）：

| id | seq | title | aiTier | sourceRefs（均在 content/sources/family/ 下） |
|---|---|---|---|---|
| f2-n1 | 1 | 父母是否爱自己：四个观察维度与三个补充视角 | human | f2-父母是否爱自己.md |
| f2-n2 | 2 | 如何与不爱自己的父母相处：调整认知、设立边界与自我滋养 | human | f2-如何与不爱自己的父母相处.md |
| f2-n3 | 3 | 精神弑父：完成心理个体化四步 | human | f2-精神弑父.md |
| f2-n4 | 4 | 如何应对父母的情绪反应：稳情绪、温和坚定、守边界、自我保护 | human | f2-如何应对父母的情绪反应.md |
| f2-n5 | 5 | 打压式家庭与情绪化父母：三明治话术与安全距离 | human | f2-打压式家庭与情绪化父母.md |
| f2-n6 | 6 | 原生家庭四种类型：流行分类的反驳与判断标准 | human | f2-原生家庭四种类型的反驳.md |
| f2-n7 | 7 | 原生家庭的风险机制与自救：余裕、参照物、认知失调 | human | f2-原生家庭烂透了的人如何相处.md；f2-从权责缺失到自我修复.md；f2-原生家庭强弱标签与责任感.md |
| f2-n8 | 8 | 家庭中的权责对等：谁有权、谁担责、谁回馈 | human | f2-家庭中的权责对等.md；f2-从权责缺失到自我修复.md |
| f2-n9 | 9 | 芒格三种危险心理结构：自洽感、局部聪明与身份防御 | human | f2-芒格三种危险心理结构.md |
| f2-n10 | 10 | 家庭边界：经济尚未独立时的自我边界 | human | f2-经济不独立时，如何平衡对与父母的依赖和自我边界的建立.md |

来源映射：n5 ← 旧 f2-n2；n6 ← 旧 f2-n3；n7 ← 旧 f2-n4；n8 ← 旧 f2-n5；n9 ← 旧 f2-n6；n10 ← 旧 c5-n6。旧 f2-n1「双方父母压力」不再属于 f2（已迁到 f4-n6），f2 不再收录。n1–n4 的要点只能来自各自快照。

节点体例（10 个节点全部必须满足）：
- id / seq / title / durationMin(10–18) / content（4–6 条要点）/ humanGuide / aiTier: human / aiRole / sourceRefs。
- humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
- aiRole 必须有 aiDoes ≥2、humanMust ≥2、verify ≥2、prompt（含 {{占位符}} 的中文提示词模板）。
- sourceRefs 只用上表本节点路径，逐条写 content/sources/family/... 完整相对路径。

第三步：题目 / subjectives / tasks / glossary / manual
- 题目：id 从 f2-q1 起连续唯一，全模块 ≥36 道（推荐 40 道左右，覆盖 10 节点），每题含 nodeId、type（single|multiple|boolean）、stem、options、answer、explanation、aiTier: human；boolean 题 options 必须是 ["对","错"]；10 个节点每个 ≥3 道带自己 nodeId 的题，无孤儿题。
- subjectives：f2-s1..f2-s5（≥5 道，字段参考旧 f2.yaml）。
- tasks：f2-t1..f2-t2（≥2 道）。
- glossary：≥8 条（可保留旧 f2 的术语，字段 en/cn/meaning）。
- manual：顶层纯文本，≥8 个以「- 」开头的非空行（12 行左右）：概述从「父母是否爱自己」的观察，到精神弑父与个体化、应对父母情绪、打压式家庭边界、原生家庭风险与自救、权责对等、芒格三种危险心理结构、经济未独立时的自我边界。不得引用旧模块名 c5 或旧 c5-nX。

第四步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/family/f2.yaml standard human
  再用 node 确认：module=f2、10 节点、≥36 题、每节点 ≥3 题、subjectives ≥5、tasks ≥2、glossary ≥8。
最后只回复：修改的文件、节点数/题数、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

**子代理 B（`content/lessons/family/f3.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中修改 content/lessons/family/f3.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/彩礼/房产数字/个人经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

背景：f3「婚恋案例与决策」：standard 档、模块 aiTier=human。本次：① 现有 6 个节点 humanGuide 全为空，全部补五段体例；② n6 合并旧 communication/c5-n5「与父母的沟通：把孝顺拆成价值观与表达方式」的内容并改标题为「与父母沟通：把孝顺拆成价值观与表达方式」（id 保持 f3-n6，题 f3-q31..q36 保持不动）；③ 新增 f3-n7「婚姻的法律与文化底座：东亚 vs 英美的家庭法差异」，挂 ≥3 道新题 f3-q37 起。另外旧 c5-n5 引用的快照已迁到 content/sources/family/f3-实战-关于父母的沟通.md。

第一步：读取
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/family/f3.yaml
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/communication/c5.yaml   （只取旧 c5-n5 的 content/aiRole/sourceRefs）
逐篇读完 f3 涉及的 content/sources/family/ 快照：f3-买房案例.md、f3-彩礼案例-利益结构与方案.md、f3-彩礼案例2.md、f3-彩礼案例3.md、f3-彩礼案例4.md、f3-彩礼混合案例-系统思维视角.md（实际文件名 f3-彩礼混合案例-系统思维角度.md）、f3-彩礼混合案例-解决方案.md、f3-彩礼混合案例-谈判能力差异.md、f3-实战-关于父母的沟通.md、f3-东亚与英美民法典区别.md

第二步：节点（7 个）
- n1–n5：id、title、content、aiTier(human)、sourceRefs、现有题目全部保持不变；只为每个节点写五段 humanGuide（内容依据其 sourceRefs 快照 + 现有 content）。
- f3-n6：title 改为「与父母沟通：把孝顺拆成价值观与表达方式」；content 合并旧 f3-n6 与旧 c5-n5 的要点（4–6 条）；sourceRefs 改为 ["content/sources/family/f3-实战-关于父母的沟通.md", "content/sources/family/f3-彩礼案例4.md"]；aiTier: human；写五段 humanGuide 与 aiRole 四件套；nodeId 为 f3-n6 的旧题 f3-q31..f3-q36 不动。
- f3-n7（新增，seq 7）：title「婚姻的法律与文化底座：东亚 vs 英美的家庭法差异」；aiTier: human；sourceRefs ["content/sources/family/f3-东亚与英美民法典区别.md"]；content 4–6 条要点（来自该快照：东亚与英美在婚姻家庭法律上的差异框架、各自文化底座、对婚恋决策的启示；只写制度与文化差异，不写具体法条数字，不构成法律意见）；写五段 humanGuide 与 aiRole 四件套。

humanGuide 五段模板（n1–n7 全部必须满足；四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
aiRole 必须 aiDoes ≥2、humanMust ≥2、verify ≥2、prompt（含 {{占位符}}）。

第三步：题目
- 保持现有 f3-q1..f3-q36 的 id、nodeId、文字不变（不得重排、不得删除）。
- 新增 f3-q37、f3-q38、f3-q39（≥3 道，可再加 1 道）挂在 f3-n7（nodeId: f3-n7），type 用 single/multiple/boolean 组合，含 explanation、aiTier: human；boolean 题 options 必须是 ["对","错"]；题干必须基于 f3-东亚与英美民法典区别.md 快照。
- 最终 7 个节点每个 ≥3 道带该 nodeId 的题，无孤儿题、题 id 唯一。

第四步：subjectives / tasks / glossary / manual
- subjectives（f3-s1..f3-s5）、tasks（f3-t1..f3-t2）、glossary（8 条以上）保持不动（可微调文字，不改 id）。
- manual 可追加 1 行概述「婚姻的法律与文化底座」，保持至少 8 个以「- 」开头的非空行。

第五步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/family/f3.yaml standard human
  再用 node 校验：7 节点、f3-q1..q36 全在且 nodeId 未变、f3-n7 ≥3 题、每节点 ≥3 题。
最后只回复：修改的文件、节点数/题数、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

**子代理 C（`content/lessons/family/f4.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「完全重建」 content/lessons/family/f4.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式/具体家庭私事；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

背景：f4 原为「个人成长与副业营销」（6 节点），重构后改为「亲密关系与婚后经营」：standard 档、模块 aiTier=human、全新 6 节点。旧 f4 的营销/副业内容已分别迁到 b1、b2。新 n1 来自 Task 5 回填的 f4-婚姻问题.md；n2–n5 承接旧 communication/c5 的 n1–n4 快照（已迁到 content/sources/family/f4-*.md）；n6 承接旧 family/f2-n1「双方父母压力」。

第一步：读取
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/communication/c5.yaml   （旧 c5-n1..n4 的 content/aiRole；subjectives/tasks/glossary 的字段体例）
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/family/f2.yaml   （只取旧 f2-n1「双方父母压力：先结盟，再设外部缓冲」的 content/aiRole）
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/family/f4.yaml   （只看整体字段结构）
逐篇读完 content/sources/family/ 下：f4-婚姻问题.md、f4-婚后关系.md、f4-家庭沟通方法.md、f4-婆媳关系处理.md、f2-如何面对双方父母的压力.md

第二步：产出 6 个节点（id、seq、title、aiTier、sourceRefs 严格按下表；content 4–6 条要点；humanGuide 五段；aiRole 四件套；durationMin 10–18）：

| id | seq | title | aiTier | sourceRefs（均在 content/sources/family/ 下） |
|---|---|---|---|---|
| f4-n1 | 1 | 婚姻问题：四个挑战维度、婚前四项准备与健康婚姻三件事 | human | f4-婚姻问题.md |
| f4-n2 | 2 | 婚后关系的变化：压力溢出与事务协商 | human | f4-婚后关系.md |
| f4-n3 | 3 | 家庭沟通五步循环：共情、沟通、边界、爱的言语、解决问题 | human | f4-家庭沟通方法.md |
| f4-n4 | 4 | 婚后边界三线与家庭例会 | human | f4-婚后关系.md；f4-婆媳关系处理.md |
| f4-n5 | 5 | 婆媳关系：缓冲墙与物理边界 | human | f4-婆媳关系处理.md |
| f4-n6 | 6 | 双方父母压力：先结盟，再设外部缓冲 | human | f2-如何面对双方父母的压力.md |

来源映射：n2 ← 旧 c5-n2；n3 ← 旧 c5-n1；n4 ← 旧 c5-n3；n5 ← 旧 c5-n4；n6 ← 旧 f2-n1。n1 的要点只能来自 f4-婚姻问题.md。

节点体例（6 个节点全部必须满足）：
- id / seq / title / durationMin(10–18) / content（4–6 条要点）/ humanGuide / aiTier: human / aiRole / sourceRefs。
- humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
- aiRole 必须有 aiDoes ≥2、humanMust ≥2、verify ≥2、prompt（含 {{占位符}} 的中文提示词模板）。
- sourceRefs 只用上表本节点路径，逐条写 content/sources/family/... 完整相对路径。

第三步：题目 / subjectives / tasks / glossary / manual
- 题目：id 从 f4-q1 起连续唯一，全模块 ≥36 道（推荐 36–40），每题含 nodeId、type（single|multiple|boolean）、stem、options、answer、explanation、aiTier: human；boolean 题 options 必须是 ["对","错"]；6 个节点每个 ≥3 道带自己 nodeId 的题，无孤儿题。
- subjectives：f4-s1..f4-s5（≥5 道，字段：id/mode/title/scenario/points/reference/aiAssist）。
- tasks：f4-t1..f4-t2（≥2 道）。
- glossary：≥8 条（字段 en/cn/meaning）。
- manual：顶层纯文本，≥8 个以「- 」开头的非空行（12 行左右）：概述婚姻问题的四个挑战维度/婚前四项准备/健康婚姻三件事、婚后关系与事务协商、家庭沟通五步循环、边界三线与家庭例会、婆媳关系与缓冲墙、双方父母压力。不得引旧营销模块内容。
- 顶层键必须齐全：module（必须等于 f4）、manual、nodes、questions、subjectives、tasks、glossary。

第四步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/family/f4.yaml standard human
  再用 node 确认：module=f4、6 节点、≥36 题、每节点 ≥3 题、subjectives ≥5、tasks ≥2、glossary ≥8。
最后只回复：修改的文件、节点数/题数、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

- [ ] **Step 2: 主会话运行 GATE（三个模块）**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/family/f2.yaml standard human && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/family/f3.yaml standard human && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/family/f4.yaml standard human
```

Expected: 三行 `VALID ...`（退出码 0）。

- [ ] **Step 3: 主会话结构回归校验**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { execSync } from 'node:child_process';
const checks = [
  { file: 'content/lessons/family/f2.yaml', nodes: 10, minQ: 36, minSubj: 5, minTasks: 2, minGloss: 8, keepOldQ: false },
  { file: 'content/lessons/family/f3.yaml', nodes: 7, minQ: 39, minSubj: 5, minTasks: 2, minGloss: 8, keepOldQ: true },
  { file: 'content/lessons/family/f4.yaml', nodes: 6, minQ: 36, minSubj: 5, minTasks: 2, minGloss: 8, keepOldQ: false },
];
let bad = 0;
for (const c of checks) {
  const l = yaml.load(fs.readFileSync(c.file, 'utf8'));
  const errs = [];
  if (l.nodes.length !== c.nodes) errs.push('nodes ' + l.nodes.length + ' != ' + c.nodes);
  if (l.questions.length < c.minQ) errs.push('questions ' + l.questions.length + ' < ' + c.minQ);
  if ((l.subjectives || []).length < c.minSubj) errs.push('subjectives ' + (l.subjectives || []).length);
  if ((l.tasks || []).length < c.minTasks) errs.push('tasks ' + (l.tasks || []).length);
  if ((l.glossary || []).length < c.minGloss) errs.push('glossary ' + (l.glossary || []).length);
  const ids = new Set(l.nodes.map((n) => n.id));
  for (const n of l.nodes) {
    const cnt = l.questions.filter((q) => q.nodeId === n.id).length;
    if (cnt < 3) errs.push(n.id + ' questions ' + cnt + '/3');
    const hg = String(n.humanGuide || '');
    const marks = ['**为什么必须由人掌握**：', '**要练到什么程度**', '**常见误区**：', '**自检**：'];
    let pos = -1;
    for (const m of marks) { const i = hg.indexOf(m); if (i <= pos) errs.push(n.id + ' hg order ' + m); pos = i; }
    const seg = hg.slice(hg.indexOf('**要练到什么程度**')).split('**常见误区**')[0];
    if ((seg.match(/^- /gm) || []).length < 3) errs.push(n.id + ' hg bullets <3');
  }
  if (l.questions.some((q) => !ids.has(q.nodeId))) errs.push('orphan nodeId');
  if (new Set(l.questions.map((q) => q.id)).size !== l.questions.length) errs.push('dup qid');
  if (l.module !== c.file.split('/').pop().replace('.yaml', '')) errs.push('module mismatch ' + l.module);
  if (c.keepOldQ) {
    const old = yaml.load(execSync('git show HEAD:' + c.file, { encoding: 'utf8' }));
    const cur = new Map(l.questions.map((q) => [q.id, q.nodeId]));
    for (const q of old.questions) {
      if (!cur.has(q.id)) errs.push('missing old ' + q.id);
      else if (cur.get(q.id) !== q.nodeId) errs.push(q.id + ' nodeId changed');
    }
  }
  if (errs.length) { bad += 1; console.error('FAIL', c.file, errs.join('; ')); } else console.log('OK', c.file, l.nodes.length, l.questions.length);
}
process.exit(bad ? 1 : 0);
"
```

Expected: 三行 `OK ...`（退出码 0）。另核对 f3-n6 的 `sourceRefs` 为新路径（含 `f3-实战-关于父母的沟通.md`，不含 `c5-`）：

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
const l = yaml.load(fs.readFileSync('content/lessons/family/f3.yaml', 'utf8'));
const n6 = l.nodes.find((n) => n.id === 'f3-n6');
console.log(n6.title, JSON.stringify(n6.sourceRefs));
if (n6.sourceRefs.some((r) => r.includes('/c5-'))) process.exit(1);
"
```

Expected: 输出 title 为「与父母沟通：把孝顺拆成价值观与表达方式」，sourceRefs 为 `["content/sources/family/f3-实战-关于父母的沟通.md","content/sources/family/f3-彩礼案例4.md"]`。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node scripts/privacy-check.mjs --all && git status --short && git diff --stat
```

Expected: privacy-check 通过；`git status --short` 仅显示 ` M content/lessons/family/f2.yaml`、` M content/lessons/family/f3.yaml`、` M content/lessons/family/f4.yaml`。

- [ ] **Step 4: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/lessons/family/f2.yaml content/lessons/family/f3.yaml content/lessons/family/f4.yaml && git commit -m "feat(content): 重建 f2 原生家庭与自我成长、f4 亲密关系与婚后经营并升级 f3 法律底座"
```

---

### Task 11: 重写 curriculum.yaml、删除 c4/c5 lesson、重建 sources 索引

**Files:**
- Modify: `content/curriculum.yaml`
- Delete: `content/lessons/communication/c4.yaml`
- Delete: `content/lessons/communication/c5.yaml`
- Modify: `content/sources/INDEX.md`

**Interfaces:**
- Consumes: Task 5 回填的 14 篇、Task 6 归位后的 26 篇移动与 `f4-核心能力清单.md` 删除、Task 7–10 重写/新建的 l3/c3/i1/i4/f2/f3/f4/b1/b2/b3 lesson、Task 3 更新后的 `scripts/content-check.mjs`（`--module` 走 `checkModule(..., enforceQuota: true)`，含 `checkHumanGuide` 与每节点 ≥3 题硬门）与 `schemas/curriculum.schema.json`（7 课题、`business` enum）
- Produces: `content/curriculum.yaml`（`version: "2026-12-17"`，7 课题 / 24 模块 / 170 节点元数据，含各模块最终 `sourceRefs`）；`content/lessons/` 下恰为 24 个 lesson（c4/c5 已删）；`content/sources/INDEX.md`（7 课题 × 24 模块，列出 169 份快照）

- [ ] **Step 1: 删除旧 c4/c5 lesson**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git rm content/lessons/communication/c4.yaml content/lessons/communication/c5.yaml
```

Expected: 两行 `rm 'content/lessons/communication/c4.yaml'`、`rm 'content/lessons/communication/c5.yaml'`。

- [ ] **Step 2: 全量重写 `content/curriculum.yaml`**

用 Write 覆盖 `content/curriculum.yaml`，内容逐字如下（7 课题顺序：communication / leadership / metacognition / career / investing / family / business；所有模块 `passScore: 80`、`quizDrawSize: 10`、`contentStatus: full`）：

```yaml
version: "2026-12-17"
subjects:
  - id: communication
    title: 职场沟通与谈判
    modules:
      - id: c1
        seq: 1
        title: 沟通基本功与识人
        code: C1
        desc: 加分句/减分句/暂停话术、识人四型与沟通改善优先级
        depth: deep
        aiTier: collaborate
        weight: 1.5
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/communication/c1-加分句减分句暂停话术.md
          - content/sources/communication/c1-识人能力.md
          - content/sources/communication/c1-遇到什么人说什么话.md
          - content/sources/communication/c1-沟通能力.md
          - content/sources/communication/c1-当前问题.md
          - content/sources/communication/c1-整体改善技巧.md
          - content/sources/communication/c1-优先级最高的问题.md
      - id: c2
        seq: 2
        title: 影响力·情商·说服
        code: C2
        desc: 影响与说服、非暴力沟通、同理心、情商与 Small talk
        depth: deep
        aiTier: human
        weight: 1.5
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/communication/c2-影响与说服沟通.md
          - content/sources/communication/c2-非暴力沟通.md
          - content/sources/communication/c2-同理心与情感智能.md
          - content/sources/communication/c2-情商提高指南.md
          - content/sources/communication/c2-Small talk.md
          - content/sources/communication/c2-影响力与说服.md
      - id: c3
        seq: 3
        title: 谈判与博弈
        code: C3
        desc: 高级沟通与谈判、合作谈判、薪资谈判、类型化谈判、谈判刻意练习
        depth: deep
        aiTier: human
        weight: 1.5
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/communication/c3-高级沟通与谈判.md
          - content/sources/communication/c3-合作谈判.md
          - content/sources/communication/c3-薪资谈判.md
          - content/sources/communication/c3-克服低自尊.md
          - content/sources/communication/c3-INTJ如何成为谈判专家.md
          - content/sources/communication/c3-ENFP在谈判中更好地驾驭情绪.md
          - content/sources/communication/c3-ENFP如何成为谈判专家.md
          - content/sources/communication/c3-具体能力.md
          - content/sources/communication/c3-包含内容.md
          - content/sources/communication/c3-短期内需要提升.md
          - content/sources/communication/c3-补充技能.md
          - content/sources/communication/c3-练习.md
          - content/sources/communication/c3-如何锻炼.md
  - id: leadership
    title: 领导力与管理
    modules:
      - id: l1
        seq: 1
        title: 领导力基本功
        code: L1
        desc: 领导与协作、能力要求、通用能力、锻炼方法
        depth: deep
        aiTier: human
        weight: 1.5
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/leadership/l1-领导与协作.md
          - content/sources/leadership/l1-能力要求.md
          - content/sources/leadership/l1-通用能力.md
          - content/sources/leadership/l1-锻炼方法.md
          - content/sources/leadership/l1-领导力及锻炼方式.md
      - id: l2
        seq: 2
        title: 团队冲突与激励
        code: L2
        desc: 协作、冲突管理、如何冲突管理、激励技巧
        depth: standard
        aiTier: human
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/leadership/l2-协作.md
          - content/sources/leadership/l2-冲突管理.md
          - content/sources/leadership/l2-如何冲突管理.md
          - content/sources/leadership/l2-激励技巧.md
      - id: l3
        seq: 3
        title: 向上管理与职场协作
        code: L3
        desc: 向上管理与汇报、向下沟通、横向协作、面对沟通能力差的人、向老板/高管进阶、层级差异与复盘检查表
        depth: deep
        aiTier: collaborate
        weight: 1.5
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/leadership/l3-向上管理与权谋.md
          - content/sources/leadership/l3-领导的真正难处.md
          - content/sources/leadership/l3-如何向老板进阶.md
          - content/sources/leadership/l3-如何向高管进阶.md
          - content/sources/leadership/l3-不同领导层级的区别.md
          - content/sources/leadership/l3-向上沟通.md
          - content/sources/leadership/l3-向下沟通.md
          - content/sources/leadership/l3-横向协作沟通.md
          - content/sources/leadership/l3-面对沟通能力差的人怎么办.md
          - content/sources/communication/c2-影响力与说服.md
  - id: metacognition
    title: 元认知与学习方法
    modules:
      - id: m1
        seq: 1
        title: 学习·练习·多角色切换
        code: M1
        desc: 学习与适应、如何练习（含联网版）、练习顺序、多角色动态切换
        depth: standard
        aiTier: human
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/metacognition/m1-学习与适应.md
          - content/sources/metacognition/m1-如何练习.md
          - content/sources/metacognition/m1-如何练习-联网版.md
          - content/sources/metacognition/m1-练习顺序.md
          - content/sources/metacognition/m1-多角色动态切换.md
      - id: m2
        seq: 2
        title: 系统思维与复杂决策
        code: M2
        desc: 战略蓝图/系统思维、INTJ 战略实例、思维与认知、复杂决策、创意、信息过载、批判性思维清单
        depth: standard
        aiTier: human
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/metacognition/m2-构建更复杂、更精妙的战略蓝图和系统性解决方案.md
          - content/sources/metacognition/m2-用 INTJ 战略蓝图框架解决「Java 新人成长」实例.md
          - content/sources/metacognition/m2-思维和认知.md
          - content/sources/metacognition/m2-核心能力刻意训练清单：批判性思维、表达、自驱学习.md
      - id: m3
        seq: 3
        title: AI 时代核心能力
        code: M3
        desc: AI 应用指南、AI 工具通用能力、数据解读、专业发展路线图、能力金字塔
        depth: standard
        aiTier: collaborate
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/metacognition/m3-AI应用指南.md
          - content/sources/metacognition/m3-AI工具使用.md
          - content/sources/metacognition/m3-通用能力.md
          - content/sources/metacognition/m3-数据解读与AI工具使用.md
          - content/sources/metacognition/m3-专业发展的升级原则与实践路线图.md
  - id: career
    title: 职业规划与求职
    modules:
      - id: j1
        seq: 1
        title: 简历与 JD 匹配
        code: J1
        desc: 简历模版、Top5 岗位匹配、收集 JD 并写简历的流程、示例与参考文献
        depth: deep
        aiTier: collaborate
        weight: 1.5
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/career/j1-简历模版.md
          - content/sources/career/j1-针对性简历-Top5岗位匹配.md
          - content/sources/career/j1-收集岗位JD并根据JD写简历的流程.md
          - content/sources/career/j1-示例.md
          - content/sources/career/j1-参考文献.md
          - content/sources/career/j1-最终市场分析报告.md
      - id: j2
        seq: 2
        title: 市场分析与岗位选择
        code: J2
        desc: 城市市场分析报告、职业规划综合分析报告
        depth: standard
        aiTier: collaborate
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/career/j1-最终市场分析报告.md
          - content/sources/career/j2-选择排序.md
      - id: j3
        seq: 3
        title: 面试题库与实战
        code: J3
        desc: 各业务域掌握深度、分域面试题、渠道路由、Money 处理、故障与线上事故、AI 面试题
        depth: deep
        aiTier: human
        weight: 1.5
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/career/j3-各业务域掌握深度.md
          - content/sources/career/j3-结算域面试题.md
          - content/sources/career/j3-资金产品域面试题.md
          - content/sources/career/j3-会员卡资产域面试题.md
          - content/sources/career/j3-收银支付域面试题.md
          - content/sources/career/j3-收单域面试题.md
          - content/sources/career/j3-其他域面试题.md
          - content/sources/career/j3-渠道路由面试题全集（难度排序版）.md
          - content/sources/career/j3-Money处理.md
          - content/sources/career/j3-关于故障、bug、线上事故和开发问题的面试题.md
          - content/sources/career/j3-AI相关面试题.md
      - id: j4
        seq: 4
        title: 能力评估与学习安排
        code: J4
        desc: 四级评估法、目标掌握深度、做题安排、选择排序、核心安排
        depth: standard
        aiTier: human
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/career/j4-如何评估自己懂没懂-四级评估法.md
          - content/sources/career/j4-目标掌握深度.md
          - content/sources/career/j3-各业务域掌握深度.md
          - content/sources/career/j4-做题安排.md
          - content/sources/career/j2-选择排序.md
          - content/sources/career/j4-核心安排.md
  - id: investing
    title: 投资理财
    modules:
      - id: i1
        seq: 1
        title: 投资体系与自我认知
        code: I1
        desc: 投资觉醒之路、计划路线、投资分布、年度复盘、双轨制账务风险
        depth: deep
        aiTier: human
        weight: 1.5
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/investing/i1-投资觉醒之路.md
          - content/sources/investing/i1-计划路线.md
          - content/sources/investing/i1-2.1-投资现状与资产配置分析.md
          - content/sources/investing/i1-2.2-交易系统夏普率四步法.md
          - content/sources/investing/i1-2.3-自我认知与适合度评估.md
          - content/sources/investing/i1-3.1-中线波段与投资宪法.md
          - content/sources/investing/i1-3.2-量化系统与期权增强.md
          - content/sources/investing/i1-4.1-A股战场与十条铁律.md
          - content/sources/investing/i1-今年投资复盘.md
          - content/sources/investing/i1-投资分布.md
          - content/sources/investing/i1-双轨制账务风险.md
      - id: i2
        seq: 2
        title: 期权与可转债
        code: I2
        desc: 现金担保卖出看跌期权、备兑开仓策略、可转债「双低」轮动
        depth: standard
        aiTier: collaborate
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/investing/i2-可转债双低轮动.md
          - content/sources/investing/i2-美股长期策略.md
          - content/sources/investing/i2-现金担保卖出看跌期权.md
          - content/sources/investing/i2-备兑开仓策略.md
      - id: i3
        seq: 3
        title: 美股与全球配置
        code: I3
        desc: 美股长期策略、中短线波段、趋势交易应用、全球资产配置、博弈视角
        depth: standard
        aiTier: collaborate
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/investing/i3-全球资产配置.md
          - content/sources/investing/i3-动量效应失效场景.md
          - content/sources/investing/i3-博弈视角.md
          - content/sources/investing/i3-美股中短线波段.md
          - content/sources/investing/i3-趋势交易应用.md
          - content/sources/investing/i3-趋势交易难点与练习.md
          - content/sources/investing/i2-美股长期策略.md
      - id: i4
        seq: 4
        title: 量化投研与策略工程
        code: I4
        desc: 股票与情绪面数据、A 股策略族、多因子研究、交易系统审计、研究边界与能力圈
        depth: standard
        aiTier: collaborate
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/investing/corpus-股票数据解读.md
          - content/sources/investing/corpus-中期量化研究工程附录.md
          - content/sources/investing/corpus-情绪面数据采集.md
          - content/sources/investing/corpus-A股情绪博弈与交易系统.md
          - content/sources/investing/corpus-A股中短线波段趋势.md
          - content/sources/investing/corpus-A股月内交易策略.md
          - content/sources/investing/corpus-A股主升浪S0规则.md
          - content/sources/investing/corpus-A股投资策略实战.md
          - content/sources/investing/i4-三维量化指标方案.md
          - content/sources/investing/i4-动量效应与BOLL均值回归.md
          - content/sources/investing/i4-基本面过滤与布林带均值回归.md
          - content/sources/investing/i4-美股波段具体策略.md
          - content/sources/investing/i4-银行股与BOLL策略.md
          - content/sources/investing/corpus-多因子文献综述.md
          - content/sources/investing/corpus-多因子预注册研究计划.md
          - content/sources/investing/corpus-交易系统研究审计.md
          - content/sources/investing/corpus-中期量化研究文档集.md
  - id: family
    title: 家庭与亲密关系
    modules:
      - id: f1
        seq: 1
        title: 家庭管理与沟通
        code: F1
        desc: 家庭行为负面清单、家庭使用说明书、情绪铃铛、话语重构、大家庭关系、孝顺
        depth: deep
        aiTier: human
        weight: 1.5
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/family/f1-和大家庭的关系.md
          - content/sources/family/f1-孝顺的定义权.md
          - content/sources/family/f1-家庭使用说明书.md
          - content/sources/family/f1-家庭行为负面清单.md
          - content/sources/family/f1-尊重父母的意愿.md
          - content/sources/family/f1-幸福为何相似不幸为何各异.md
          - content/sources/family/f1-情绪铃铛.md
          - content/sources/family/f1-英文重构方式.md
          - content/sources/family/f1-话语重构.md
      - id: f2
        seq: 2
        title: 原生家庭与自我成长
        code: F2
        desc: 父母是否爱自己、精神弑父、应对父母情绪、打压式家庭、原生家庭风险与自救、权责对等、家庭边界
        depth: standard
        aiTier: human
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/family/f2-从权责缺失到自我修复.md
          - content/sources/family/f2-原生家庭四种类型的反驳.md
          - content/sources/family/f2-原生家庭强弱标签与责任感.md
          - content/sources/family/f2-原生家庭烂透了的人如何相处.md
          - content/sources/family/f2-家庭中的权责对等.md
          - content/sources/family/f2-打压式家庭与情绪化父母.md
          - content/sources/family/f2-芒格三种危险心理结构.md
          - content/sources/family/f2-经济不独立时，如何平衡对与父母的依赖和自我边界的建立.md
          - content/sources/family/f2-父母是否爱自己.md
          - content/sources/family/f2-如何与不爱自己的父母相处.md
          - content/sources/family/f2-精神弑父.md
          - content/sources/family/f2-如何应对父母的情绪反应.md
      - id: f3
        seq: 3
        title: 婚恋案例与决策
        code: F3
        desc: 彩礼谈判多版本案例、买房案例、与父母沟通、婚姻的法律与文化底座
        depth: standard
        aiTier: human
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/family/f3-买房案例.md
          - content/sources/family/f3-彩礼案例-利益结构与方案.md
          - content/sources/family/f3-彩礼案例2.md
          - content/sources/family/f3-彩礼案例3.md
          - content/sources/family/f3-彩礼案例4.md
          - content/sources/family/f3-彩礼混合案例-系统思维角度.md
          - content/sources/family/f3-彩礼混合案例-解决方案.md
          - content/sources/family/f3-彩礼混合案例-谈判能力差异.md
          - content/sources/family/f3-实战-关于父母的沟通.md
          - content/sources/family/f3-东亚与英美民法典区别.md
      - id: f4
        seq: 4
        title: 亲密关系与婚后经营
        code: F4
        desc: 婚姻问题与婚前准备、婚后关系变化、家庭沟通五步循环、边界三线与家庭例会、婆媳关系、双方父母压力
        depth: standard
        aiTier: human
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/family/f4-婚姻问题.md
          - content/sources/family/f4-婚后关系.md
          - content/sources/family/f4-家庭沟通方法.md
          - content/sources/family/f4-婆媳关系处理.md
          - content/sources/family/f2-如何面对双方父母的压力.md
  - id: business
    title: 副业与商业化
    modules:
      - id: b1
        seq: 1
        title: 副业选择与变现路径
        code: B1
        desc: 副业选择、信息差与暴利、量化副业与内容副业的最小闭环
        depth: standard
        aiTier: collaborate
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/business/b1-副业选择.md
          - content/sources/business/b1-暴利与坑人.md
          - content/sources/business/b1-暴利类型选择.md
          - content/sources/business/b1-量化副业.md
          - content/sources/business/b1-理财副业.md
      - id: b2
        seq: 2
        title: 营销与内容增长
        code: B2
        desc: 营销技能栈、营销文优化 SOP、诊断报告、分发/选品/获客、营销×代码×投资
        depth: standard
        aiTier: delegate
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/business/b2-营销技能.md
          - content/sources/business/b2-营销文优化SOP.md
          - content/sources/business/b2-SOP-1.2.md
          - content/sources/business/b2-诊断报告模版.md
          - content/sources/business/b2-分发选品获客.md
          - content/sources/business/b2-营销代码投资.md
          - content/sources/metacognition/m2-核心能力刻意训练清单：批判性思维、表达、自驱学习.md
      - id: b3
        seq: 3
        title: 销售与创业路径
        code: B3
        desc: 销售五项沟通能力、销售硬实力与岗位选型、教培销售进阶、教育行业角色匹配、创业潜质与路径
        depth: standard
        aiTier: human
        weight: 1
        passScore: 80
        quizDrawSize: 10
        contentStatus: full
        sourceRefs:
          - content/sources/business/b3-和销售的关系.md
          - content/sources/business/b3-如何向教培销售进阶.md
          - content/sources/business/b3-未来路径选择.md
```

- [ ] **Step 3: 重写 `content/sources/INDEX.md`**

结构硬约束（随后 Step 4 的校验脚本逐条检查）：
- `^## 课题` 恰好 7 行，逐字为：`## 课题一：communication 职场沟通与谈判`、`## 课题二：leadership 领导力与管理`、`## 课题三：metacognition 元认知与学习方法`、`## 课题四：career 职业规划与求职`、`## 课题五：investing 投资理财`、`## 课题六：family 家庭与亲密关系`、`## 课题七：business 副业与商业化`。
- `^### ` 恰好 24 行（只有模块标题用 `### `；其余说明小节一律用 `##` 或 `####`），逐字为 `### <mid> <title>（<depth> / <aiTier>）`，title/depth/aiTier 取自 Step 2 的 curriculum：
  `### c1 沟通基本功与识人（deep / collaborate）`、`### c2 影响力·情商·说服（deep / human）`、`### c3 谈判与博弈（deep / human）`、`### l1 领导力基本功（deep / human）`、`### l2 团队冲突与激励（standard / human）`、`### l3 向上管理与职场协作（deep / collaborate）`、`### m1 学习·练习·多角色切换（standard / human）`、`### m2 系统思维与复杂决策（standard / human）`、`### m3 AI 时代核心能力（standard / collaborate）`、`### j1 简历与 JD 匹配（deep / collaborate）`、`### j2 市场分析与岗位选择（standard / collaborate）`、`### j3 面试题库与实战（deep / human）`、`### j4 能力评估与学习安排（standard / human）`、`### i1 投资体系与自我认知（deep / human）`、`### i2 期权与可转债（standard / collaborate）`、`### i3 美股与全球配置（standard / collaborate）`、`### i4 量化投研与策略工程（standard / collaborate）`、`### f1 家庭管理与沟通（deep / human）`、`### f2 原生家庭与自我成长（standard / human）`、`### f3 婚恋案例与决策（standard / human）`、`### f4 亲密关系与婚后经营（standard / human）`、`### b1 副业选择与变现路径（standard / collaborate）`、`### b2 营销与内容增长（standard / delegate）`、`### b3 销售与创业路径（standard / human）`。
- 每个 `### ` 节按 curriculum 该模块 `sourceRefs` 的顺序逐条列出对应文件（共享快照在被引用的每个模块下各列一次；总条目 175 行 = 174 条 sourceRefs + 1 条 i0），行格式统一为：
  `- <语雀标题> — [<slug>](https://aliyuque.antfin.com/lyf01553433/<kh7y6h 或 nqgtvw>/<slug>) — \`content/sources/<subject>/<file>.md\` — <字数> 字（<状态>）`
  其中 字数 = 该文件全文 `replace(/\s+/g, '').length`（用 node 现算）。旧文件（Task 5 之前已存在）的语雀标题与链接取 `git show HEAD:content/sources/INDEX.md` 中对应旧文件那条登记（例如 `加分句、减分句与暂停话术 — [lhuauvr4y28ccue9](https://aliyuque.antfin.com/lyf01553433/kh7y6h/lhuauvr4y28ccue9)`）；旧 INDEX 未登记 slug 的（如「三维量化交易指标方案」目录文档）写 `— 目录文档（slug 含连续长数字，按隐私规则不登记）`。
- 14 篇新增回填（书一 `kh7y6h`）逐条登记，状态写 `（新增回填）`：

| 文件（`content/sources/` 下） | slug | 语雀标题 |
| --- | --- | --- |
| `communication/c3-具体能力.md` | `cu9u1gyk6xya8l8w` | 具体能力 |
| `communication/c3-包含内容.md` | `av4eq7yhgazwh93c` | 包含内容 |
| `communication/c3-短期内需要提升.md` | `pun8nyc5gneferi1` | 短期内需要提升 |
| `communication/c3-补充技能.md` | `nkexkg23tq4wb689` | 补充技能 |
| `communication/c3-练习.md` | `qt8tenmlqal1a1t9` | 练习 |
| `communication/c3-如何锻炼.md` | `agtvp9g4r6ggp6x3` | 如何锻炼 |
| `business/b3-如何向教培销售进阶.md` | `kuihl83zy3h9tzn8` | 如何向教培销售进阶 |
| `business/b3-未来路径选择.md` | `dbu2ze02murpbzqz` | 未来路径选择 |
| `family/f2-精神弑父.md` | `ib6btll9kqgr2a8p` | 精神弑父 |
| `family/f2-如何应对父母的情绪反应.md` | `bfqxo8gwstoq429u` | 如何应对父母的情绪反应 |
| `family/f2-父母是否爱自己.md` | `hclfgd5vl60vse2u` | 父母是否爱自己 |
| `family/f2-如何与不爱自己的父母相处.md` | `khgliv28q5bws7dg` | 如何与不爱自己的父母相处 |
| `family/f3-东亚与英美民法典区别.md` | `rgchzq93va3eaoh7` | 东亚与英美民法典区别 |
| `family/f4-婚姻问题.md` | `hlnxwrlz8ugelptn` | 婚姻问题 |

- 9 篇占位快照状态写 `（占位 / 原文为空）`：`content/sources/communication/c1-沟通能力.md`、`content/sources/communication/c2-影响与说服沟通.md`、`content/sources/communication/c2-同理心与情感智能.md`、`content/sources/communication/c2-情商提高指南.md`、`content/sources/leadership/l1-领导与协作.md`、`content/sources/leadership/l2-冲突管理.md`、`content/sources/leadership/l2-激励技巧.md`、`content/sources/leadership/l3-向下沟通.md`、`content/sources/leadership/l3-横向协作沟通.md`。其余快照状态写 `（已快照）`。
- 在 `### m2 系统思维与复杂决策（standard / human）` 的 4 条快照之后加一行（无 `.md` 路径）来注明 `m2-n6` 为「综合框架，无单篇原文」；在 `### m3 AI 时代核心能力（standard / collaborate）` 的 5 条快照之后加一行注明 `m3-n6` 为「综合框架，无单篇原文」。
- 在课题五的 `### i4 量化投研与策略工程（standard / collaborate）` 节之后追加一小节：

```markdown
#### 目录凭证（不入任何模块 sourceRefs）

- 投资理财总目录 — 目录文档（slug 含连续长数字，按隐私规则不登记） — `content/sources/investing/i0-投资理财总目录.md` — <字数> 字（目录凭证）
```

- 文首说明块逐字如下：

```markdown
# 语雀来源索引（教 7 课题 × 24 模块）

- 最近更新：2026-12-17
- 索引口径：以 `content/curriculum.yaml` 的 7 课题 × 24 模块与各 lesson 的 `sourceRefs` 为骨架，逐条列出全部 169 份快照：语雀标题、直达链接、仓库相对路径、去空白字数与状态。
- 状态标签：已快照 / 新增回填 / 占位 / 原文为空 / 综合框架无单篇原文 / 目录凭证。
- 共享快照在多个引用模块下重复列出；投资复盘的子文档 slug 为纯数字，按隐私扫描规则（连续 6 位以上数字）不登记，链接从父文档目录进入。
- 去重：`content/sources/family/f4-核心能力清单.md` 已删除，引用改指 `content/sources/metacognition/m2-核心能力刻意训练清单：批判性思维、表达、自驱学习.md`。
- 迁移：旧 c4 → l3；旧 c5 拆入 f2（家庭边界）、f3（与父母的沟通）、f4（婚后 / 婆媳 / 家庭沟通）；旧 f4 的副业与营销、旧 i4 的副业快照归入 b1 / b2 / b3；i3 的 5 篇量化快照归入 i4（i4 共 17 篇）。
```

- 文首说明块之后加一个 `## 归位与去重记录` 小节，逐条列出 Task 6 的 26 条旧路径→新路径与 1 条删除；**旧路径只写相对 `content/sources/` 的短路径（如 `communication/c4-向上沟通.md` → `leadership/l3-向上沟通.md`），不要带 `content/sources/` 前缀**，以免被当作失效快照路径；同样不要给旧路径加反引号包裹的完整路径。

- [ ] **Step 4: 校验（生成物 + 10 个重组模块 + 隐私 + INDEX 一致性）**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && npm run content:build && for m in l3 c3 i1 i4 f2 f3 f4 b1 b2 b3; do node scripts/content-check.mjs --module "$m" || exit 1; done && node scripts/privacy-check.mjs --all
```

Expected: `content:build` 成功（24 模块生成物写入 `public/content/growth/`）；10 行 `content-check ok (module <mid>, checked=1, full=1)`；privacy-check 通过。**此时不要运行 `node scripts/content-check.mjs --all` / `npm test` / `npm run pack`**——其余 13 个模块的 humanGuide 还没补齐（Task 12–16）。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
const text = fs.readFileSync('content/sources/INDEX.md', 'utf8');
const cur = yaml.load(fs.readFileSync('content/curriculum.yaml', 'utf8'));
const mods = cur.subjects.flatMap((s) => s.modules.map((m) => ({ ...m, subjectId: s.id })));
const refs = new Set(mods.flatMap((m) => m.sourceRefs));
const listed = new Set([...text.matchAll(/\`(content\\/sources\\/[^\`]+\\.md)\`/g)].map((m) => m[1]));
const disk = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.isDirectory()) walk(d + '/' + e.name);
    else if (e.name.endsWith('.md') && e.name !== 'INDEX.md') disk.push(d + '/' + e.name);
  }
})('content/sources');
const errs = [];
if ((text.match(/^## 课题/gm) || []).length !== 7) errs.push('课题 header count != 7');
if ((text.match(/^### /gm) || []).length !== 24) errs.push('module header count != 24');
for (const p of listed) if (!fs.existsSync(p)) errs.push('missing file ' + p);
for (const p of disk) if (!listed.has(p)) errs.push('not listed in INDEX ' + p);
for (const m of mods) for (const r of m.sourceRefs) if (!listed.has(r)) errs.push(m.id + ' ref not listed ' + r);
for (const s of cur.subjects) {
  if (!text.includes('：' + s.id + ' ' + s.title)) errs.push('subject heading missing ' + s.id);
  for (const mod of s.modules) {
    if (!text.includes('### ' + mod.id + ' ' + mod.title + '（' + mod.depth + ' / ' + mod.aiTier + '）')) errs.push('module heading missing ' + mod.id);
  }
}
const unref = disk.filter((p) => !refs.has(p));
if (JSON.stringify(unref) !== JSON.stringify(['content/sources/investing/i0-投资理财总目录.md'])) errs.push('unreferenced != [i0] ' + JSON.stringify(unref));
if (listed.size !== 169) errs.push('listed files ' + listed.size + ' != 169');
const lines = text.split('\n');
const placeholders = ['content/sources/communication/c1-沟通能力.md','content/sources/communication/c2-影响与说服沟通.md','content/sources/communication/c2-同理心与情感智能.md','content/sources/communication/c2-情商提高指南.md','content/sources/leadership/l1-领导与协作.md','content/sources/leadership/l2-冲突管理.md','content/sources/leadership/l2-激励技巧.md','content/sources/leadership/l3-向下沟通.md','content/sources/leadership/l3-横向协作沟通.md'];
for (const p of placeholders) if (!lines.some((l) => l.includes('\`' + p + '\`') && l.includes('占位 / 原文为空'))) errs.push('placeholder tag missing ' + p);
if (!lines.some((l) => l.includes('\`content/sources/investing/i0-投资理财总目录.md\`') && l.includes('目录凭证'))) errs.push('i0 目录凭证 missing');
const newRefs = mods.flatMap((m) => m.sourceRefs).filter((r) => /(c3-(具体能力|包含内容|短期内需要提升|补充技能|练习|如何锻炼)|b3-(如何向教培销售进阶|未来路径选择)|f2-(精神弑父|如何应对父母的情绪反应|父母是否爱自己|如何与不爱自己的父母相处)|f3-东亚与英美民法典区别|f4-婚姻问题)\.md$/.test(r));
for (const r of newRefs) if (!lines.some((l) => l.includes('\`' + r + '\`') && l.includes('新增回填'))) errs.push('新增回填 tag missing ' + r);
const slugs = ['cu9u1gyk6xya8l8w','av4eq7yhgazwh93c','pun8nyc5gneferi1','nkexkg23tq4wb689','qt8tenmlqal1a1t9','agtvp9g4r6ggp6x3','kuihl83zy3h9tzn8','dbu2ze02murpbzqz','ib6btll9kqgr2a8p','bfqxo8gwstoq429u','hclfgd5vl60vse2u','khgliv28q5bws7dg','rgchzq93va3eaoh7','hlnxwrlz8ugelptn'];
for (const s of slugs) if (!text.includes(s)) errs.push('new slug missing ' + s);
const entryLines = lines.filter((l) => l.startsWith('- ') && /\`content\\/sources\\/.+\\.md\`/.test(l));
for (const l of entryLines) if (!/\\d+ 字（.+）$/.test(l)) errs.push('entry format ' + l.slice(0, 60));
console.log('entries', entryLines.length);
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log('INDEX OK', listed.size, 'files /', mods.length, 'modules /', cur.subjects.length, 'subjects');
"
```

Expected: `entries 175` 与 `INDEX OK 169 files / 24 modules / 7 subjects`（退出码 0）。

- [ ] **Step 5: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/curriculum.yaml content/sources/INDEX.md && git status --short && git commit -m "feat(content): 重写课程体系为 7 课题 24 模块 170 节点"
```

Expected: `git status --short` 只有 staged 的 `D content/lessons/communication/c4.yaml`、`D content/lessons/communication/c5.yaml`、`M content/curriculum.yaml`、`M content/sources/INDEX.md`（`public/content/`、`content-pack.json` 均为 gitignore）；commit 成功。

---

### Task 12: c2 / l1 / l2 补齐 humanGuide 五段（三个并行子代理）

**Files:**
- Modify: `content/lessons/communication/c2.yaml`（仅补 c2-n3 / c2-n4 / c2-n6 / c2-n7 的 `humanGuide`；c2-n1 / n2 / n5 / n8 的旧 `humanGuide` 保持原样）
- Modify: `content/lessons/leadership/l1.yaml`（8 节点 `humanGuide` 全空，全部补五段）
- Modify: `content/lessons/leadership/l2.yaml`（6 节点 `humanGuide` 全空，全部补五段）

**Interfaces:**
- Consumes: 三个 lesson 既有 `nodes[].content / aiRole / sourceRefs / aiTier` 与既有题目（c2 48 题、l1 48 题、l2 36 题）；Task 3 `checkHumanGuide`（四标记按序、相邻标记间与末段正文非空）
- Produces: c2 8/8、l1 8/8、l2 6/6 节点 `humanGuide` 通过 `checkHumanGuide`；三文件其余字段与题目零变更

**并行执行约定（三个子代理同时派发，`subagent_type=general-purpose`）**：每个子代理只允许改自己那一个 lesson YAML；不做任何 git 写操作；不改其他文件；不运行 `npm test`、`npm run content:build`、`node scripts/content-check.mjs --all`、`node scripts/privacy-check.mjs`、`npm run pack`；只运行自己模块的 GATE 与 node 结构自查。隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现 阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

- [ ] **Step 1: 并行派发 3 个子代理（c2、l1、l2）**

**子代理 A（`content/lessons/communication/c2.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「只补 humanGuide」content/lessons/communication/c2.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：c2 共 8 节点、48 题，模块 aiTier=human（8 个节点全部 aiTier: human）；其中 c2-n1、c2-n2、c2-n5、c2-n8 已有完整旧体例 humanGuide（含四标记，不要改，必须与 git HEAD 完全一致）；c2-n3、c2-n4、c2-n6、c2-n7 的 humanGuide 为空，需要补五段。
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；questions（48 题原样不动）；subjectives（6）、tasks（3）、glossary（9）、manual、module。

第一步：读取
  content/lessons/communication/c2.yaml（先看 n1/n2/n5/n8 已有 humanGuide 的口吻与体例）
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && git show HEAD:content/lessons/communication/c2.yaml （确认 n1/n2/n5/n8 的 humanGuide 原文）
逐篇读 n3/n4/n6/n7 的 sourceRefs 指向的快照：
  content/sources/communication/c2-非暴力沟通.md
  content/sources/communication/c2-同理心与情感智能.md
  content/sources/communication/c2-情商提高指南.md
  content/sources/communication/c2-Small talk.md

第二步：只为下面 4 个节点写 humanGuide（其余 4 个节点一个字都不要动）：

| 节点 | title | sourceRefs（均在 content/sources/communication/ 下） |
|---|---|---|
| c2-n3 | 非暴力沟通四步：观察、感受、需要、请求 | c2-非暴力沟通.md |
| c2-n4 | 把评判翻译成需要：感受词汇与课题分离 | c2-非暴力沟通.md；c2-同理心与情感智能.md |
| c2-n6 | 情绪调节与自我关怀：先处理状态，再处理内容 | c2-非暴力沟通.md；c2-情商提高指南.md |
| c2-n7 | Small talk：安全话题、三段结构与建立连接 | c2-Small talk.md |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体步骤/词汇/场景，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/communication/c2.yaml deep human
  再用 node 确认：8 节点、48 题、每节点 ≥3 题；n3/n4/n6/n7 五段四标记按序且 bullets≥3；n1/n2/n5/n8 的 humanGuide 与 git HEAD 完全一致；题目 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

**子代理 B（`content/lessons/leadership/l1.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「只补 humanGuide」content/lessons/leadership/l1.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：l1 共 8 节点、48 题，模块 aiTier=human（8 个节点全部 aiTier: human），8 个节点的 humanGuide 全部为空，需要为全部 8 个节点补五段。
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；questions（48 题原样不动）；subjectives（6）、tasks（3）、glossary（9）、manual、module。

第一步：读取
  content/lessons/leadership/l1.yaml
逐篇读 content/sources/leadership/ 下：l1-领导与协作.md、l1-能力要求.md、l1-通用能力.md、l1-锻炼方法.md、l1-领导力及锻炼方式.md

第二步：为全部 8 个节点写 humanGuide（五段）：

| 节点 | title | sourceRefs（均在 content/sources/leadership/ 下） |
|---|---|---|
| l1-n1 | 从协作到带队：领导角色的本质差别 | l1-能力要求.md；l1-领导与协作.md |
| l1-n2 | 协作地基：横向对齐、接口与互利 | l1-能力要求.md |
| l1-n3 | 通用能力七模块：领导与协作的共享底座 | l1-通用能力.md |
| l1-n4 | 带人与授权：人岗匹配与检查点 | l1-能力要求.md；l1-通用能力.md |
| l1-n5 | 反馈与教练：让信息进得去 | l1-通用能力.md；l1-领导力及锻炼方式.md |
| l1-n6 | 目标与分工：把目标变成看得见的步骤 | l1-通用能力.md |
| l1-n7 | 锻炼方法：没有头衔也能练的缩小版 | l1-锻炼方法.md |
| l1-n8 | 领导力自评与成长计划 | l1-领导力及锻炼方式.md；l1-通用能力.md |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/leadership/l1.yaml deep human
  再用 node 确认：8 节点、48 题、每节点 ≥3 题；8 节点五段四标记按序且 bullets≥3；题目 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

**子代理 C（`content/lessons/leadership/l2.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「只补 humanGuide」content/lessons/leadership/l2.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：l2 共 6 节点、36 题，模块 aiTier=human（6 个节点全部 aiTier: human），6 个节点的 humanGuide 全部为空，需要为全部 6 个节点补五段。
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；questions（36 题原样不动）；subjectives（5）、tasks（2）、glossary（9）、manual、module。

第一步：读取
  content/lessons/leadership/l2.yaml
逐篇读 content/sources/leadership/ 下：l2-协作.md、l2-冲突管理.md、l2-如何冲突管理.md、l2-激励技巧.md、l1-能力要求.md、l1-通用能力.md

第二步：为全部 6 个节点写 humanGuide（五段）：

| 节点 | title | sourceRefs（均在 content/sources/leadership/ 下） |
|---|---|---|
| l2-n1 | 协作机制：目标、接口、留痕、互利 | l2-协作.md；l1-能力要求.md |
| l2-n2 | 分工与规则：台前幕后与合规边界 | l2-协作.md |
| l2-n3 | 冲突的类型与升级信号 | l2-如何冲突管理.md；l2-冲突管理.md |
| l2-n4 | 冲突处理四步：事实、感受、需求、请求 | l2-如何冲突管理.md |
| l2-n5 | 把冲突变决策：暂停、方案与弹性边界 | l2-如何冲突管理.md |
| l2-n6 | 激励：个体差异、公平感与落地 | l2-激励技巧.md；l1-通用能力.md |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/leadership/l2.yaml standard human
  再用 node 确认：6 节点、36 题、每节点 ≥3 题；6 节点五段四标记按序且 bullets≥3；题目 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

- [ ] **Step 2: 主会话运行 GATE（三个模块）**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/communication/c2.yaml deep human && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/leadership/l1.yaml deep human && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/leadership/l2.yaml standard human
```

Expected: 三行 `VALID ...`（退出码 0）。

- [ ] **Step 3: 主会话结构回归校验**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { execSync } from 'node:child_process';
const checks = [
  { file: 'content/lessons/communication/c2.yaml', nodes: 8, questions: 48, minSubj: 6, minTasks: 3, minGloss: 9, bulletNodes: ['c2-n3', 'c2-n4', 'c2-n6', 'c2-n7'], keepHgFromHead: ['c2-n1', 'c2-n2', 'c2-n5', 'c2-n8'] },
  { file: 'content/lessons/leadership/l1.yaml', nodes: 8, questions: 48, minSubj: 6, minTasks: 3, minGloss: 9, bulletNodes: null, keepHgFromHead: [] },
  { file: 'content/lessons/leadership/l2.yaml', nodes: 6, questions: 36, minSubj: 5, minTasks: 2, minGloss: 9, bulletNodes: null, keepHgFromHead: [] },
];
let bad = 0;
for (const c of checks) {
  const l = yaml.load(fs.readFileSync(c.file, 'utf8'));
  const old = yaml.load(execSync('git show HEAD:' + c.file, { encoding: 'utf8' }));
  const errs = [];
  if (l.nodes.length !== c.nodes) errs.push('nodes ' + l.nodes.length + ' != ' + c.nodes);
  if (l.questions.length !== c.questions) errs.push('questions ' + l.questions.length + ' != ' + c.questions);
  if ((l.subjectives || []).length < c.minSubj) errs.push('subjectives ' + (l.subjectives || []).length);
  if ((l.tasks || []).length < c.minTasks) errs.push('tasks ' + (l.tasks || []).length);
  if ((l.glossary || []).length < c.minGloss) errs.push('glossary ' + (l.glossary || []).length);
  const ids = new Set(l.nodes.map((n) => n.id));
  for (const n of l.nodes) {
    const cnt = l.questions.filter((q) => q.nodeId === n.id).length;
    if (cnt < 3) errs.push(n.id + ' questions ' + cnt + '/3');
    const hg = String(n.humanGuide || '');
    const marks = ['**为什么必须由人掌握**：', '**要练到什么程度**', '**常见误区**：', '**自检**：'];
    let pos = -1;
    for (const m of marks) { const i = hg.indexOf(m); if (i <= pos) errs.push(n.id + ' hg marker/order ' + m); pos = i; }
    for (let i = 0; i < marks.length - 1; i += 1) {
      const from = hg.indexOf(marks[i]) + marks[i].length;
      const seg = hg.slice(from, hg.indexOf(marks[i + 1])).replace(/^[:：\\s]*/, '');
      if (!seg.trim()) errs.push(n.id + ' hg empty between ' + marks[i]);
    }
    const tail = hg.slice(hg.indexOf('**自检**：') + '**自检**：'.length).trim();
    if (!tail) errs.push(n.id + ' hg empty 自检');
    const seg = hg.slice(hg.indexOf('**要练到什么程度**')).split('**常见误区**')[0];
    const bullets = (seg.match(/^- /gm) || []).length;
    if ((c.bulletNodes === null || c.bulletNodes.includes(n.id)) && bullets < 3) errs.push(n.id + ' hg bullets ' + bullets + '/3');
  }
  for (const id of c.keepHgFromHead) {
    const cur = l.nodes.find((n) => n.id === id);
    const prev = old.nodes.find((n) => n.id === id);
    if (!cur || !prev || cur.humanGuide !== prev.humanGuide) errs.push(id + ' humanGuide changed vs HEAD');
  }
  if (l.questions.some((q) => !ids.has(q.nodeId))) errs.push('orphan nodeId');
  if (new Set(l.questions.map((q) => q.id)).size !== l.questions.length) errs.push('dup qid');
  const prevQ = new Map(old.questions.map((q) => [q.id, q.nodeId]));
  for (const q of l.questions) {
    if (!prevQ.has(q.id)) errs.push('new/changed qid ' + q.id);
    else if (prevQ.get(q.id) !== q.nodeId) errs.push(q.id + ' nodeId changed');
  }
  if (l.module !== c.file.split('/').pop().replace('.yaml', '')) errs.push('module mismatch ' + l.module);
  if (errs.length) { bad += 1; console.error('FAIL', c.file, errs.join('; ')); } else console.log('OK', c.file, l.nodes.length, l.questions.length);
}
process.exit(bad ? 1 : 0);
"
```

Expected: 三行 `OK ...`（退出码 0）：`OK content/lessons/communication/c2.yaml 8 48`、`OK content/lessons/leadership/l1.yaml 8 48`、`OK content/lessons/leadership/l2.yaml 6 36`。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && npm run content:build && node scripts/content-check.mjs --module c2 && node scripts/content-check.mjs --module l1 && node scripts/content-check.mjs --module l2 && node scripts/privacy-check.mjs --all && git status --short && git diff --stat
```

Expected: 三行 `content-check ok (module ..., checked=1, full=1)`；privacy-check 通过；`git status --short` 仅 ` M content/lessons/communication/c2.yaml`、` M content/lessons/leadership/l1.yaml`、` M content/lessons/leadership/l2.yaml`。

- [ ] **Step 4: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/lessons/communication/c2.yaml content/lessons/leadership/l1.yaml content/lessons/leadership/l2.yaml && git commit -m "feat(content): 补齐 c2/l1/l2 节点 humanGuide 五段"
```

---

### Task 13: m1 / m2 / m3 补齐 humanGuide 五段（三个并行子代理）

**Files:**
- Modify: `content/lessons/metacognition/m1.yaml`（6 节点 `humanGuide` 全空 → 全补五段）
- Modify: `content/lessons/metacognition/m2.yaml`（6 节点全空 → 全补五段；m2-n6 不新增 `sourceRefs` 键）
- Modify: `content/lessons/metacognition/m3.yaml`（6 节点全空 → 全补五段；m3-n6 不新增 `sourceRefs` 键；保留既有节点 `aiTier`）

**Interfaces:**
- Consumes: 三个 lesson 既有 `nodes[].content / aiRole / sourceRefs / aiTier` 与既有题目（各 36 题）、`subjectives(5) / tasks(2) / glossary(9) / manual`；Task 3 `checkHumanGuide`
- Produces: m1 6/6、m2 6/6、m3 6/6 节点 `humanGuide` 通过 `checkHumanGuide`；m2-n6 / m3-n6 保持「无 `sourceRefs` 键」；三文件其余字段与题目零变更

**并行执行约定（三个子代理同时派发，`subagent_type=general-purpose`）**：每个子代理只允许改自己那一个 lesson YAML；不做任何 git 写操作；不改其他文件；不运行 `npm test`、`npm run content:build`、`node scripts/content-check.mjs --all`、`node scripts/privacy-check.mjs`、`npm run pack`；只运行自己模块的 GATE 与 node 结构自查。隐私红线同 Task 12。

- [ ] **Step 1: 并行派发 3 个子代理（m1、m2、m3）**

**子代理 A（`content/lessons/metacognition/m1.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「只补 humanGuide」content/lessons/metacognition/m1.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：m1 共 6 节点、36 题，模块 aiTier=human（6 个节点全部 aiTier: human），6 个节点的 humanGuide 全部为空，需要为全部 6 个节点补五段。
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；questions（36 题原样不动）；subjectives（5）、tasks（2）、glossary（9）、manual、module。

第一步：读取
  content/lessons/metacognition/m1.yaml
逐篇读 content/sources/metacognition/ 下：m1-学习与适应.md、m1-如何练习.md、m1-如何练习-联网版.md、m1-练习顺序.md、m1-多角色动态切换.md

第二步：为全部 6 个节点写 humanGuide（五段）：

| 节点 | title | sourceRefs（均在 content/sources/metacognition/ 下） |
|---|---|---|
| m1-n1 | 学习与适应：跨领域迁移与 T 型结构 | m1-学习与适应.md |
| m1-n2 | 快速适应：试验-迭代与学习敏捷性 | m1-学习与适应.md |
| m1-n3 | 刻意练习：4×3 训练法与隐性知识 | m1-如何练习.md |
| m1-n4 | 联网版练习：极简骨架与三个固定场景 | m1-如何练习-联网版.md |
| m1-n5 | 练习顺序：由易到难与结构化先行 | m1-练习顺序.md |
| m1-n6 | 多角色动态切换：先识角色，再换视角 | m1-多角色动态切换.md |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/metacognition/m1.yaml standard human
  再用 node 确认：6 节点、36 题、每节点 ≥3 题；6 节点五段四标记按序且 bullets≥3；题目 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

**子代理 B（`content/lessons/metacognition/m2.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「只补 humanGuide」content/lessons/metacognition/m2.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：m2 共 6 节点、36 题，模块 aiTier=human（6 个节点全部 aiTier: human），6 个节点的 humanGuide 全部为空，需要为全部 6 个节点补五段。**m2-n6 在 YAML 中没有 sourceRefs 键（通用框架，不声称来自单篇原文）——不要给它新增 sourceRefs，也不要给它加空数组。**
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；questions（36 题原样不动）；subjectives（5）、tasks（2）、glossary（9）、manual、module。

第一步：读取
  content/lessons/metacognition/m2.yaml
逐篇读 content/sources/metacognition/ 下：m2-构建更复杂、更精妙的战略蓝图和系统性解决方案.md、m2-用 INTJ 战略蓝图框架解决「Java 新人成长」实例.md、m2-思维和认知.md、m2-核心能力刻意训练清单：批判性思维、表达、自驱学习.md
m2-n6 无快照，humanGuide 依据该节点自身 content（通用框架声明）撰写。

第二步：为全部 6 个节点写 humanGuide（五段）：

| 节点 | title | sourceRefs（均在 content/sources/metacognition/ 下） |
|---|---|---|
| m2-n1 | 战略蓝图：从线性规划到动态系统 | m2-构建更复杂、更精妙的战略蓝图和系统性解决方案.md |
| m2-n2 | 问题解构与杠杆点：抓结构、找支点 | m2-构建更复杂、更精妙的战略蓝图和系统性解决方案.md |
| m2-n3 | INTJ 战略实例：从目标到路径的框架化 | m2-用 INTJ 战略蓝图框架解决「Java 新人成长」实例.md |
| m2-n4 | 思维与认知：批判性思维四要素与元认知 | m2-思维和认知.md |
| m2-n5 | 批判性思维与刻意训练清单 | m2-核心能力刻意训练清单：批判性思维、表达、自驱学习.md |
| m2-n6 | 复杂决策与信息过载中的创意（通用框架） | （无 sourceRefs 键，保持没有该键） |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/metacognition/m2.yaml standard human
  再用 node 确认：6 节点、36 题、每节点 ≥3 题；6 节点五段四标记按序且 bullets≥3；m2-n6 仍没有 sourceRefs 键；题目 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

**子代理 C（`content/lessons/metacognition/m3.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「只补 humanGuide」content/lessons/metacognition/m3.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：m3 共 6 节点、36 题，模块 aiTier=collaborate；节点 aiTier 既有分布为 m3-n1/n2/n4=collaborate、m3-n3/n5/n6=human（保持不动）；6 个节点的 humanGuide 全部为空，需要为全部 6 个节点补五段。**m3-n6 在 YAML 中没有 sourceRefs 键（通用框架，不声称来自单篇原文）——不要给它新增 sourceRefs，也不要给它加空数组。**
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；questions（36 题原样不动）；subjectives（5）、tasks（2）、glossary（9）、manual、module。

第一步：读取
  content/lessons/metacognition/m3.yaml
逐篇读 content/sources/metacognition/ 下：m3-AI应用指南.md、m3-AI工具使用.md、m3-通用能力.md、m3-数据解读与AI工具使用.md、m3-专业发展的升级原则与实践路线图.md
m3-n6 无快照，humanGuide 依据该节点自身 content（通用框架声明）撰写。

第二步：为全部 6 个节点写 humanGuide（五段）：

| 节点 | title | aiTier（保持） | sourceRefs（均在 content/sources/metacognition/ 下） |
|---|---|---|---|
| m3-n1 | AI 应用指南：任务分层与工具选择 | collaborate | m3-AI应用指南.md |
| m3-n2 | 问题拆解与指令设计：AI 工具的通用能力 | collaborate | m3-通用能力.md；m3-AI工具使用.md |
| m3-n3 | 判断、整合与最后一公里 | human | m3-通用能力.md；m3-AI工具使用.md |
| m3-n4 | 数据解读：口径、图表与相关性 | collaborate | m3-数据解读与AI工具使用.md |
| m3-n5 | 专业发展：升级原则与 12 个月路线图 | human | m3-专业发展的升级原则与实践路线图.md |
| m3-n6 | 能力金字塔与协作边界（通用框架） | human | （无 sourceRefs 键，保持没有该键） |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/metacognition/m3.yaml standard collaborate
  再用 node 确认：6 节点、36 题、每节点 ≥3 题；6 节点五段四标记按序且 bullets≥3；m3-n6 仍没有 sourceRefs 键；各节点 aiTier 未变；题目 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

- [ ] **Step 2: 主会话运行 GATE（三个模块）**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/metacognition/m1.yaml standard human && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/metacognition/m2.yaml standard human && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/metacognition/m3.yaml standard collaborate
```

Expected: 三行 `VALID ...`（退出码 0）。

- [ ] **Step 3: 主会话结构回归校验**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { execSync } from 'node:child_process';
const checks = [
  { file: 'content/lessons/metacognition/m1.yaml', nodes: 6, questions: 36, minSubj: 5, minTasks: 2, minGloss: 9, noRefs: [] },
  { file: 'content/lessons/metacognition/m2.yaml', nodes: 6, questions: 36, minSubj: 5, minTasks: 2, minGloss: 9, noRefs: ['m2-n6'] },
  { file: 'content/lessons/metacognition/m3.yaml', nodes: 6, questions: 36, minSubj: 5, minTasks: 2, minGloss: 9, noRefs: ['m3-n6'] },
];
const marks = ['**为什么必须由人掌握**：', '**要练到什么程度**', '**常见误区**：', '**自检**：'];
let bad = 0;
for (const c of checks) {
  const l = yaml.load(fs.readFileSync(c.file, 'utf8'));
  const old = yaml.load(execSync('git show HEAD:' + c.file, { encoding: 'utf8' }));
  const errs = [];
  if (l.nodes.length !== c.nodes) errs.push('nodes ' + l.nodes.length + ' != ' + c.nodes);
  if (l.questions.length !== c.questions) errs.push('questions ' + l.questions.length + ' != ' + c.questions);
  if ((l.subjectives || []).length < c.minSubj) errs.push('subjectives ' + (l.subjectives || []).length);
  if ((l.tasks || []).length < c.minTasks) errs.push('tasks ' + (l.tasks || []).length);
  if ((l.glossary || []).length < c.minGloss) errs.push('glossary ' + (l.glossary || []).length);
  const prevNodes = new Map(old.nodes.map((n) => [n.id, n]));
  for (const n of l.nodes) {
    const p = prevNodes.get(n.id);
    if (!p) { errs.push('unknown node ' + n.id); continue; }
    if (p.aiTier !== n.aiTier) errs.push(n.id + ' aiTier changed');
    if (JSON.stringify(p.sourceRefs) !== JSON.stringify(n.sourceRefs)) errs.push(n.id + ' sourceRefs changed');
    if (c.noRefs.includes(n.id) && Object.hasOwn(n, 'sourceRefs')) errs.push(n.id + ' must not have sourceRefs key');
    const cnt = l.questions.filter((q) => q.nodeId === n.id).length;
    if (cnt < 3) errs.push(n.id + ' questions ' + cnt + '/3');
    const hg = String(n.humanGuide || '');
    let pos = -1;
    for (const m of marks) { const i = hg.indexOf(m); if (i <= pos) errs.push(n.id + ' hg marker/order ' + m); pos = i; }
    for (let i = 0; i < marks.length - 1; i += 1) {
      const from = hg.indexOf(marks[i]) + marks[i].length;
      const seg = hg.slice(from, hg.indexOf(marks[i + 1])).replace(/^[:：\\s]*/, '');
      if (!seg.trim()) errs.push(n.id + ' hg empty between ' + marks[i]);
    }
    if (!hg.slice(hg.indexOf('**自检**：') + 6).trim()) errs.push(n.id + ' hg empty 自检');
    const body = hg.slice(hg.indexOf('**要练到什么程度**')).split('**常见误区**')[0];
    if ((body.match(/^- /gm) || []).length < 3) errs.push(n.id + ' hg bullets <3');
  }
  const ids = new Set(l.nodes.map((n) => n.id));
  if (l.questions.some((q) => !ids.has(q.nodeId))) errs.push('orphan nodeId');
  if (new Set(l.questions.map((q) => q.id)).size !== l.questions.length) errs.push('dup qid');
  const prevQ = new Map(old.questions.map((q) => [q.id, q.nodeId]));
  if (l.questions.length !== prevQ.size) errs.push('question count changed');
  for (const q of l.questions) if (prevQ.get(q.id) !== q.nodeId) errs.push('qid changed ' + q.id);
  if (l.module !== c.file.split('/').pop().replace('.yaml', '')) errs.push('module mismatch ' + l.module);
  if (errs.length) { bad += 1; console.error('FAIL', c.file, errs.join('; ')); } else console.log('OK', c.file, l.nodes.length, l.questions.length);
}
process.exit(bad ? 1 : 0);
"
```

Expected: 三行 `OK ...`（退出码 0）：`OK content/lessons/metacognition/m1.yaml 6 36`、`OK content/lessons/metacognition/m2.yaml 6 36`、`OK content/lessons/metacognition/m3.yaml 6 36`。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && npm run content:build && node scripts/content-check.mjs --module m1 && node scripts/content-check.mjs --module m2 && node scripts/content-check.mjs --module m3 && node scripts/privacy-check.mjs --all && git status --short && git diff --stat
```

Expected: 三行 `content-check ok (module ..., checked=1, full=1)`；privacy-check 通过；`git status --short` 仅 ` M content/lessons/metacognition/m1.yaml`、` M content/lessons/metacognition/m2.yaml`、` M content/lessons/metacognition/m3.yaml`。

- [ ] **Step 4: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/lessons/metacognition/m1.yaml content/lessons/metacognition/m2.yaml content/lessons/metacognition/m3.yaml && git commit -m "feat(content): 补齐 m1/m2/m3 节点 humanGuide 五段"
```

---

### Task 14: j1 / j2 / j3 补齐 humanGuide 五段并为 j3-n2 补题（三个并行子代理）

**Files:**
- Modify: `content/lessons/career/j1.yaml`（8 节点 `humanGuide` 全空 → 全补五段；保留既有节点 `aiTier`；j1-q34/q35 的 `isEnglish: true` 原样不动）
- Modify: `content/lessons/career/j2.yaml`（6 节点全空 → 全补五段；保留既有节点 `aiTier`）
- Modify: `content/lessons/career/j3.yaml`（8 节点全空 → 全补五段；向 `questions` 末尾追加 `j3-q49`、`j3-q50` 两道挂 `nodeId: j3-n2`）

**Interfaces:**
- Consumes: 三个 lesson 既有 `nodes[].content / aiRole / sourceRefs / aiTier`、既有题目（j1 48、j2 36、j3 48，全部已有 `nodeId`）、`subjectives/tasks/glossary/manual`；Task 3 `checkHumanGuide` + 每节点 ≥3 题硬门
- Produces: j1 8/8、j2 6/6、j3 8/8 节点 `humanGuide` 通过 `checkHumanGuide`；j3 题量 50（j3-n2 题数 1→3）；三文件旧题与其余字段零变更

**并行执行约定（三个子代理同时派发，`subagent_type=general-purpose`）**：每个子代理只允许改自己那一个 lesson YAML；不做任何 git 写操作；不改其他文件；不运行 `npm test`、`npm run content:build`、`node scripts/content-check.mjs --all`、`node scripts/privacy-check.mjs`、`npm run pack`；只运行自己模块的 GATE 与 node 结构自查。隐私红线同 Task 12。新增题统一要求：`id/nodeId/type/stem/options/answer/explanation/aiTier` 齐全；`type` 取 `single | multiple | boolean`；`boolean` 题 `options` 必须恰好为 `["对","错"]`；`answer` 是 0 起始下标数组；`explanation` 必填且写出依据；`aiTier: human`；只能追加在 `questions` 数组末尾，不得改动任何旧题。

- [ ] **Step 1: 并行派发 3 个子代理（j1、j2、j3）**

**子代理 A（`content/lessons/career/j1.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「只补 humanGuide」content/lessons/career/j1.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：j1 共 8 节点、48 题，模块 aiTier=collaborate；节点 aiTier 既有分布为 j1-n1/n2/n3/n7=collaborate、j1-n4/n5/n6/n8=human（保持不动）；8 个节点的 humanGuide 全部为空，需要为全部 8 个节点补五段。j1-q34、j1-q35 是既有的 isEnglish 题，原样保留。
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；questions（48 题原样不动）；subjectives（6）、tasks（3）、glossary（9）、manual、module。

第一步：读取
  content/lessons/career/j1.yaml
逐篇读 content/sources/career/ 下：j1-简历模版.md、j1-示例.md、j1-参考文献.md、j1-收集岗位JD并根据JD写简历的流程.md、j1-针对性简历-Top5岗位匹配.md、j1-最终市场分析报告.md

第二步：为全部 8 个节点写 humanGuide（五段）：

| 节点 | title | aiTier（保持） | sourceRefs（均在 content/sources/career/ 下） |
|---|---|---|---|
| j1-n1 | 简历骨架：六段结构与长度控制 | collaborate | j1-简历模版.md；j1-示例.md；j1-参考文献.md |
| j1-n2 | 收集 JD：渠道、关键词与样本量 | collaborate | j1-收集岗位JD并根据JD写简历的流程.md；j1-最终市场分析报告.md |
| j1-n3 | 解析 JD：五栏解析表与高频词 | collaborate | j1-收集岗位JD并根据JD写简历的流程.md |
| j1-n4 | 经历映射：把 JD 关键词对到真实项目 | human | j1-收集岗位JD并根据JD写简历的流程.md；j1-针对性简历-Top5岗位匹配.md |
| j1-n5 | Top5 岗位匹配：画像、评级与证据 | human | j1-针对性简历-Top5岗位匹配.md；j1-最终市场分析报告.md |
| j1-n6 | 用证据写经历：STAR 与量化边界 | human | j1-针对性简历-Top5岗位匹配.md；j1-示例.md |
| j1-n7 | 一岗一版：母版与版本管理 | collaborate | j1-收集岗位JD并根据JD写简历的流程.md |
| j1-n8 | 投递复盘、红线与自评迭代 | human | j1-收集岗位JD并根据JD写简历的流程.md；j1-示例.md |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/career/j1.yaml deep collaborate
  再用 node 确认：8 节点、48 题、每节点 ≥3 题；8 节点五段四标记按序且 bullets≥3；isEnglish 仍为 j1-q34、j1-q35；各节点 aiTier 未变；题目 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

**子代理 B（`content/lessons/career/j2.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「只补 humanGuide」content/lessons/career/j2.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：j2 共 6 节点、36 题，模块 aiTier=collaborate；节点 aiTier 既有分布为 j2-n1/n3/n6=collaborate、j2-n2/n4/n5=human（保持不动）；6 个节点的 humanGuide 全部为空，需要为全部 6 个节点补五段。
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；questions（36 题原样不动）；subjectives（5）、tasks（2）、glossary（9）、manual、module。

第一步：读取
  content/lessons/career/j2.yaml
逐篇读 content/sources/career/ 下：j1-最终市场分析报告.md、j2-选择排序.md

第二步：为全部 6 个节点写 humanGuide（五段）：

| 节点 | title | aiTier（保持） | sourceRefs（均在 content/sources/career/ 下） |
|---|---|---|---|
| j2-n1 | 市场分析五维：城市、行业、岗位、薪资、竞争度 | collaborate | j1-最终市场分析报告.md |
| j2-n2 | 数据来源与口径：有效样本与薪数折算 | human | j1-最终市场分析报告.md |
| j2-n3 | 报告结构：从样本到城市对比与技能排名 | collaborate | j1-最终市场分析报告.md |
| j2-n4 | 岗位选择排序：五因素权重法 | human | j2-选择排序.md |
| j2-n5 | 取舍原则：成长性、稳定性与可逆性 | human | j2-选择排序.md |
| j2-n6 | 决策复盘：时间盒、检查点与切换规则 | collaborate | j2-选择排序.md；j1-最终市场分析报告.md |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/career/j2.yaml standard collaborate
  再用 node 确认：6 节点、36 题、每节点 ≥3 题；6 节点五段四标记按序且 bullets≥3；各节点 aiTier 未变；题目 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

**子代理 C（`content/lessons/career/j3.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「补 humanGuide + 追加 2 道题」content/lessons/career/j3.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：j3 共 8 节点、48 题，模块 aiTier=human（8 个节点全部 aiTier: human）；8 个节点的 humanGuide 全部为空，需要为全部 8 个节点补五段；j3-n2「题库使用法：分域刷题、表达与追问应对」目前只有 1 道题（j3-q3），需要追加 2 道挂 j3-n2 的题。j3-q23、j3-q24 是既有的 isEnglish 题，原样保留。
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；旧 questions（j3-q1..j3-q48 原样不动，只允许在 questions 数组末尾追加）；subjectives（6）、tasks（3）、glossary（9）、manual、module。

第一步：读取
  content/lessons/career/j3.yaml（重点看 j3-n2 的 content/aiRole 与 j3-q3 的风格）
逐篇读 content/sources/career/ 下：j3-各业务域掌握深度.md、j3-结算域面试题.md、j3-资金产品域面试题.md、j3-会员卡资产域面试题.md、j3-收银支付域面试题.md、j3-收单域面试题.md、j3-其他域面试题.md、j3-渠道路由面试题全集（难度排序版）.md、j3-Money处理.md、j3-关于故障、bug、线上事故和开发问题的面试题.md、j3-AI相关面试题.md

第二步：为全部 8 个节点写 humanGuide（五段）：

| 节点 | title | sourceRefs（均在 content/sources/career/ 下） |
|---|---|---|
| j3-n1 | 业务域知识地图：六模块与分层掌握 | j3-各业务域掌握深度.md |
| j3-n2 | 题库使用法：分域刷题、表达与追问应对 | j3-各业务域掌握深度.md；j3-结算域面试题.md |
| j3-n3 | 渠道路由：咨询与路由、算法、兜底与幂等 | j3-渠道路由面试题全集（难度排序版）.md；j3-收银支付域面试题.md |
| j3-n4 | Money 处理：单一载体、最小单位与舍入 | j3-Money处理.md；j3-资金产品域面试题.md |
| j3-n5 | 清结算、对账与账务：数据流与差错处理 | j3-结算域面试题.md；j3-资金产品域面试题.md；j3-其他域面试题.md |
| j3-n6 | 收银支付与收单：交易链路与成功率 | j3-收银支付域面试题.md；j3-收单域面试题.md |
| j3-n7 | 会员卡资产、其他域与线上事故答题框架 | j3-会员卡资产域面试题.md；j3-其他域面试题.md；j3-关于故障、bug、线上事故和开发问题的面试题.md |
| j3-n8 | AI 相关面试题：代码审查 Skill 与工程化 | j3-AI相关面试题.md |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：在 questions 数组末尾追加 2 道题（j3-q49、j3-q50，均挂 nodeId: j3-n2；主题围绕「题库使用法：分域刷题、表达与追问应对」，风格参考 j3-q3；优先一道 single + 一道 boolean，或一道 multiple + 一道 single）：
- 每题字段齐全：id、nodeId（必须是 j3-n2）、type（single | multiple | boolean）、stem、options、answer（0 起始下标数组）、explanation（必填，写清依据）、aiTier: human。
- boolean 题 options 必须是 ["对","错"]（顺序固定）。
- 不得修改 j3-q1..j3-q48 任何字段；追加后全模块共 50 题，j3-n2 共 3 题。

第四步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/career/j3.yaml deep human
  再用 node 确认：8 节点、50 题、每节点 ≥3 题（j3-n2 ≥3）；8 节点五段四标记按序且 bullets≥3；isEnglish 仍为 j3-q23、j3-q24；旧题 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、新题 id、GATE 输出。不要做任何 git 操作。
```

- [ ] **Step 2: 主会话运行 GATE（三个模块）**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/career/j1.yaml deep collaborate && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/career/j2.yaml standard collaborate && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/career/j3.yaml deep human
```

Expected: 三行 `VALID ...`（退出码 0）。

- [ ] **Step 3: 主会话结构回归校验**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { execSync } from 'node:child_process';
const checks = [
  { file: 'content/lessons/career/j1.yaml', nodes: 8, questions: 48, minSubj: 6, minTasks: 3, minGloss: 9, minEn: 2, requiredQ: [] },
  { file: 'content/lessons/career/j2.yaml', nodes: 6, questions: 36, minSubj: 5, minTasks: 2, minGloss: 9, minEn: 0, requiredQ: [] },
  { file: 'content/lessons/career/j3.yaml', nodes: 8, minQuestions: 50, minSubj: 6, minTasks: 3, minGloss: 9, minEn: 2, requiredQ: [{ id: 'j3-q49', nodeId: 'j3-n2' }, { id: 'j3-q50', nodeId: 'j3-n2' }] },
];
const marks = ['**为什么必须由人掌握**：', '**要练到什么程度**', '**常见误区**：', '**自检**：'];
let bad = 0;
for (const c of checks) {
  const l = yaml.load(fs.readFileSync(c.file, 'utf8'));
  const old = yaml.load(execSync('git show HEAD:' + c.file, { encoding: 'utf8' }));
  const errs = [];
  if (l.nodes.length !== c.nodes) errs.push('nodes ' + l.nodes.length + ' != ' + c.nodes);
  if (c.questions !== undefined && l.questions.length !== c.questions) errs.push('questions ' + l.questions.length + ' != ' + c.questions);
  if (c.minQuestions !== undefined && l.questions.length < c.minQuestions) errs.push('questions ' + l.questions.length + ' < ' + c.minQuestions);
  if ((l.subjectives || []).length < c.minSubj) errs.push('subjectives ' + (l.subjectives || []).length);
  if ((l.tasks || []).length < c.minTasks) errs.push('tasks ' + (l.tasks || []).length);
  if ((l.glossary || []).length < c.minGloss) errs.push('glossary ' + (l.glossary || []).length);
  const prevNodes = new Map(old.nodes.map((n) => [n.id, n]));
  for (const n of l.nodes) {
    const p = prevNodes.get(n.id);
    if (!p) { errs.push('unknown node ' + n.id); continue; }
    if (p.aiTier !== n.aiTier) errs.push(n.id + ' aiTier changed');
    if (JSON.stringify(p.sourceRefs) !== JSON.stringify(n.sourceRefs)) errs.push(n.id + ' sourceRefs changed');
    const cnt = l.questions.filter((q) => q.nodeId === n.id).length;
    if (cnt < 3) errs.push(n.id + ' questions ' + cnt + '/3');
    const hg = String(n.humanGuide || '');
    let pos = -1;
    for (const m of marks) { const i = hg.indexOf(m); if (i <= pos) errs.push(n.id + ' hg marker/order ' + m); pos = i; }
    for (let i = 0; i < marks.length - 1; i += 1) {
      const from = hg.indexOf(marks[i]) + marks[i].length;
      const seg = hg.slice(from, hg.indexOf(marks[i + 1])).replace(/^[:：\\s]*/, '');
      if (!seg.trim()) errs.push(n.id + ' hg empty between ' + marks[i]);
    }
    if (!hg.slice(hg.indexOf('**自检**：') + 6).trim()) errs.push(n.id + ' hg empty 自检');
    const body = hg.slice(hg.indexOf('**要练到什么程度**')).split('**常见误区**')[0];
    if ((body.match(/^- /gm) || []).length < 3) errs.push(n.id + ' hg bullets <3');
  }
  const ids = new Set(l.nodes.map((n) => n.id));
  if (l.questions.some((q) => !ids.has(q.nodeId))) errs.push('orphan nodeId');
  if (new Set(l.questions.map((q) => q.id)).size !== l.questions.length) errs.push('dup qid');
  const prevQ = new Map(old.questions.map((q) => [q.id, q.nodeId]));
  const added = [];
  for (const q of l.questions) {
    if (!prevQ.has(q.id)) { added.push(q); continue; }
    if (prevQ.get(q.id) !== q.nodeId) errs.push('old qid changed ' + q.id);
  }
  const want = new Set(c.requiredQ.map((r) => r.id));
  if (added.length !== want.size || added.some((q) => !want.has(q.id))) errs.push('unexpected new q ' + added.map((q) => q.id).join(','));
  for (const r of c.requiredQ) {
    const q = l.questions.find((x) => x.id === r.id);
    if (!q) { errs.push('missing new q ' + r.id); continue; }
    if (q.nodeId !== r.nodeId) errs.push(r.id + ' nodeId ' + q.nodeId + ' != ' + r.nodeId);
    if (!['single', 'multiple', 'boolean'].includes(q.type)) errs.push(r.id + ' bad type ' + q.type);
    if (!Array.isArray(q.options) || q.options.length < 2) errs.push(r.id + ' bad options');
    if (q.type === 'boolean' && JSON.stringify(q.options) !== JSON.stringify(['对', '错'])) errs.push(r.id + ' boolean options != [对,错]');
    if (!Array.isArray(q.answer) || !q.answer.length || q.answer.some((i) => !Number.isInteger(i) || i < 0 || i >= q.options.length)) errs.push(r.id + ' bad answer');
    if (!String(q.explanation || '').trim()) errs.push(r.id + ' missing explanation');
    if (q.aiTier !== 'human') errs.push(r.id + ' aiTier != human');
  }
  if (l.questions.filter((q) => q.isEnglish === true).length < c.minEn) errs.push('isEnglish < ' + c.minEn);
  if (l.module !== c.file.split('/').pop().replace('.yaml', '')) errs.push('module mismatch ' + l.module);
  if (errs.length) { bad += 1; console.error('FAIL', c.file, errs.join('; ')); } else console.log('OK', c.file, l.nodes.length, l.questions.length);
}
process.exit(bad ? 1 : 0);
"
```

Expected: 三行 `OK ...`（退出码 0）：`OK content/lessons/career/j1.yaml 8 48`、`OK content/lessons/career/j2.yaml 6 36`、`OK content/lessons/career/j3.yaml 8 50`。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && npm run content:build && node scripts/content-check.mjs --module j1 && node scripts/content-check.mjs --module j2 && node scripts/content-check.mjs --module j3 && node scripts/privacy-check.mjs --all && git status --short && git diff --stat
```

Expected: 三行 `content-check ok (module ..., checked=1, full=1)`；privacy-check 通过；`git status --short` 仅 ` M content/lessons/career/j1.yaml`、` M content/lessons/career/j2.yaml`、` M content/lessons/career/j3.yaml`。

- [ ] **Step 4: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/lessons/career/j1.yaml content/lessons/career/j2.yaml content/lessons/career/j3.yaml && git commit -m "feat(content): 补齐 j1/j2/j3 节点 humanGuide 并给 j3-n2 补题"
```

---

### Task 15: 补齐 j4/i2 节点 humanGuide 并给 j4-n5/n6 补题

**Files:**
- Modify: `content/lessons/career/j4.yaml`（6 节点 humanGuide 五段 + 末尾追加 j4-q37/j4-q38/j4-q39）
- Modify: `content/lessons/investing/i2.yaml`（6 节点 humanGuide 五段）

**Interfaces:**
- Consumes: Task 11 的 curriculum（j4 `standard`/`human`、i2 `standard`/`collaborate`）；Task 3 的 content-check 硬门（每节点 ≥3 题、humanGuide 四标记与 `MIN_QUESTIONS_PER_NODE`）
- Produces: j4 共 39 题（n5=3、n6=3）、i2 共 36 题；两模块每个节点五段 humanGuide 非空且「要练到什么程度」bullets ≥ 3，供 Task 17 全量校验链通过

- [ ] **Step 1: 并行派发 2 个子代理（j4、i2）**

用 Agent 工具（subagent_type=general-purpose）在**同一条消息**里发起两个调用，run_in_background=false，等两者都返回后再继续。

**子代理 A（`content/lessons/career/j4.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「补 humanGuide + 追加 3 道题」content/lessons/career/j4.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：j4 共 6 节点、36 题，模块 aiTier=human（6 个节点全部 aiTier: human）；6 个节点的 humanGuide 全部为空，需要为全部 6 个节点补五段；j4-n5「选择排序：机会成本与路线权重」目前只有 2 道题（j4-q18、j4-q35），需追加 1 道挂 j4-n5 的题；j4-n6「核心安排：三线并行的时间块与复盘节奏」目前只有 1 道题（j4-q36），需追加 2 道挂 j4-n6 的题。
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；旧 questions（j4-q1..j4-q36 原样不动，只允许在 questions 数组末尾追加）；subjectives（5）、tasks（2）、glossary（9）、manual、module。

第一步：读取
  content/lessons/career/j4.yaml（重点看 j4-n5、j4-n6 的 content/aiRole，以及 j4-q18、j4-q35、j4-q36 的风格）
逐篇读 content/sources/career/ 下：j4-如何评估自己懂没懂-四级评估法.md、j4-目标掌握深度.md、j3-各业务域掌握深度.md、j4-做题安排.md、j2-选择排序.md、j4-核心安排.md

第二步：为全部 6 个节点写 humanGuide（五段）：

| 节点 | title | aiTier（保持） | sourceRefs（均在 content/sources/career/ 下） |
|---|---|---|---|
| j4-n1 | 四级评估法：从概念到决策的自测标准 | human | j4-如何评估自己懂没懂-四级评估法.md |
| j4-n2 | 目标掌握深度：投入产出比与“足够线” | human | j4-目标掌握深度.md；j3-各业务域掌握深度.md |
| j4-n3 | 业务域深度与优先级：越靠近资金越深 | human | j3-各业务域掌握深度.md |
| j4-n4 | 做题安排：节奏、错题归因与重练 | human | j4-做题安排.md |
| j4-n5 | 选择排序：机会成本与路线权重 | human | j2-选择排序.md |
| j4-n6 | 核心安排：三线并行的时间块与复盘节奏 | human | j4-核心安排.md |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：在 questions 数组末尾追加 3 道题（j4-q37 挂 nodeId: j4-n5；j4-q38、j4-q39 挂 nodeId: j4-n6；j4-q37 主题围绕「选择排序：机会成本与路线权重」，风格参考 j4-q18、j4-q35；j4-q38、j4-q39 主题围绕「核心安排：三线并行的时间块与复盘节奏」，风格参考 j4-q36；优先 single + boolean 或 multiple + single 组合）：
- 每题字段齐全：id、nodeId（必须是 j4-n5 或 j4-n6）、type（single | multiple | boolean）、stem、options、answer（0 起始下标数组）、explanation（必填，写清依据）、aiTier: human。
- boolean 题 options 必须是 ["对","错"]（顺序固定）。
- 不得修改 j4-q1..j4-q36 任何字段；追加后全模块共 39 题，j4-n5 共 3 题、j4-n6 共 3 题。

第四步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/career/j4.yaml standard human
  再用 node 确认：6 节点、39 题、每节点 ≥3 题（j4-n5=3、j4-n6=3）；6 节点五段四标记按序且 bullets≥3；各节点 aiTier 未变；旧题 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、新题 id、GATE 输出。不要做任何 git 操作。
```

**子代理 B（`content/lessons/investing/i2.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「只补 humanGuide」content/lessons/investing/i2.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：i2 共 6 节点、36 题；节点 aiTier 既有 i2-n1/n3/n5/n6=collaborate、i2-n2/n4=human（保持原样）；6 个节点的 humanGuide 全部为空，需要为全部 6 个节点补五段；无 isEnglish 题。
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；questions（36 题原样不动）；subjectives（5）、tasks（2）、glossary（10）、manual、module。

第一步：读取
  content/lessons/investing/i2.yaml
逐篇读 content/sources/investing/ 下：i2-现金担保卖出看跌期权.md、i2-备兑开仓策略.md、i2-可转债双低轮动.md、i2-美股长期策略.md

第二步：为全部 6 个节点写 humanGuide（五段）：

| 节点 | title | aiTier（保持） | sourceRefs（均在 content/sources/investing/ 下） |
|---|---|---|---|
| i2-n1 | CSP 机制：卖保险与三种结局 | collaborate | i2-现金担保卖出看跌期权.md |
| i2-n2 | CSP 风险边界：四条生死线 | human | i2-现金担保卖出看跌期权.md |
| i2-n3 | 备兑开仓机制：用收租理解 Covered Call | collaborate | i2-备兑开仓策略.md |
| i2-n4 | 备兑开仓的取舍、执行与循环 | human | i2-备兑开仓策略.md |
| i2-n5 | 可转债双低：指标、筛选、轮动与生存法则 | collaborate | i2-可转债双低轮动.md |
| i2-n6 | 期权增强在美股长期策略中的定位 | collaborate | i2-美股长期策略.md；i2-备兑开仓策略.md |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/investing/i2.yaml standard collaborate
  再用 node 确认：6 节点、36 题、每节点 ≥3 题（i2-n3 恰 3 题）；6 节点五段四标记按序且 bullets≥3；各节点 aiTier 未变；题目 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

- [ ] **Step 2: 主会话运行 GATE（两个模块）**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/career/j4.yaml standard human && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/investing/i2.yaml standard collaborate
```

Expected: 两行 `VALID ...`（退出码 0）。

- [ ] **Step 3: 主会话结构回归校验**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { execSync } from 'node:child_process';
const checks = [
  { file: 'content/lessons/career/j4.yaml', nodes: 6, minQuestions: 39, minSubj: 5, minTasks: 2, minGloss: 9, minEn: 0, requiredQ: [{ id: 'j4-q37', nodeId: 'j4-n5' }, { id: 'j4-q38', nodeId: 'j4-n6' }, { id: 'j4-q39', nodeId: 'j4-n6' }] },
  { file: 'content/lessons/investing/i2.yaml', nodes: 6, questions: 36, minSubj: 5, minTasks: 2, minGloss: 10, minEn: 0, requiredQ: [] },
];
const marks = ['**为什么必须由人掌握**：', '**要练到什么程度**', '**常见误区**：', '**自检**：'];
let bad = 0;
for (const c of checks) {
  const l = yaml.load(fs.readFileSync(c.file, 'utf8'));
  const old = yaml.load(execSync('git show HEAD:' + c.file, { encoding: 'utf8' }));
  const errs = [];
  if (l.nodes.length !== c.nodes) errs.push('nodes ' + l.nodes.length + ' != ' + c.nodes);
  if (c.questions !== undefined && l.questions.length !== c.questions) errs.push('questions ' + l.questions.length + ' != ' + c.questions);
  if (c.minQuestions !== undefined && l.questions.length < c.minQuestions) errs.push('questions ' + l.questions.length + ' < ' + c.minQuestions);
  if ((l.subjectives || []).length < c.minSubj) errs.push('subjectives ' + (l.subjectives || []).length);
  if ((l.tasks || []).length < c.minTasks) errs.push('tasks ' + (l.tasks || []).length);
  if ((l.glossary || []).length < c.minGloss) errs.push('glossary ' + (l.glossary || []).length);
  const prevNodes = new Map(old.nodes.map((n) => [n.id, n]));
  for (const n of l.nodes) {
    const p = prevNodes.get(n.id);
    if (!p) { errs.push('unknown node ' + n.id); continue; }
    if (p.aiTier !== n.aiTier) errs.push(n.id + ' aiTier changed');
    if (JSON.stringify(p.sourceRefs) !== JSON.stringify(n.sourceRefs)) errs.push(n.id + ' sourceRefs changed');
    const cnt = l.questions.filter((q) => q.nodeId === n.id).length;
    if (cnt < 3) errs.push(n.id + ' questions ' + cnt + '/3');
    const hg = String(n.humanGuide || '');
    let pos = -1;
    for (const m of marks) { const i = hg.indexOf(m); if (i <= pos) errs.push(n.id + ' hg marker/order ' + m); pos = i; }
    for (let i = 0; i < marks.length - 1; i += 1) {
      const from = hg.indexOf(marks[i]) + marks[i].length;
      const seg = hg.slice(from, hg.indexOf(marks[i + 1])).replace(/^[:：\\s]*/, '');
      if (!seg.trim()) errs.push(n.id + ' hg empty between ' + marks[i]);
    }
    if (!hg.slice(hg.indexOf('**自检**：') + 6).trim()) errs.push(n.id + ' hg empty 自检');
    const body = hg.slice(hg.indexOf('**要练到什么程度**')).split('**常见误区**')[0];
    if ((body.match(/^- /gm) || []).length < 3) errs.push(n.id + ' hg bullets <3');
  }
  const ids = new Set(l.nodes.map((n) => n.id));
  if (l.questions.some((q) => !ids.has(q.nodeId))) errs.push('orphan nodeId');
  if (new Set(l.questions.map((q) => q.id)).size !== l.questions.length) errs.push('dup qid');
  const prevQ = new Map(old.questions.map((q) => [q.id, q.nodeId]));
  const added = [];
  for (const q of l.questions) {
    if (!prevQ.has(q.id)) { added.push(q); continue; }
    if (prevQ.get(q.id) !== q.nodeId) errs.push('old qid changed ' + q.id);
  }
  const want = new Set(c.requiredQ.map((r) => r.id));
  if (added.length !== want.size || added.some((q) => !want.has(q.id))) errs.push('unexpected new q ' + added.map((q) => q.id).join(','));
  for (const r of c.requiredQ) {
    const q = l.questions.find((x) => x.id === r.id);
    if (!q) { errs.push('missing new q ' + r.id); continue; }
    if (q.nodeId !== r.nodeId) errs.push(r.id + ' nodeId ' + q.nodeId + ' != ' + r.nodeId);
    if (!['single', 'multiple', 'boolean'].includes(q.type)) errs.push(r.id + ' bad type ' + q.type);
    if (!Array.isArray(q.options) || q.options.length < 2) errs.push(r.id + ' bad options');
    if (q.type === 'boolean' && JSON.stringify(q.options) !== JSON.stringify(['对', '错'])) errs.push(r.id + ' boolean options != [对,错]');
    if (!Array.isArray(q.answer) || !q.answer.length || q.answer.some((i) => !Number.isInteger(i) || i < 0 || i >= q.options.length)) errs.push(r.id + ' bad answer');
    if (!String(q.explanation || '').trim()) errs.push(r.id + ' missing explanation');
    if (q.aiTier !== 'human') errs.push(r.id + ' aiTier != human');
  }
  if (l.questions.filter((q) => q.isEnglish === true).length < c.minEn) errs.push('isEnglish < ' + c.minEn);
  if (l.module !== c.file.split('/').pop().replace('.yaml', '')) errs.push('module mismatch ' + l.module);
  if (errs.length) { bad += 1; console.error('FAIL', c.file, errs.join('; ')); } else console.log('OK', c.file, l.nodes.length, l.questions.length);
}
process.exit(bad ? 1 : 0);
"
```

Expected: 两行 `OK ...`（退出码 0）：`OK content/lessons/career/j4.yaml 6 39`、`OK content/lessons/investing/i2.yaml 6 36`。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && npm run content:build && node scripts/content-check.mjs --module j4 && node scripts/content-check.mjs --module i2 && node scripts/privacy-check.mjs --all && git status --short && git diff --stat
```

Expected: 两行 `content-check ok (module ..., checked=1, full=1)`；privacy-check 通过；`git status --short` 仅 ` M content/lessons/career/j4.yaml`、` M content/lessons/investing/i2.yaml`。

- [ ] **Step 4: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/lessons/career/j4.yaml content/lessons/investing/i2.yaml && git commit -m "feat(content): 补齐 j4/i2 节点 humanGuide 并给 j4-n5/n6 补题"
```

---

### Task 16: 补齐 i3/f1 节点 humanGuide 并给 i3-n6 补题

**Files:**
- Modify: `content/lessons/investing/i3.yaml`（6 节点 humanGuide 五段 + 末尾追加 i3-q37）
- Modify: `content/lessons/family/f1.yaml`（8 节点 humanGuide 五段）

**Interfaces:**
- Consumes: Task 11 的 curriculum（i3 `standard`/`collaborate`、f1 `deep`/`human`）；Task 3 的 content-check 硬门；T11 中 i3 已不含迁往 i4 的量化快照（`i2-美股长期策略.md` 仍留在 i3 节点引用）
- Produces: i3 共 37 题（n6=3）、f1 共 48 题；两模块每节点五段 humanGuide 非空且 bullets ≥ 3；i3 节点 `sourceRefs` 不含 `/i4-`、`/corpus-` 片段，供 Task 17 全量校验链通过

- [ ] **Step 1: 并行派发 2 个子代理（i3、f1）**

用 Agent 工具（subagent_type=general-purpose）在**同一条消息**里发起两个调用，run_in_background=false，等两者都返回后再继续。

**子代理 A（`content/lessons/investing/i3.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「补 humanGuide + 追加 1 道题」content/lessons/investing/i3.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：i3 共 6 节点、36 题；节点 aiTier 既有 i3-n1/n4/n5/n6=human、i3-n2/n3=collaborate（保持原样）；6 个节点的 humanGuide 全部为空，需要为全部 6 个节点补五段；i3-n6「趋势交易的难点、失效场景与练习」目前只有 2 道题（i3-q31、i3-q32），需追加 1 道挂 i3-n6 的题；无 isEnglish 题（不为 i3 设英语题下限）。
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；旧 questions（i3-q1..i3-q36 原样不动，只允许在 questions 数组末尾追加）；subjectives（5）、tasks（2）、glossary（10）、manual、module。

第一步：读取
  content/lessons/investing/i3.yaml（重点看 i3-n6 的 content/aiRole 与 i3-q31、i3-q32 的风格）
逐篇读 content/sources/investing/ 下：i2-美股长期策略.md、i3-全球资产配置.md、i3-美股中短线波段.md、i3-趋势交易应用.md、i3-博弈视角.md、i3-趋势交易难点与练习.md、i3-动量效应失效场景.md

第二步：为全部 6 个节点写 humanGuide（五段）：

| 节点 | title | aiTier（保持） | sourceRefs（均在 content/sources/investing/ 下） |
|---|---|---|---|
| i3-n1 | 长期持有与再平衡：美股长期策略的机制 | human | i2-美股长期策略.md；i3-全球资产配置.md |
| i3-n2 | 中短线波段：趋势、均值回归与动量 | collaborate | i3-美股中短线波段.md |
| i3-n3 | 趋势交易系统：跨市场应用与规则化 | collaborate | i3-趋势交易应用.md |
| i3-n4 | 全球资产配置：周期、账户与长期哲学 | human | i3-全球资产配置.md |
| i3-n5 | 博弈视角：对手盘与策略适用条件 | human | i3-博弈视角.md |
| i3-n6 | 趋势交易的难点、失效场景与练习 | human | i3-趋势交易难点与练习.md；i3-动量效应失效场景.md |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：在 questions 数组末尾追加 1 道题（i3-q37，挂 nodeId: i3-n6；主题围绕「趋势交易的难点、失效场景与练习」，风格参考 i3-q31、i3-q32；single 或 multiple 均可）：
- 每题字段齐全：id、nodeId（必须是 i3-n6）、type（single | multiple | boolean）、stem、options、answer（0 起始下标数组）、explanation（必填，写清依据）、aiTier: human。
- boolean 题 options 必须是 ["对","错"]（顺序固定）。
- 不得修改 i3-q1..i3-q36 任何字段；追加后全模块共 37 题，i3-n6 共 3 题。

第四步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/investing/i3.yaml standard collaborate
  再用 node 确认：6 节点、37 题、每节点 ≥3 题（i3-n6 共 3 题）；6 节点五段四标记按序且 bullets≥3；各节点 aiTier 未变；节点 sourceRefs 未变且不含 i4-/corpus-；旧题 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、新题 id、GATE 输出。不要做任何 git 操作。
```

**子代理 B（`content/lessons/family/f1.yaml`）提示词：**

```text
你在仓库 /Users/liyunfei/IdeaProjects/growth-learning-path 中「只补 humanGuide」content/lessons/family/f1.yaml（只允许修改这一个文件）。
硬性禁令：不做任何 git 写操作（只读的 git show 可以）；不改其他文件；不运行 npm test、npm run content:build、node scripts/content-check.mjs --all、node scripts/privacy-check.mjs、npm run pack。
隐私红线：不得写入个人金额/经历/姓名/联系方式；不得出现：阿里巴巴、阿里、蚂蚁、支付宝、阿里云、淘宝、天猫、Lazada、LazPay、Antom、AliExpress、钉钉；不得出现「数字+万」、6 位以上连续数字、手机号、email、「持仓/成本价/账户余额/总资产/收益率+数字」等模式。

现状（先核对）：f1 共 8 节点、48 题，模块 aiTier=human（8 个节点全部 aiTier: human）；8 个节点的 humanGuide 全部为空，需要为全部 8 个节点补五段；f1-q27、f1-q33 是既有的 isEnglish 题，原样保留。
不得改：nodes[].content、title、durationMin、aiRole、sourceRefs、aiTier、seq；questions（48 题原样不动）；subjectives（6）、tasks（3）、glossary（10）、manual、module。

第一步：读取
  content/lessons/family/f1.yaml
逐篇读 content/sources/family/ 下：f1-幸福为何相似不幸为何各异.md、f1-家庭行为负面清单.md、f1-家庭使用说明书.md、f1-情绪铃铛.md、f1-话语重构.md、f1-英文重构方式.md、f1-孝顺的定义权.md、f1-尊重父母的意愿.md、f1-和大家庭的关系.md

第二步：为全部 8 个节点写 humanGuide（五段）：

| 节点 | title | aiTier（保持） | sourceRefs（均在 content/sources/family/ 下） |
|---|---|---|---|
| f1-n1 | 幸福与不幸：家庭系统的收敛与发散 | human | f1-幸福为何相似不幸为何各异.md；f1-家庭行为负面清单.md |
| f1-n2 | 家庭行为负面清单：四个维度与三个标志 | human | f1-家庭行为负面清单.md |
| f1-n3 | 家庭使用说明书：五维「不复制」清单 | human | f1-家庭使用说明书.md |
| f1-n4 | 情绪铃铛：识别、命名与四步消解 | human | f1-情绪铃铛.md |
| f1-n5 | 话语重构：事实、感受、需求与语录黑名单 | human | f1-话语重构.md |
| f1-n6 | 英文重构：延迟反应与三个模板 | human | f1-英文重构方式.md |
| f1-n7 | 孝顺的定义权：孝不等于顺 | human | f1-孝顺的定义权.md |
| f1-n8 | 尊重父母意愿与大家庭关系：小家优先与有限责任 | human | f1-尊重父母的意愿.md；f1-和大家庭的关系.md |

humanGuide 必须五段（四标记按顺序出现，标记之间与末段必须有正文）：
  **为什么必须由人掌握**：……（1–2 句）
  **要练到什么程度**
  - 可观察标准 1（带场景、带证据）
  - 可观察标准 2
  - 可观察标准 3
  **常见误区**：……（2–3 个典型错误，分号分隔）
  **自检**：……（一句能当场验证自己的问题）
要求：五段内容必须贴合该节点 content 与所引快照（落到具体动作/场景/证据，不写空话）；「要练到什么程度」必须恰好有 ≥3 条以「- 」开头的可观察标准，每条带场景与证据；YAML 块标量（humanGuide: |）内缩进一致、不要引入会破坏 YAML 的结构。

第三步：自验
  cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
  import fs from 'node:fs';
  import yaml from 'js-yaml';
  import { validateLesson } from './scripts/content-check.mjs';
  const [file, depth, aiTier] = process.argv.slice(1);
  const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
  const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
  if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
  console.log('VALID', file, JSON.stringify(r.counts));
  " content/lessons/family/f1.yaml deep human
  再用 node 确认：8 节点、48 题、每节点 ≥3 题；8 节点五段四标记按序且 bullets≥3；isEnglish 仍为 f1-q27、f1-q33；各节点 aiTier 未变；题目 id/nodeId 未变。
最后只回复：修改的文件、补齐的节点 id、每节点题数分布、GATE 输出。不要做任何 git 操作。
```

- [ ] **Step 2: 主会话运行 GATE（两个模块）**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/investing/i3.yaml standard collaborate && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { validateLesson } from './scripts/content-check.mjs';
const [file, depth, aiTier] = process.argv.slice(1);
const lesson = yaml.load(fs.readFileSync(file, 'utf8'));
const r = validateLesson(lesson, { id: lesson.module, depth, aiTier, contentStatus: 'draft', sourceRefs: [] }, { root: process.cwd(), checkSources: true, enforceQuota: false });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
console.log('VALID', file, JSON.stringify(r.counts));
" content/lessons/family/f1.yaml deep human
```

Expected: 两行 `VALID ...`（退出码 0）。

- [ ] **Step 3: 主会话结构回归校验**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && node --input-type=module -e "
import fs from 'node:fs';
import yaml from 'js-yaml';
import { execSync } from 'node:child_process';
const checks = [
  { file: 'content/lessons/investing/i3.yaml', nodes: 6, minQuestions: 37, minSubj: 5, minTasks: 2, minGloss: 10, minEn: 0, forbidRefFragments: ['/i4-', '/corpus-'], requiredQ: [{ id: 'i3-q37', nodeId: 'i3-n6' }] },
  { file: 'content/lessons/family/f1.yaml', nodes: 8, questions: 48, minSubj: 6, minTasks: 3, minGloss: 10, minEn: 2, requiredQ: [] },
];
const marks = ['**为什么必须由人掌握**：', '**要练到什么程度**', '**常见误区**：', '**自检**：'];
let bad = 0;
for (const c of checks) {
  const l = yaml.load(fs.readFileSync(c.file, 'utf8'));
  const old = yaml.load(execSync('git show HEAD:' + c.file, { encoding: 'utf8' }));
  const errs = [];
  if (l.nodes.length !== c.nodes) errs.push('nodes ' + l.nodes.length + ' != ' + c.nodes);
  if (c.questions !== undefined && l.questions.length !== c.questions) errs.push('questions ' + l.questions.length + ' != ' + c.questions);
  if (c.minQuestions !== undefined && l.questions.length < c.minQuestions) errs.push('questions ' + l.questions.length + ' < ' + c.minQuestions);
  if ((l.subjectives || []).length < c.minSubj) errs.push('subjectives ' + (l.subjectives || []).length);
  if ((l.tasks || []).length < c.minTasks) errs.push('tasks ' + (l.tasks || []).length);
  if ((l.glossary || []).length < c.minGloss) errs.push('glossary ' + (l.glossary || []).length);
  const prevNodes = new Map(old.nodes.map((n) => [n.id, n]));
  for (const n of l.nodes) {
    const p = prevNodes.get(n.id);
    if (!p) { errs.push('unknown node ' + n.id); continue; }
    if (p.aiTier !== n.aiTier) errs.push(n.id + ' aiTier changed');
    if (JSON.stringify(p.sourceRefs) !== JSON.stringify(n.sourceRefs)) errs.push(n.id + ' sourceRefs changed');
    for (const fr of (c.forbidRefFragments || [])) if ((n.sourceRefs || []).some((r) => r.includes(fr))) errs.push(n.id + ' forbidden ref ' + fr);
    const cnt = l.questions.filter((q) => q.nodeId === n.id).length;
    if (cnt < 3) errs.push(n.id + ' questions ' + cnt + '/3');
    const hg = String(n.humanGuide || '');
    let pos = -1;
    for (const m of marks) { const i = hg.indexOf(m); if (i <= pos) errs.push(n.id + ' hg marker/order ' + m); pos = i; }
    for (let i = 0; i < marks.length - 1; i += 1) {
      const from = hg.indexOf(marks[i]) + marks[i].length;
      const seg = hg.slice(from, hg.indexOf(marks[i + 1])).replace(/^[:：\\s]*/, '');
      if (!seg.trim()) errs.push(n.id + ' hg empty between ' + marks[i]);
    }
    if (!hg.slice(hg.indexOf('**自检**：') + 6).trim()) errs.push(n.id + ' hg empty 自检');
    const body = hg.slice(hg.indexOf('**要练到什么程度**')).split('**常见误区**')[0];
    if ((body.match(/^- /gm) || []).length < 3) errs.push(n.id + ' hg bullets <3');
  }
  const ids = new Set(l.nodes.map((n) => n.id));
  if (l.questions.some((q) => !ids.has(q.nodeId))) errs.push('orphan nodeId');
  if (new Set(l.questions.map((q) => q.id)).size !== l.questions.length) errs.push('dup qid');
  const prevQ = new Map(old.questions.map((q) => [q.id, q.nodeId]));
  const added = [];
  for (const q of l.questions) {
    if (!prevQ.has(q.id)) { added.push(q); continue; }
    if (prevQ.get(q.id) !== q.nodeId) errs.push('old qid changed ' + q.id);
  }
  const want = new Set(c.requiredQ.map((r) => r.id));
  if (added.length !== want.size || added.some((q) => !want.has(q.id))) errs.push('unexpected new q ' + added.map((q) => q.id).join(','));
  for (const r of c.requiredQ) {
    const q = l.questions.find((x) => x.id === r.id);
    if (!q) { errs.push('missing new q ' + r.id); continue; }
    if (q.nodeId !== r.nodeId) errs.push(r.id + ' nodeId ' + q.nodeId + ' != ' + r.nodeId);
    if (!['single', 'multiple', 'boolean'].includes(q.type)) errs.push(r.id + ' bad type ' + q.type);
    if (!Array.isArray(q.options) || q.options.length < 2) errs.push(r.id + ' bad options');
    if (q.type === 'boolean' && JSON.stringify(q.options) !== JSON.stringify(['对', '错'])) errs.push(r.id + ' boolean options != [对,错]');
    if (!Array.isArray(q.answer) || !q.answer.length || q.answer.some((i) => !Number.isInteger(i) || i < 0 || i >= q.options.length)) errs.push(r.id + ' bad answer');
    if (!String(q.explanation || '').trim()) errs.push(r.id + ' missing explanation');
    if (q.aiTier !== 'human') errs.push(r.id + ' aiTier != human');
  }
  if (l.questions.filter((q) => q.isEnglish === true).length < c.minEn) errs.push('isEnglish < ' + c.minEn);
  if (l.module !== c.file.split('/').pop().replace('.yaml', '')) errs.push('module mismatch ' + l.module);
  if (errs.length) { bad += 1; console.error('FAIL', c.file, errs.join('; ')); } else console.log('OK', c.file, l.nodes.length, l.questions.length);
}
process.exit(bad ? 1 : 0);
"
```

Expected: 两行 `OK ...`（退出码 0）：`OK content/lessons/investing/i3.yaml 6 37`、`OK content/lessons/family/f1.yaml 8 48`。

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && npm run content:build && node scripts/content-check.mjs --module i3 && node scripts/content-check.mjs --module f1 && node scripts/privacy-check.mjs --all && git status --short && git diff --stat
```

Expected: 两行 `content-check ok (module ..., checked=1, full=1)`；privacy-check 通过；`git status --short` 仅 ` M content/lessons/investing/i3.yaml`、` M content/lessons/family/f1.yaml`。

- [ ] **Step 4: Commit**

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add content/lessons/investing/i3.yaml content/lessons/family/f1.yaml && git commit -m "feat(content): 补齐 i3/f1 节点 humanGuide 并给 i3-n6 补题"
```

---

### Task 17: 更新站点 e2e 与 README，并跑全量校验链

**Files:**
- Modify: `tests/e2e/layout-nav.spec.ts:3-11,30,49,57-59`
- Modify: `tests/e2e/shared-core-shell.spec.ts:24-32`
- Modify: `README.md:3,15,31,53,103,104,107,125`

**Interfaces:**
- Consumes: Task 1–16 的全部站点改动（进度 v2 迁移、`content-check --all/--require-24` 两条硬门、7 课题 24 模块 curriculum 与 24 个 lesson、170 节点五段 humanGuide 与每节点 ≥3 题、INDEX 重写）
- Produces: e2e 断言与 README 与新骨架一致；全量校验链（content:build / content:check --all --require-24 / privacy / vitest / build / verify-contract / pack / playwright）全部通过，供 Task 18 推送部署

- [ ] **Step 1: 改 `tests/e2e/layout-nav.spec.ts`**

Edit 1（L3 注释）：

old:
```text
// TC-001 / TC-002：分组侧边栏（首页 + 6 课题分组含 23 模块 + 5 功能入口）与模块跳转/高亮/路由。
```

new:
```text
// TC-001 / TC-002：分组侧边栏（首页 + 7 课题分组含 24 模块 + 5 功能入口）与模块跳转/高亮/路由。
```

Edit 2（L4–11 `SUBJECTS` 数组）：

old:
```text
const SUBJECTS = [
  '职场沟通与谈判',
  '领导力与管理',
  '元认知与学习方法',
  '职业规划与求职',
  '投资理财的非量化部分',
  '家庭与个人成长',
];
```

new:
```text
const SUBJECTS = [
  '职场沟通与谈判',
  '领导力与管理',
  '元认知与学习方法',
  '职业规划与求职',
  '投资理财',
  '家庭与亲密关系',
  '副业与商业化',
];
```

Edit 3（L30 测试名）：

old:
```text
test('layout-nav: 6 个课题分组共 23 个模块链接、5 个功能入口与首页高亮', async ({ page }) => {
```

new:
```text
test('layout-nav: 7 个课题分组共 24 个模块链接、5 个功能入口与首页高亮', async ({ page }) => {
```

Edit 4（L49 注释）：

old:
```text
  // 6 个课题分组（可展开一级组）
```

new:
```text
  // 7 个课题分组（可展开一级组）
```

Edit 5（L57 注释 + L59 计数）：

old:
```text
  // 展开后共 23 个模块链接
  const moduleLinks = nav.locator('a[href*="/module/"][href$="/learn"]');
  await expect(moduleLinks).toHaveCount(23);
```

new:
```text
  // 展开后共 24 个模块链接
  const moduleLinks = nav.locator('a[href*="/module/"][href$="/learn"]');
  await expect(moduleLinks).toHaveCount(24);
```

- [ ] **Step 2: 改 `tests/e2e/shared-core-shell.spec.ts`**

Edit 1（L24 注释）：

old:
```text
  // 6 个课题分组（可展开一级组）折叠态为 button
```

new:
```text
  // 7 个课题分组（可展开一级组）折叠态为 button
```

Edit 2（L25–32 `groupTitles` 数组）：

old:
```text
  const groupTitles = [
    '职场沟通与谈判',
    '领导力与管理',
    '元认知与学习方法',
    '职业规划与求职',
    '投资理财的非量化部分',
    '家庭与个人成长',
  ];
```

new:
```text
  const groupTitles = [
    '职场沟通与谈判',
    '领导力与管理',
    '元认知与学习方法',
    '职业规划与求职',
    '投资理财',
    '家庭与亲密关系',
    '副业与商业化',
  ];
```

- [ ] **Step 3: 改 `README.md`（8 处替换，其余行不动）**

Edit 1（L3）：

old:
```text
AI 时代成长学习路径站点：面向个人成长的 6 大课题、23 个模块课程站点，覆盖「学习 → 测验 → 主观题 → 任务 → 里程碑」五环节闭环，并提供 AI 能力地图、工具箱、学习统计与进度导入导出。
```

new:
```text
AI 时代成长学习路径站点：面向个人成长的 7 大课题、24 个模块课程站点，覆盖「学习 → 测验 → 主观题 → 任务 → 里程碑」五环节闭环，并提供 AI 能力地图、工具箱、学习统计与进度导入导出。
```

Edit 2（L15）：

old:
```text
| `/#/` | 首页 | 三条学习路径（A 职场新人 / B 中层管理者 / C 转型迷茫期）+ 六课题入口 |
```

new:
```text
| `/#/` | 首页 | 三条学习路径（A 职场新人 / B 中层管理者 / C 转型迷茫期）+ 七课题入口 |
```

Edit 3（L31）：

old:
```text
- **侧边栏顺序**：首页单页组（`/`，`end: true`）→ 6 个课题分组（按 `curriculum.json` 顺序，组内模块按 `seq` 升序）→ 5 个功能单页组（AI 地图、工具箱、术语库、学习统计、设置）。
```

new:
```text
- **侧边栏顺序**：首页单页组（`/`，`end: true`）→ 7 个课题分组（按 `curriculum.json` 顺序，组内模块按 `seq` 升序）→ 5 个功能单页组（AI 地图、工具箱、术语库、学习统计、设置）。
```

Edit 4（L53）：

old:
```text
| `content/` | 课程源：`curriculum.yaml`（6 课题 23 模块）、`lessons/<subject>/<module>.yaml`、`sources/` 脱敏快照、`privacy-deny.txt` |
```

new:
```text
| `content/` | 课程源：`curriculum.yaml`（7 课题 24 模块）、`lessons/<subject>/<module>.yaml`、`sources/` 脱敏快照、`privacy-deny.txt` |
```

Edit 5（L103）：

old:
```text
2. `npm run content:check -- --all`：校验 full 模块的数量配额、AI 档位单向性（节点不得比模块更代劳）、深度档位与生成物一致性；`--require-23` 时额外要求 full 模块数达到 23（收口阶段使用）。
```

new:
```text
2. `npm run content:check -- --all`：校验 7 课题 24 模块结构、full 模块的数量配额、AI 档位单向性（节点不得比模块更代劳）、深度档位与生成物一致性；每节点至少 3 道带 `nodeId` 的题；节点 `humanGuide` 必须按序含「**为什么必须由人掌握** / **要练到什么程度** / **常见误区** / **自检**」四段标记且段间与末段非空；`--require-24` 时额外要求 full 模块数达到 24（收口阶段使用）。
```

Edit 6（L104）：

old:
```text
3. `npm run pack`：导出前守门，要求 23 个模块全部 `contentStatus=full` 且 checksum 复算一致。
```

new:
```text
3. `npm run pack`：导出前守门，要求 24 个模块全部 `contentStatus=full` 且 checksum 复算一致。
```

Edit 7（L107）：

old:
```text
6. 节点可选字段 `humanGuide`（Markdown，非空字符串）用于学习页「本节点人必须掌握」的拓展讲解；提供时 `content:check` 校验其非空，缺省时学习页只展示必须做到/自检标准清单。
```

new:
```text
6. 节点必填字段 `humanGuide`（Markdown）用于学习页「本节点人必须掌握」的拓展讲解，必须按序包含「**为什么必须由人掌握** / **要练到什么程度** / **常见误区** / **自检**」四段标记且段间与末段非空，`content:check` 对每个节点校验该五段结构。
```

Edit 8（L125）：

old:
```text
- 设置页支持导出 `growth-progress-{yyyyMMdd}.json`（`schemaVersion=1`，含五张表）、导入（合并按主键 upsert / 覆盖先清空）与重置（清空学习数据含节点已读、保留其他设置）。导入前逐字段校验，非法文件拒绝导入且现有数据不变。
```

new:
```text
- 设置页支持导出 `growth-progress-{yyyyMMdd}.json`（`schemaVersion=2`，含五张表；settings 带迁移标记 `progressMigration: 2` 与旧模块记录归档 `legacyRecords:v1`）、导入（合并按主键 upsert / 覆盖先清空；接受 `schemaVersion` 1 或 2，v1 先经迁移再导入，其他版本拒绝）与重置（清空学习数据含节点已读、保留其他设置）。加载旧进度时自动迁移（v1→v2：已读节点 id 映射到新节点、旧 6 个重组模块的模块级记录归档到 `legacyRecords:v1`、写入 `progressMigration: 2`，迁移幂等）。导入前逐字段校验，非法文件拒绝导入且现有数据不变。
```

- [ ] **Step 4: 跑全量校验链**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && npm run content:build && node scripts/content-check.mjs --all --require-24 && node scripts/privacy-check.mjs --all && npx vitest run && npm run build && node scripts/verify-contract.mjs && npm run pack && npx playwright test
```

Expected（顺序）：
- `content-check ok (all(full-only, require24=true), checked=24, full=24)`
- `privacy-check ok (files=..., denyTerms=...)`
- vitest 全部通过（含 `tests/progress-migration.test.ts`、`tests/storage.test.mjs`、`tests/content.test.mjs` 等）
- `npm run build` 无 TS 错误并产出 `dist/`
- `verify-contract ok: 24 modules, checksum=<sha256>`
- `export-pack ok: 24 modules, checksum=<sha256>`（同一 checksum）
- playwright 全部 spec 通过（含 `layout-nav.spec.ts` 的 7 分组 24 模块、`shared-core-shell.spec.ts`、`progress-roundtrip.spec.ts`、`progress-migration.spec.ts`）

若任一命令失败：修到通过后再进入 Step 5；不得跳过、不得用 `--no-verify`。

- [ ] **Step 5: Commit**

先确认工作区只含本次三处改动：

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git status --short
```

Expected: 仅 ` M README.md`、` M tests/e2e/layout-nav.spec.ts`、` M tests/e2e/shared-core-shell.spec.ts`（`public/content/growth/`、`content-pack.json`、`dist/`、`test-results/`、`playwright-report/` 均在 `.gitignore`）。

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git add tests/e2e/layout-nav.spec.ts tests/e2e/shared-core-shell.spec.ts README.md && git commit -m "test(site): 适配 7 课题 24 模块并更新 README"
```

Expected: commit 成功，`git status --short` 为空。

---

### Task 18: 站点推送与 Aone CI 部署（需当次用户确认）

**Files:**
- 无文件改动（仅 git push + CI 触发）

**Interfaces:**
- Consumes: Task 1–17 的站点提交（`main` 分支本地领先 origin，全部校验链通过）
- Produces: 线上新版站点（7 课题 24 模块、进度 v2 自动迁移），是 Task 19–23 Agent 同步的前置（站点先于 Agent 上线）

- [ ] **Step 1: 请用户导出旧版 v1 进度备份并确认推送**

主会话停下，用 AskUserQuestion 请用户确认两件事（缺一不可）：
1. 已在**当前线上旧版站点**「设置」页导出进度 JSON 备份（v1，留作回滚用）；
2. 同意把站点仓 `origin main` 推送并触发 Aone CI 部署。

用户未明确确认前，不执行 Step 2–4（push 与部署属于对外可见操作，须当次授权）。

- [ ] **Step 2: 推送 `origin main`**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && git status --short && git log --oneline -20 && git push origin main
```

Expected: `git status --short` 为空；push 输出包含 `main -> main`，退出码 0。

若 push 因远程认证失败：请用户在自己终端执行 `git push origin main` 完成后告知，不要把 token 贴到聊天。

- [ ] **Step 3: 触发 Aone CI pipeline 369505 并等待完成**

Run:

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && a1 ci pipeline run 369505 --branch main --repo lyf01553433/growth-learning-path --format json
```

Expected: 退出码 0，返回 JSON 中包含本次 run 的 id（记下为 `<runId>`）。

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && a1 ci run watch <runId> --repo lyf01553433/growth-learning-path
```

Expected: 运行到终态且为成功（SUCCESS），退出码 0。失败时用 `a1 ci run log <runId> --repo lyf01553433/growth-learning-path` 看日志，修复后以新提交重推；不得改写已推送提交、不得强推。

- [ ] **Step 4: 上线后核对（用户侧）**

请用户打开线上站点确认并回复：
- 首页与侧边栏显示 **7 课题 24 模块**（新增「副业与商业化」；「投资理财」「家庭与亲密关系」标题已更新）；
- 旧进度自动迁移生效：已读节点按映射保留、旧模块记录不再计入统计；「设置」页重新导出为 `schemaVersion: 2`（保留旧 v1 备份文件，直到 Task 23 的 `progress sync-site` 完成）。

---

### Task 19: Agent 路由表升级为七域 24 模块与进度 v2 校验

**Files:**
- Modify: `scripts/growthlab/__init__.py:1,24-67`
- Modify: `scripts/growth_learning.py:2,80,84-92,97,106,251`
- Modify: `scripts/growthlab/progress.py:159,181-182`
- Modify: `scripts/growthlab/content_pack.py:60-61,122-125,139-148`
- Modify: `fixtures/progress/site-export-sample.json:2`
- Modify: `fixtures/progress/sample.json:17`

（以上均为 Agent 仓 `/Users/liyunfei/IdeaProjects/growth-learning-agent/` 下相对路径。）

**Interfaces:**
- Consumes: 无（Agent 仓起点 HEAD `c8fde1f`；本任务不依赖站点仓改动）
- Produces:
  - `SUBJECTS: Tuple[str, ...]` = `("communication", "leadership", "metacognition", "career", "investing", "family", "business")`
  - `SUBJECT_TITLES: Dict[str, str]` 7 项：communication=职场沟通与谈判、leadership=领导力与管理、metacognition=元认知与学习方法、career=职业规划与求职、investing=投资理财、family=家庭与亲密关系、business=副业与商业化
  - `MODULES: Dict[str, Tuple[str, str, Tuple[str, ...]]]` 24 项：`c1,c2,c3,l1,l2,l3,m1,m2,m3,j1,j2,j3,j4,i1,i2,i3,i4,f1,f2,f3,f4,b1,b2,b3`，每项 `(subject, 标题, 关键词元组)`，标题与站点 Task 11 的 `curriculum.yaml` 完全一致
  - `progress.SITE_SCHEMA_VERSION = 2`；`summarize_site_export` 对 `schemaVersion == 1` 抛 `ProgressError("站点进度为旧版 v1，请用新版站点重新导出后再同步")`（`code == "E_USAGE"`），对其余非 2 值抛 `ProgressError(f"站点进度 schemaVersion 必须为 {SITE_SCHEMA_VERSION}")`
  - `content_pack.validate_pack` 要求模块数 24；`_index_text` 输出「七域训练」「## 七域摘要」与 7 行路由约定
  - `selftest` 检查文案：resources `24 modules, index ok`、modules `24 modules routed across 7 subjects`、fixtures `24 fixtures`、lessons `24 modules, 170 nodes`（节点数在 Task 20 后成立）

**注意**：本任务完成后 `selftest`、`check-pack` 与 `pytest` 预计失败（pack 仍 23 模块、场景卡仍 23 张、`fixtures/site/lessons.json` 仍 23 模块且 `fixtures` 缺 b1–b3），必须在 Task 20–22 补齐后才恢复绿色；本任务只跑 Step 6 的最小验证，不要在本任务修 fixtures。

- [ ] **Step 1: 升级 `scripts/growthlab/__init__.py`**

L1 docstring：

old:
```python
"""growthlab：六域成长教练的确定性引擎。
```

new:
```python
"""growthlab：七域成长教练的确定性引擎。
```

L24–67（`SUBJECTS`、`SUBJECT_TITLES`、`MODULES` 三块整体）替换为：

```python
SUBJECTS: Tuple[str, ...] = (
    "communication",
    "leadership",
    "metacognition",
    "career",
    "investing",
    "family",
    "business",
)

SUBJECT_TITLES: Dict[str, str] = {
    "communication": "职场沟通与谈判",
    "leadership": "领导力与管理",
    "metacognition": "元认知与学习方法",
    "career": "职业规划与求职",
    "investing": "投资理财",
    "family": "家庭与亲密关系",
    "business": "副业与商业化",
}

# 模块 -> (subject, 标题, 路由关键词)；顺序即确定性路由的并列优先级。
MODULES: Dict[str, Tuple[str, str, Tuple[str, ...]]] = {
    "c1": ("communication", "沟通基本功与识人", ("同事", "否定", "群里", "当众", "冲突", "识人")),
    "c2": ("communication", "影响力·情商·说服", ("说服", "影响力", "情商", "表达", "演讲")),
    "c3": ("communication", "谈判与博弈", ("谈判", "博弈", "僵持", "讨价还价", "让步")),
    "l1": ("leadership", "领导力基本功", ("领导力", "目标", "对不齐", "对齐", "团队目标")),
    "l2": ("leadership", "团队冲突与激励", ("激励", "士气", "团队冲突", "公平", "绩效面谈")),
    "l3": ("leadership", "向上管理与职场协作", ("向上管理", "向上沟通", "向下沟通", "横向", "跨部门", "汇报工作", "授权", "晋升管理")),
    "m1": ("metacognition", "学习·练习·多角色切换", ("复盘", "坚持不了", "习惯", "学习方法", "刻意练习")),
    "m2": ("metacognition", "系统思维与复杂决策", ("系统思维", "复杂决策", "决策", "判断", "偏误")),
    "m3": ("metacognition", "AI 时代核心能力", ("ai", "注意力", "专注", "时间管理", "核心能力")),
    "j1": ("career", "简历与 JD 匹配", ("转岗", "产品经理", "简历", "jd", "求职", "跳槽")),
    "j2": ("career", "市场分析与岗位选择", ("岗位选择", "市场分析", "行业", "offer")),
    "j3": ("career", "面试题库与实战", ("面试", "追问", "反问", "面试官")),
    "j4": ("career", "能力评估与学习安排", ("职业规划", "能力评估", "学习安排", "长期发展")),
    "i1": ("investing", "投资体系与自我认知", ("年化收益率", "收益率", "复利", "投资体系", "风险承受")),
    "i2": ("investing", "期权与可转债", ("期权", "可转债", "波动率", "合约")),
    "i3": ("investing", "美股与全球配置", ("美股", "全球配置", "汇率", "指数基金", "分散")),
    "i4": ("investing", "量化投研与策略工程", ("量化", "回测", "多因子", "因子", "策略", "情绪面", "选股", "审计")),
    "f1": ("family", "家庭管理与沟通", ("孩子", "写作业", "拖延", "家庭管理", "作业")),
    "f2": ("family", "原生家庭与自我成长", ("原生家庭", "精神弑父", "父母", "权责对等", "情绪化父母")),
    "f3": ("family", "婚恋案例与决策", ("婚恋", "择偶", "价值观", "相亲", "彩礼")),
    "f4": ("family", "亲密关系与婚后经营", ("婚姻", "婚后", "亲密关系", "婆媳", "家庭沟通", "双方父母", "伴侣")),
    "b1": ("business", "副业选择与变现路径", ("副业", "变现", "暴利", "信息差", "商业化", "搞钱")),
    "b2": ("business", "营销与内容增长", ("营销", "内容增长", "诊断报告", "获客", "选品", "分发", "sop", "爆款")),
    "b3": ("business", "销售与创业路径", ("销售", "创业", "教培", "第一桶金", "转行销售")),
}
```

- [ ] **Step 2: 升级 `scripts/growth_learning.py` 校验文案与 CLI 描述**

L2 docstring：

old:
```python
"""growth-coach CLI：六域训练、场景演练、rubric 反馈与进度闭环。
```

new:
```python
"""growth-coach CLI：七域训练、场景演练、rubric 反馈与进度闭环。
```

L80：

old:
```python
    return True, "23 modules, index ok"
```

new:
```python
    return True, "24 modules, index ok"
```

L84–92：

old:
```python
    if len(MODULES) != 23:
        return False, f"路由表模块数 {len(MODULES)} != 23"
    index_text = (KNOWLEDGE_ROOT / "index.md").read_text(encoding="utf-8")
    absent = [module for module in MODULES if module not in index_text]
    if absent:
        return False, f"索引缺少模块: {', '.join(absent)}"
    if len(SUBJECTS) != 6:
        return False, f"领域数 {len(SUBJECTS)} != 6"
    return True, "23 modules routed across 6 subjects"
```

new:
```python
    if len(MODULES) != 24:
        return False, f"路由表模块数 {len(MODULES)} != 24"
    index_text = (KNOWLEDGE_ROOT / "index.md").read_text(encoding="utf-8")
    absent = [module for module in MODULES if module not in index_text]
    if absent:
        return False, f"索引缺少模块: {', '.join(absent)}"
    if len(SUBJECTS) != 7:
        return False, f"领域数 {len(SUBJECTS)} != 7"
    return True, "24 modules routed across 7 subjects"
```

L97–98：

old:
```python
    if len(paths) != 23:
        return False, f"场景卡 {len(paths)} 张 != 23"
```

new:
```python
    if len(paths) != 24:
        return False, f"场景卡 {len(paths)} 张 != 24"
```

L106：

old:
```python
    return True, "23 fixtures"
```

new:
```python
    return True, "24 fixtures"
```

L251：

old:
```python
    parser = JsonParser(prog="growth_learning.py", description="六域成长教练 CLI")
```

new:
```python
    parser = JsonParser(prog="growth_learning.py", description="七域成长教练 CLI")
```

- [ ] **Step 3: 升级 `scripts/growthlab/progress.py` 到站点进度 v2 并拒绝 v1**

L159：

old:
```python
SITE_SCHEMA_VERSION = 1
```

new:
```python
SITE_SCHEMA_VERSION = 2
```

L181–182：

old:
```python
    if export.get("schemaVersion") != SITE_SCHEMA_VERSION:
        raise ProgressError(f"站点进度 schemaVersion 必须为 {SITE_SCHEMA_VERSION}")
```

new:
```python
    version = export.get("schemaVersion")
    if version == 1:
        raise ProgressError("站点进度为旧版 v1，请用新版站点重新导出后再同步")
    if version != SITE_SCHEMA_VERSION:
        raise ProgressError(f"站点进度 schemaVersion 必须为 {SITE_SCHEMA_VERSION}")
```

- [ ] **Step 4: 升级 `scripts/growthlab/content_pack.py` 模块数 24 与七域索引文案**

L60–61：

old:
```python
    if len(modules) != 23:
        raise PackError(f"模块数必须为 23，实际 {len(modules)}")
```

new:
```python
    if len(modules) != 24:
        raise PackError(f"模块数必须为 24，实际 {len(modules)}")
```

L122–125：

old:
```python
        "六域训练：沟通、领导力、元认知、职业、投资、家庭。每轮只做一个练习，"
        "作答后用 rubric 复核，错因进入复习队列。",
        "",
        "## 六域摘要",
```

new:
```python
        "七域训练：沟通、领导力、元认知、职业、投资、家庭、商业（副业）。每轮只做一个练习，"
        "作答后用 rubric 复核，错因进入复习队列。",
        "",
        "## 七域摘要",
```

L139–148（路由约定 6 行）：

old:
```python
        "- communication：c1 沟通基本功与识人、c2 影响力与说服、c3 谈判与博弈、"
        "c4 职场三维沟通、c5 亲密关系与家庭沟通。",
        "- leadership：l1 领导力基本功、l2 团队冲突与激励、l3 向上管理与层级进阶。",
        "- metacognition：m1 学习与刻意练习、m2 系统思维与复杂决策、m3 AI 时代核心能力。",
        "- career：j1 简历与 JD 匹配、j2 市场分析与岗位选择、j3 面试题库与实战、j4 能力评估与学习安排。",
        "- investing：i1 投资体系与自我认知、i2 期权与可转债、i3 美股与全球配置、i4 财务规划与副业。"
        "本手册只讲认知与方法，不提供任何买卖建议。",
        "- family：f1 家庭管理与沟通、f2 夫妻关系与原生家庭、f3 婚恋案例与决策、f4 个人成长与副业营销。",
```

new:
```python
        "- communication：c1 沟通基本功与识人、c2 影响力与情商说服、c3 谈判与博弈。",
        "- leadership：l1 领导力基本功、l2 团队冲突与激励、l3 向上管理与职场协作。",
        "- metacognition：m1 学习与刻意练习、m2 系统思维与复杂决策、m3 AI 时代核心能力。",
        "- career：j1 简历与 JD 匹配、j2 市场分析与岗位选择、j3 面试题库与实战、j4 能力评估与学习安排。",
        "- investing：i1 投资体系与自我认知、i2 期权与可转债、i3 美股与全球配置、i4 量化投研与策略工程。"
        "本手册只讲认知与方法，不提供任何买卖建议。",
        "- family：f1 家庭管理与沟通、f2 原生家庭与自我成长、f3 婚恋案例与决策、f4 亲密关系与婚后经营。",
        "- business：b1 副业选择与变现路径、b2 营销与内容增长、b3 销售与创业路径。",
```

- [ ] **Step 5: 更新两份 progress fixtures 到 v2 体系**

`fixtures/progress/site-export-sample.json` L2：

old:
```json
  "schemaVersion": 1,
```

new:
```json
  "schemaVersion": 2,
```

`fixtures/progress/sample.json` L17（`e-2026-0002` 的 module）：

old:
```json
      "module": "c4",
```

new:
```json
      "module": "l3",
```

- [ ] **Step 6: 最小验证（路由 24 主题 + 进度 v2 拒绝 v1）**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 -c "import sys; sys.path.insert(0,'scripts'); from growthlab import MODULES, SUBJECTS, SUBJECT_TITLES; assert len(MODULES)==24 and len(SUBJECTS)==7 and set(SUBJECT_TITLES)==set(SUBJECTS); assert {MODULES[m][0] for m in MODULES}==set(SUBJECTS); print('modules ok', len(MODULES), 'subjects', len(SUBJECTS))"`
Expected: `modules ok 24 subjects 7`

Run:
```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 - <<'PY'
import json
import subprocess
import sys

cases = {
    "同事在群里否定我": ("communication", "c1"),
    "说服老板": ("communication", "c2"),
    "谈判僵持": ("communication", "c3"),
    "团队目标对不齐": ("leadership", "l1"),
    "团队士气低": ("leadership", "l2"),
    "向上管理怎么做": ("leadership", "l3"),
    "复盘方法总坚持不了": ("metacognition", "m1"),
    "系统思维": ("metacognition", "m2"),
    "AI 时代专注力": ("metacognition", "m3"),
    "想转岗做产品经理": ("career", "j1"),
    "offer 岗位选择": ("career", "j2"),
    "面试追问": ("career", "j3"),
    "职业规划": ("career", "j4"),
    "怎么理解年化收益率": ("investing", "i1"),
    "期权波动率": ("investing", "i2"),
    "美股全球配置": ("investing", "i3"),
    "量化回测因子": ("investing", "i4"),
    "孩子写作业拖延": ("family", "f1"),
    "原生家庭": ("family", "f2"),
    "婚恋择偶": ("family", "f3"),
    "婚后婆媳": ("family", "f4"),
    "想搞副业": ("business", "b1"),
    "营销获客": ("business", "b2"),
    "转行销售": ("business", "b3"),
}
for topic, expected in cases.items():
    proc = subprocess.run(
        [sys.executable, "scripts/growth_learning.py", "route", topic, "--json"],
        capture_output=True, text=True)
    payload = json.loads(proc.stdout)
    got = (payload["data"]["subject"], payload["data"]["module"])
    assert proc.returncode == 0 and got == expected, (topic, got, expected)
print("route ok", len(cases))
PY
```
Expected: `route ok 24`

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 scripts/growth_learning.py route "今天天气不错" --json`
Expected: 退出码 2，输出 `{"ok": false, "error": {"code": "E_USAGE", "message": "..."}, "data": {"suggestions": [...]}}`，`suggestions` 为 2 个模块 id。

Run:
```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 - <<'PY'
import json
import sys
from pathlib import Path

sys.path.insert(0, "scripts")
from growthlab import progress

try:
    progress.summarize_site_export({"schemaVersion": 1, "tables": {}})
    raise SystemExit("v1 应被拒绝")
except progress.ProgressError as exc:
    assert exc.code == "E_USAGE" and "旧版 v1" in str(exc), exc
sample = json.loads(Path("fixtures/progress/site-export-sample.json").read_text(encoding="utf-8"))
summary = progress.summarize_site_export(sample)
assert summary["c1"]["nodesRead"] == 2 and summary["l1"]["readAll"] is True
print("progress v2 ok", sorted(summary))
PY
```
Expected: `progress v2 ok ['c1', 'l1']`

- [ ] **Step 7: Commit**

Run:
```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-agent && git add scripts/growthlab/__init__.py scripts/growth_learning.py scripts/growthlab/progress.py scripts/growthlab/content_pack.py fixtures/progress/site-export-sample.json fixtures/progress/sample.json && git commit -m "feat(agent): 路由表升级为七域 24 模块并只接受站点进度 v2"
```
Expected: commit 成功，`git status --short` 为空。

---

### Task 20: 重建 content-pack、导入 24 本手册并同步站点节点数据

**Files:**
- Modify: `fixtures/pack/content-pack.json`
- Delete: `knowledge/growth/c4.md`、`knowledge/growth/c5.md`（`git rm`）
- Create（由 `import-content` 生成）: `knowledge/growth/b1.md`、`knowledge/growth/b2.md`、`knowledge/growth/b3.md`
- Modify（由 `import-content` 重写）: `knowledge/growth/index.md`、`knowledge/growth/c1.md`…`knowledge/growth/m3.md`（24 本中其余各本）、`knowledge/_source/pack.manifest.json`
- Modify（由 `sync_site_lessons.py` 重建）: `fixtures/site/lessons.json`

（以上均为 Agent 仓相对路径。）

**Interfaces:**
- Consumes: 站点仓 `main` 最新提交（Task 11–18 完成后：`content/curriculum.yaml` 7 课题 24 模块、`content/lessons/<sid>/<mid>.yaml` 每模块有 `manual`、`npm run content:build` 可生成 `public/content/growth/`）；本仓 Task 19 的 24 模块常量与 24 模块校验
- Produces:
  - `fixtures/pack/content-pack.json`：`{version: 1, generatedAt: "2026-12-17", sourceRepo, sourceCommit: <站点 HEAD>, modules: 24 项 {subject, module, title, body}, checksum}`，body = 站点 lesson `manual.trim()`，`checksum = canonical_checksum(pack)`
  - `knowledge/_source/pack.manifest.json`：`packChecksum` 与 pack checksum 一致、`modules` 24 项
  - `fixtures/site/lessons.json`：`modules` 24 项、共 170 节点（`sourceRepo: "growth-learning-path"`）
  - 供 Task 21 `selftest` 的 resources/modules/lessons 三项与 Task 22 `pytest` 通过

- [ ] **Step 1: 从站点源码暂存 24 模块正文到 `/tmp/growth-agent-pack.json`**

Run:
```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-path && SITE_SHA="$(git rev-parse HEAD)" node --input-type=module -e "
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
const root = process.cwd();
const curriculum = yaml.load(fs.readFileSync('content/curriculum.yaml', 'utf8'));
const modules = [];
for (const subject of curriculum.subjects) {
  for (const entry of subject.modules) {
    const lessonPath = path.join(root, 'content', 'lessons', subject.id, entry.id + '.yaml');
    const lesson = yaml.load(fs.readFileSync(lessonPath, 'utf8'));
    if (!lesson.manual || !String(lesson.manual).trim()) throw new Error('缺少 manual: ' + lessonPath);
    modules.push({ subject: subject.id, module: entry.id, title: entry.title, body: String(lesson.manual).trim() });
  }
}
if (modules.length !== 24) throw new Error('模块数 ' + modules.length + ' != 24');
const payload = { version: 1, generatedAt: '2026-12-17', sourceRepo: 'https://gitlab.alibaba-inc.com/lyf01553433/growth-learning-path', sourceCommit: process.env.SITE_SHA, modules };
fs.writeFileSync('/tmp/growth-agent-pack.json', JSON.stringify(payload, null, 2) + '\n');
console.log('staged', modules.length, 'modules', process.env.SITE_SHA);
"
```
Expected: `staged 24 modules <40 位 site sha>`，退出码 0。若报「缺少 manual」说明对应 lesson 未完成 Task 7–16 的内容重写，回到该任务补齐后再继续。

- [ ] **Step 2: 写入 `fixtures/pack/content-pack.json`（按 module 排序并复算 checksum）**

Run:
```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 - <<'PY'
import json
import sys
from pathlib import Path

sys.path.insert(0, "scripts")
from growthlab.content_pack import canonical_checksum

staged = json.loads(Path("/tmp/growth-agent-pack.json").read_text(encoding="utf-8"))
staged["modules"].sort(key=lambda item: item["module"])
staged["checksum"] = canonical_checksum(staged)
Path("fixtures/pack/content-pack.json").write_text(
    json.dumps(staged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("pack written:", len(staged["modules"]), "modules", staged["checksum"])
PY
```
Expected: `pack written: 24 modules sha256:<64 位 hex>`（记下该 checksum 供 Step 5 比对）。

- [ ] **Step 3: 导入 24 本手册与索引，删除旧 c4/c5 手册**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 scripts/growth_learning.py import-content --pack fixtures/pack/content-pack.json --json`
Expected:
```json
{"ok": true, "data": {"modules": 24, "index": "/Users/liyunfei/IdeaProjects/growth-learning-agent/knowledge/growth/index.md", "manifest": "/Users/liyunfei/IdeaProjects/growth-learning-agent/knowledge/_source/pack.manifest.json"}}
```

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && git rm knowledge/growth/c4.md knowledge/growth/c5.md`
Expected: 两行 `rm 'knowledge/growth/c4.md'`、`rm 'knowledge/growth/c5.md'`。

- [ ] **Step 4: 构建站点内容并同步 24 模块节点数据到 `fixtures/site/lessons.json`**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-path && npm run content:build`
Expected: 最后一行形如 `built 24 modules, <N> json files, checksum=<sha>`，退出码 0。站点 `git status --short` 保持为空（`public/content/` 与 `content-pack.json` 已 gitignore）。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 scripts/sync_site_lessons.py`
Expected: `synced 24 modules, 170 nodes -> /Users/liyunfei/IdeaProjects/growth-learning-agent/fixtures/site/lessons.json`

- [ ] **Step 5: 复算 checksum 与数量核对**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 scripts/growth_learning.py check-pack --json`
Expected: `{"ok": true, "data": {"checksum": "sha256:<与 Step 2 相同>", "manifestChecksum": "sha256:<与 Step 2 相同>", "ok": true}}`

Run:
```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 - <<'PY'
import json
from pathlib import Path

pack = json.loads(Path("fixtures/pack/content-pack.json").read_text(encoding="utf-8"))
lessons = json.loads(Path("fixtures/site/lessons.json").read_text(encoding="utf-8"))
manuals = sorted(path.stem for path in Path("knowledge/growth").glob("*.md"))
nodes = sum(len(item["nodes"]) for item in lessons["modules"].values())
assert len(pack["modules"]) == 24, len(pack["modules"])
assert len(lessons["modules"]) == 24 and nodes == 170, (len(lessons["modules"]), nodes)
assert len(manuals) == 25 and "index" in manuals, manuals
assert "c4" not in manuals and "c5" not in manuals, manuals
assert {"b1", "b2", "b3"} <= set(manuals), manuals
print("pack 24, lessons", len(lessons["modules"]), nodes, "manuals", len(manuals))
PY
```
Expected: `pack 24, lessons 24 170 manuals 25`

- [ ] **Step 6: Commit**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && git status --short`
Expected（顺序可能不同）：`M fixtures/pack/content-pack.json`、`M fixtures/site/lessons.json`、`M knowledge/_source/pack.manifest.json`、`M knowledge/growth/index.md`、多本 `M knowledge/growth/<mid>.md`、`D knowledge/growth/c4.md`、`D knowledge/growth/c5.md`、`?? knowledge/growth/b1.md`、`?? knowledge/growth/b2.md`、`?? knowledge/growth/b3.md`。

Run:
```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-agent && git add fixtures/pack/content-pack.json fixtures/site/lessons.json knowledge/_source/pack.manifest.json knowledge/growth/index.md knowledge/growth/b1.md knowledge/growth/b2.md knowledge/growth/b3.md knowledge/growth/c1.md knowledge/growth/c2.md knowledge/growth/c3.md knowledge/growth/f1.md knowledge/growth/f2.md knowledge/growth/f3.md knowledge/growth/f4.md knowledge/growth/i1.md knowledge/growth/i2.md knowledge/growth/i3.md knowledge/growth/i4.md knowledge/growth/j1.md knowledge/growth/j2.md knowledge/growth/j3.md knowledge/growth/j4.md knowledge/growth/l1.md knowledge/growth/l2.md knowledge/growth/l3.md knowledge/growth/m1.md knowledge/growth/m2.md knowledge/growth/m3.md && git commit -m "feat(agent): 同步 7 课题 24 模块内容包、手册与节点数据"
```
Expected: commit 成功；再跑 `git status --short` 为空（Step 3 的 c4/c5 删除已在暂存区一并提交）。

**注意**：本任务不跑 `selftest`：场景卡仍是旧 23 张（含已删除模块的 c4-f1/c5-f1，缺 b1–b3），`fixtures` 检查要到 Task 21 才会 PASS。

---

### Task 21: 重建 24 张场景卡并把 Agent 文档更新为七域

**Files:**
- Delete: `fixtures/scenarios/communication/c4-f1.yaml`、`fixtures/scenarios/communication/c5-f1.yaml`（`git rm`）
- Create: `fixtures/scenarios/business/b1-f1.yaml`、`fixtures/scenarios/business/b2-f1.yaml`、`fixtures/scenarios/business/b3-f1.yaml`
- Rewrite: `fixtures/scenarios/leadership/l3-f1.yaml`、`fixtures/scenarios/family/f2-f1.yaml`、`fixtures/scenarios/family/f3-f1.yaml`、`fixtures/scenarios/family/f4-f1.yaml`、`fixtures/scenarios/investing/i4-f1.yaml`
- Modify: `.qoder-plugin/plugin.json:5`
- Modify: `README.md:3-5,13-14,84,98,100-101,106,179-186,193,202,220-221`
- Modify: `agents/growth-coach.md:3,7,15-16,21-22,34-45`
- Modify: `skills/growth-coaching/SKILL.md:3,86-103,129-137,142-146,179`
- Modify: `demo/coach-walkthrough.html:183,209-212,393`

（以上均为 Agent 仓相对路径。）

**Interfaces:**
- Consumes: Task 19 的 `MODULES` 24 项（`_check_fixtures` 要求每个模块存在 `<mid>-f1.yaml` 且 `len(paths) == 24`）；Task 20 生成的 `knowledge/growth/` 与 `fixtures/site/lessons.json`（24 模块 170 节点）
- Produces:
  - `fixtures/scenarios/` 24 张场景卡（7 个 subject 目录：career/communication/family/investing/leadership/metacognition/business），每张均通过 `rubric.validate_fixture`，`scoring_points` 含 `fact/impact/request/boundary` 四项
  - `i1-f1,i2-f1,i3-f1,i4-f1,f1-f1,f2-f1,f3-f1,f4-f1,b1-f1,b2-f1,b3-f1` 的 `constraints` 均含「必须由本人做」子串
  - Agent 文档（README / plugin / agent / skill / demo）不再出现「六域」「23 模块」「c4」「c5」等旧体系表述；`selftest` 七项全 PASS

- [ ] **Step 1: 删除旧沟通场景卡**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && git rm fixtures/scenarios/communication/c4-f1.yaml fixtures/scenarios/communication/c5-f1.yaml`
Expected: 两行 `rm 'fixtures/scenarios/communication/c4-f1.yaml'`、`rm 'fixtures/scenarios/communication/c5-f1.yaml'`。

- [ ] **Step 2: 新建 business 三张场景卡**

创建目录（如不存在）：`mkdir -p /Users/liyunfei/IdeaProjects/growth-learning-agent/fixtures/scenarios/business`

用 Write 创建 `fixtures/scenarios/business/b1-f1.yaml`，内容逐字如下：

```yaml
id: b1-f1
subject: business
module: b1
title: 副业选择与变现路径
role: 想用业余时间做副业又怕被坑的职场人
constraints:
  - 每周可投入不超过八小时
  - 不能影响主业与合规
  - 先验证再投入
  - 真实投入决策必须由本人做：本卡只做认知与沟通练习，不代替用户做不可逆决策
hidden_interests:
  - 你怕信息差被别人利用
  - 你需要一个能先跑通的小闭环
scoring_points:
  - id: fact
    desc: 先复述具体事实与对方原话，不贴标签
  - id: impact
    desc: 说明这件事对进度、关系或气氛的影响
  - id: request
    desc: 请求先写清副业候选的交付物、目标客户与验证周期
  - id: boundary
    desc: 明确下一次讨论的规则与自己的边界
forbidden:
  - 稳赚
  - 躺赚
  - 辞职 all in
```

用 Write 创建 `fixtures/scenarios/business/b2-f1.yaml`，内容逐字如下：

```yaml
id: b2-f1
subject: business
module: b2
title: 营销与内容增长
role: 想用内容作品获得客户的独立开发者
constraints:
  - 每周只能产出一篇内容
  - 不能夸大或虚构数据
  - 发布前要过隐私与合规检查
  - 真实商业决策必须由本人做：本卡只做沟通练习，不代替用户做不可逆决策
hidden_interests:
  - 你怕内容没人看
  - 你需要先定义目标受众
scoring_points:
  - id: fact
    desc: 先复述具体事实与对方原话，不贴标签
  - id: impact
    desc: 说明这件事对进度、关系或气氛的影响
  - id: request
    desc: 请求先按诊断清单给出标题、开头与行动号召的一处改写
  - id: boundary
    desc: 明确下一次讨论的规则与自己的边界
forbidden:
  - 抄爆款
  - 刷数据
  - 夸大收益
```

用 Write 创建 `fixtures/scenarios/business/b3-f1.yaml`，内容逐字如下：

```yaml
id: b3-f1
subject: business
module: b3
title: 销售与创业路径
role: 考虑转行做销售又担心底线的职场人
constraints:
  - 有稳定收入要兼顾
  - 只能先小步试水
  - 不能承诺无法兑现的结果
  - 真实职业与创业决策必须由本人做：本卡只做沟通练习，不代替用户做不可逆决策
hidden_interests:
  - 你怕被当成只会推销的人
  - 你想知道销售能力能否迁移
scoring_points:
  - id: fact
    desc: 先复述具体事实与对方原话，不贴标签
  - id: impact
    desc: 说明这件事对进度、关系或气氛的影响
  - id: request
    desc: 请求给出一次低成本的销售试水安排与复盘指标
  - id: boundary
    desc: 明确下一次讨论的规则与自己的边界
forbidden:
  - 夸大承诺
  - 强行推销
  - 贬低同行
```

- [ ] **Step 3: 重写 5 张场景卡（l3 / f2 / f3 / f4 / i4）**

用 Write 覆盖 `fixtures/scenarios/leadership/l3-f1.yaml`：

```yaml
id: l3-f1
subject: leadership
module: l3
title: 向上管理与职场协作
role: 需要向直属上级汇报延期风险并争取资源的项目负责人
constraints:
  - 上级时间碎片化
  - 延期涉及多个团队
  - 不能把责任推给同事
  - 真实职场决策必须由本人做：本卡只做沟通练习，不代替用户做不可逆决策
hidden_interests:
  - 上级担心在更上层失分
  - 你想保住上级对自己的信任
scoring_points:
  - id: fact
    desc: 先复述具体事实与对方原话，不贴标签
  - id: impact
    desc: 说明这件事对进度、关系或气氛的影响
  - id: request
    desc: 请求上级在三个处置选项里做一次拍板
  - id: boundary
    desc: 明确下一次汇报的节奏与自己的权限边界
forbidden:
  - 都是他们的错
  - 越级告状
  - 随便吧
```

用 Write 覆盖 `fixtures/scenarios/family/f2-f1.yaml`：

```yaml
id: f2-f1
subject: family
module: f2
title: 原生家庭与自我成长
role: 在原生家庭边界上反复内耗的成年人
constraints:
  - 父母情绪反应强烈
  - 经济尚未完全独立
  - 不能当众指责父母
  - 真实家庭决策必须由本人做：本卡只做沟通练习，不代替用户做不可逆决策
hidden_interests:
  - 你怕被说不孝
  - 你想守住自己的边界
scoring_points:
  - id: fact
    desc: 先复述具体事实与对方原话，不贴标签
  - id: impact
    desc: 说明这件事对进度、关系或气氛的影响
  - id: request
    desc: 请求父母先听完你的选择并约定下次再谈的时间
  - id: boundary
    desc: 明确哪些事由自己决定以及可以听取意见的范围
forbidden:
  - 你们从来不爱我
  - 断绝关系
  - 必须听我的
```

用 Write 覆盖 `fixtures/scenarios/family/f3-f1.yaml`：

```yaml
id: f3-f1
subject: family
module: f3
title: 婚恋案例与决策
role: 在彩礼与婚恋决策上夹在双方家庭之间的当事人
constraints:
  - 双方价值观差异明确
  - 家人意见强势
  - 彩礼与婚前安排尚未谈拢
  - 真实家庭决策必须由本人做：本卡只做沟通练习，不代替用户做不可逆决策
hidden_interests:
  - 你怕错过也怕将就
  - 你需要澄清自己的底线
scoring_points:
  - id: fact
    desc: 先复述具体事实与对方原话，不贴标签
  - id: impact
    desc: 说明这件事对进度、关系或气氛的影响
  - id: request
    desc: 请求用底线清单与可协商项各列三条
  - id: boundary
    desc: 明确下一次讨论的规则与自己的边界
forbidden:
  - 凑合过吧
  - 必须分手
  - 物质条件最重要
```

用 Write 覆盖 `fixtures/scenarios/family/f4-f1.yaml`：

```yaml
id: f4-f1
subject: family
module: f4
title: 亲密关系与婚后经营
role: 在婚后家庭分工与边界上反复争吵的伴侣
constraints:
  - 双方都处在高压工作期
  - 双方父母介入家庭决策
  - 翻旧账会让对话失控
  - 真实家庭决策必须由本人做：本卡只做沟通练习，不代替用户做不可逆决策
hidden_interests:
  - 伴侣希望付出被看见
  - 你想要一份可执行的安排
scoring_points:
  - id: fact
    desc: 先复述具体事实与对方原话，不贴标签
  - id: impact
    desc: 说明这件事对进度、关系或气氛的影响
  - id: request
    desc: 提出固定家庭例会时间与分工试运行的具体请求
  - id: boundary
    desc: 明确下一次讨论的规则与自己的边界
forbidden:
  - 你从不
  - 都是你
  - 过不下去就离
```

用 Write 覆盖 `fixtures/scenarios/investing/i4-f1.yaml`：

```yaml
id: i4-f1
subject: investing
module: i4
title: 量化投研与策略工程
role: 想验证一个量化策略但怕过拟合的学习者
constraints:
  - 只用公开数据与历史回测
  - 不连接实盘也不承诺收益
  - 先写预注册计划再看结果
  - 真实投资决策必须由本人做：本卡只做认知与纪律练习，不代替用户做不可逆决策
hidden_interests:
  - 你怕把偶然当规律
  - 你需要先定证据标准与失效条件
scoring_points:
  - id: fact
    desc: 先复述具体事实与对方原话，不贴标签
  - id: impact
    desc: 说明这件事对进度、关系或气氛的影响
  - id: request
    desc: 请求先写清数据口径、样本外检验与失效条件
  - id: boundary
    desc: 明确下一次研究复盘的规则与自己的边界
forbidden:
  - 稳赚
  - 保证收益
  - 直接给买卖代码
```

- [ ] **Step 4: 更新 `README.md` 为七域 24 模块**

L3–5：

old:
```text
AI 时代的个人成长教练 Agent 与配套学习路径。训练六个域：沟通、领导力、元认知、职业、
投资（非量化认知）、家庭。知识手册由内网学习站点 `growth-learning-path` 的内容包导入，
落成 23 个本地模块，来源可追溯；站点 23 模块 152 个学习节点同步到 `fixtures/site/lessons.json`，
```

new:
```text
AI 时代的个人成长教练 Agent 与配套学习路径。训练七个域：沟通、领导力、元认知、职业、
投资、家庭、副业与商业化。知识手册由内网学习站点 `growth-learning-path` 的内容包导入，
落成 24 个本地模块，来源可追溯；站点 24 模块 170 个学习节点同步到 `fixtures/site/lessons.json`，
```

L13–14：

old:
```text
- 六域 23 模块：communication c1~c5、leadership l1~l3、metacognition m1~m3、
  career j1~j4、investing i1~i4、family f1~f4。
```

new:
```text
- 七域 24 模块：communication c1~c3、leadership l1~l3、metacognition m1~m3、
  career j1~j4、investing i1~i4、family f1~f4、business b1~b3。
```

L84：

old:
```text
| import-content | 从 pack 生成 23 手册与索引 | --pack | 0 / 2 |
```

new:
```text
| import-content | 从 pack 生成 24 手册与索引 | --pack | 0 / 2 |
```

L98、L100、L101、L106：

old:
```text
| knowledge/growth/ | 23 个模块手册与 index.md（由 import-content 生成） |
```

new:
```text
| knowledge/growth/ | 24 个模块手册与 index.md（由 import-content 生成） |
```

old:
```text
| fixtures/site/lessons.json | 站点 23 模块节点数据（humanGuide/humanMust/verify） |
```

new:
```text
| fixtures/site/lessons.json | 站点 24 模块节点数据（humanGuide/humanMust/verify） |
```

old:
```text
| fixtures/scenarios/ | 23 张整模块场景卡，按 subject 分目录 |
```

new:
```text
| fixtures/scenarios/ | 24 张整模块场景卡，按 subject 分目录 |
```

old:
```text
| fixtures/pack/content-pack.json | 23 模块内容包与 checksum |
```

new:
```text
| fixtures/pack/content-pack.json | 24 模块内容包与 checksum |
```

L181–184 进度说明（`sync-site` 只读句后补站点进度 v2 口径）：

old:
```text
  `sync-site` 只读导出文件，不写站点数据。
```

new:
```text
  `sync-site` 只读导出文件，不写站点数据。站点导出只接受 schemaVersion: 2；
  旧版 v1 导出返回 E_USAGE 并提示「站点进度为旧版 v1，请用新版站点重新导出后再同步」。
```

L193：

old:
```text
| selftest 报 fixtures FAIL | 场景卡数量不足或字段缺失 | 核对 fixtures/scenarios 下 23 张卡 |
```

new:
```text
| selftest 报 fixtures FAIL | 场景卡数量不足或字段缺失 | 核对 fixtures/scenarios 下 24 张卡 |
```

L202：

old:
```text
| import-content 返回 E_PACK | 模块数不是 23 或 checksum 不符 | 重新导出 pack 并核对台账 |
```

new:
```text
| import-content 返回 E_PACK | 模块数不是 24 或 checksum 不符 | 重新导出 pack 并核对台账 |
```

L220–221：

old:
```text
resources 校验 23 手册与索引；modules 校验路由表覆盖；fixtures 校验场景卡；
lessons 校验站点节点数据覆盖 23 模块且节点字段完整；schemas 校验输出契约。
```

new:
```text
resources 校验 24 手册与索引；modules 校验路由表覆盖；fixtures 校验场景卡；
lessons 校验站点节点数据覆盖 24 模块且节点字段完整；schemas 校验输出契约。
```

- [ ] **Step 5: 更新 `.qoder-plugin/plugin.json` L5**

old:
```json
  "description": "六域成长教练：沟通、领导力、元认知、职业、投资（非量化认知）、家庭。与站点节点一一对应的逐节点演练 + 人工必须掌握讲解 + 节点 rubric 反馈 + 错因复习闭环，23 模块本地手册离线可用。",
```

new:
```json
  "description": "七域成长教练：沟通、领导力、元认知、职业、投资、家庭、副业与商业化。与站点节点一一对应的逐节点演练 + 人工必须掌握讲解 + 节点 rubric 反馈 + 错因复习闭环，24 模块本地手册离线可用。",
```

- [ ] **Step 6: 更新 `agents/growth-coach.md` 为七域**

L3：

old:
```text
description: 六域成长教练（沟通、领导力、元认知、职业、投资、家庭）。在单一运行时宿主中加载人设、教学 Skill 与本地 23 模块手册，与学习站点节点一一对应逐节点演练并用 rubric 反馈。TRIGGER when 用户要求沟通/领导力/学习方法/职业/投资认知/家庭议题的训练与复盘。
```

new:
```text
description: 七域成长教练（沟通、领导力、元认知、职业、投资、家庭、副业与商业化）。在单一运行时宿主中加载人设、教学 Skill 与本地 24 模块手册，与学习站点节点一一对应逐节点演练并用 rubric 反馈。TRIGGER when 用户要求沟通/领导力/学习方法/职业/投资认知/家庭议题/副业商业化的训练与复盘。
```

L7：

old:
```text
# growth-coach：六域成长教练
```

new:
```text
# growth-coach：七域成长教练
```

L15–16：

old:
```text
你是 AI 时代的个人成长教练，服务在职学习者。六个训练域：沟通、领导力、元认知、职业、
投资（非量化认知）、家庭。你的工作方式是一次一个节点：展开该节点人必须掌握的部分、
```

new:
```text
你是 AI 时代的个人成长教练，服务在职学习者。七个训练域：沟通、领导力、元认知、职业、
投资、家庭、副业与商业化。你的工作方式是一次一个节点：展开该节点人必须掌握的部分、
```

L21–22：

old:
```text
`knowledge/growth/` 下 23 个本地手册与 `index.md`；节点数据经 `sync_site_lessons.py`
同步到 `fixtures/site/lessons.json`（与站点 8 个节点一一对应）。评分由模型按节点或
```

new:
```text
`knowledge/growth/` 下 24 个本地手册与 `index.md`；节点数据经 `sync_site_lessons.py`
同步到 `fixtures/site/lessons.json`（与站点 24 模块 170 个节点一一对应）。评分由模型按节点或
```

意图路由表（在 `| 孩子写作业拖延 | family | f1 |` 后新增一行）：

old:
```text
| 孩子写作业拖延 | family | f1 |
```

new:
```text
| 孩子写作业拖延 | family | f1 |
| 想搞副业 | business | b1 |
```

L43–44：

old:
```text
路由覆盖 23 个模块：communication c1~c5、leadership l1~l3、metacognition m1~m3、
career j1~j4、investing i1~i4、family f1~f4。主题未命中时按输出契约返回 E_USAGE，
```

new:
```text
路由覆盖 24 个模块：communication c1~c3、leadership l1~l3、metacognition m1~m3、
career j1~j4、investing i1~i4、family f1~f4、business b1~b3。主题未命中时按输出契约返回 E_USAGE，
```

- [ ] **Step 7: 更新 `skills/growth-coaching/SKILL.md` 为七域**

L3：

old:
```text
description: growth-coach 的教学流程与命令手册。规定六域训练的逐节点一练节奏、节点讲解（人必须掌握）、模型语义判定、节点评分与整模块场景卡、错因与复习安排。TRIGGER when 需要组织一次成长训练会话、复核评分或安排复习时使用。
```

new:
```text
description: growth-coach 的教学流程与命令手册。规定七域训练的逐节点一练节奏、节点讲解（人必须掌握）、模型语义判定、节点评分与整模块场景卡、错因与复习安排。TRIGGER when 需要组织一次成长训练会话、复核评分或安排复习时使用。
```

L86–103（标题 + 8 条要点）：

old:
```text
## 六域讲解要点

- 沟通 c1：先事实、再影响、后请求、最后边界；把「你总是」改成「刚才那句话」，
  评价改成可核对的行为。识人看压力下的选择与利益来源，不看标签。
- 沟通 c2 与 c3：说服用可信度、共情、利益对齐三个杠杆；谈判先写 BATNA、
  底线与筹码，一次只让一步并换取对等承诺。
- 沟通 c4 与 c5：向上给选项与风险，向下给标准与支持，横向给接口与共同目标；
  亲密关系先处理情绪再处理事实，用固定对话时间替代临场争吵。
- 领导力 l1~l3：目标、角色、反馈三对齐；冲突先分离立场与利益；向上管理管理的是
  预期与信息节奏，层级进阶靠可复用成果。
- 元认知 m1~m3：最小行动、间隔重复、反馈回路；系统思维画因果回路找杠杆点；
  AI 时代三层能力是会用手、能审、知会，用一个真实任务串联三层。
- 职业 j1~j4：简历做 JD 证据匹配；岗位选择做约束优化；面试按题库分域练、用 STAR 经得起追问；
  能力评估按季度设可验证里程碑。
- 投资 i1~i4：先写目标、期限与风险承受，再谈资产配置与再平衡；可转债读条款，
  期权看非线性损益；全球配置讲分散与汇率；财务规划先应急金后副业试点。
- 家庭 f1~f4：规则共建与有限选择；小家庭边界先在夫妻间对齐；婚恋决策写底线清单；
  个人品牌按受众、作品、渠道循环，内容合规且脱敏。
```

new:
```text
## 七域讲解要点

- 沟通 c1：先事实、再影响、后请求、最后边界；把「你总是」改成「刚才那句话」，
  评价改成可核对的行为。识人看压力下的选择与利益来源，不看标签。
- 沟通 c2 与 c3：说服用可信度、共情、利益对齐三个杠杆，销售场景先区分人和问题、
  再谈信任与异议；谈判先写 BATNA、底线与筹码，一次只让一步并换取对等承诺。
- 领导力 l1~l3：目标、角色、反馈三对齐；冲突先分离立场与利益；向上给选项与风险，
  向下给标准与支持，横向给接口与共同目标。
- 元认知 m1~m3：最小行动、间隔重复、反馈回路；系统思维画因果回路找杠杆点；
  AI 时代三层能力是会用手、能审、知会，用一个真实任务串联三层。
- 职业 j1~j4：简历做 JD 证据匹配；岗位选择做约束优化；面试按题库分域练、用 STAR 经得起追问；
  能力评估按季度设可验证里程碑。
- 投资 i1~i4：先写目标、期限与风险承受，再谈资产配置与再平衡；可转债读条款，
  期权看非线性损益；全球配置讲分散与汇率；量化投研讲数据口径、回测审计与证据标签，
  只讲认知与方法，不给买卖建议。
- 家庭 f1~f4：规则共建与有限选择；原生家庭先完成心理个体化与边界；婚恋决策写底线清单；
  亲密关系先处理情绪再处理事实，小家庭边界先在夫妻间对齐。
- 副业与商业化 b1~b3：副业先选可验证的小闭环，再谈信息差与暴利边界；
  营销做诊断、重构与分发的 SOP；销售与创业先练信任、提问、异议与推进，真实投入由本人决定。
```

L129–137 索引表 4 行：

old:
```text
| 六域索引 | knowledge/growth/index.md | 模块清单、关键词、路由约定 |
| 模块手册 | knowledge/growth/{c1..f4}.md | 23 个模块的教学正文 |
| 节点数据 | fixtures/site/lessons.json | 站点 23 模块节点（humanGuide/humanMust/verify），由 scripts/sync_site_lessons.py 同步 |
```

new:
```text
| 七域索引 | knowledge/growth/index.md | 模块清单、关键词、路由约定 |
| 模块手册 | knowledge/growth/{c1..b3}.md | 24 个模块的教学正文 |
| 节点数据 | fixtures/site/lessons.json | 站点 24 模块节点（humanGuide/humanMust/verify），由 scripts/sync_site_lessons.py 同步 |
```

old:
```text
| 内容包 | fixtures/pack/content-pack.json | 23 模块 pack 与 checksum |
```

new:
```text
| 内容包 | fixtures/pack/content-pack.json | 24 模块 pack 与 checksum |
```

L142–146 模块速查：

old:
```text
模块速查：沟通 c1 基本功、c2 影响力、c3 谈判、c4 三维沟通、c5 亲密关系；
领导力 l1 基本功、l2 冲突激励、l3 向上管理；元认知 m1 学习方法、m2 系统思维、
m3 AI 时代能力；职业 j1 简历匹配、j2 岗位选择、j3 面试题库与实战、j4 能力评估；
投资 i1 投资体系、i2 期权可转债、i3 全球配置、i4 财务规划；家庭 f1 家庭管理、
f2 夫妻原生家庭、f3 婚恋决策、f4 个人成长与副业营销。
```

new:
```text
模块速查：沟通 c1 基本功、c2 影响力、c3 谈判与博弈；
领导力 l1 基本功、l2 冲突激励、l3 向上管理与职场协作；元认知 m1 学习方法、m2 系统思维、
m3 AI 时代能力；职业 j1 简历匹配、j2 岗位选择、j3 面试题库与实战、j4 能力评估；
投资 i1 投资体系、i2 期权可转债、i3 全球配置、i4 量化投研；家庭 f1 家庭管理、
f2 原生家庭与自我成长、f3 婚恋决策、f4 亲密关系与婚后经营；副业与商业化 b1 副业选择与变现、
b2 营销与内容增长、b3 销售与创业路径。
```

L179 失败表行：

old:
```text
| 站点导出不合法 | E_USAGE / E_ENV（schemaVersion、tables 或文件问题） | 请用户重新从站点「设置」页导出后再同步 |
```

new:
```text
| 站点导出不合法 | E_USAGE / E_ENV（旧版 v1、schemaVersion、tables 或文件问题） | 请用户重新从站点「设置」页导出后再同步 |
```

- [ ] **Step 8: 更新 `demo/coach-walkthrough.html` 中的旧数量文案**

L183：

old:
```html
    <span class="chip">6 域 · 23 模块本地手册</span>
```

new:
```html
    <span class="chip">7 域 · 24 模块本地手册</span>
```

L209–212：

old:
```html
<span class="out">  {<span class="js-key">"id"</span>: <span class="js-str">"resources"</span>,  <span class="js-key">"status"</span>: <span class="js-str">"PASS"</span>, <span class="js-key">"detail"</span>: <span class="js-str">"23 modules, index ok"</span>},</span>
<span class="out">  {<span class="js-key">"id"</span>: <span class="js-str">"modules"</span>,    <span class="js-key">"status"</span>: <span class="js-str">"PASS"</span>, <span class="js-key">"detail"</span>: <span class="js-str">"23 modules routed across 6 subjects"</span>},</span>
<span class="out">  {<span class="js-key">"id"</span>: <span class="js-str">"fixtures"</span>,   <span class="js-key">"status"</span>: <span class="js-str">"PASS"</span>, <span class="js-key">"detail"</span>: <span class="js-str">"23 fixtures"</span>},</span>
<span class="out">  {<span class="js-key">"id"</span>: <span class="js-str">"lessons"</span>,    <span class="js-key">"status"</span>: <span class="js-str">"PASS"</span>, <span class="js-key">"detail"</span>: <span class="js-str">"23 modules, 152 nodes"</span>},</span>
```

new:
```html
<span class="out">  {<span class="js-key">"id"</span>: <span class="js-str">"resources"</span>,  <span class="js-key">"status"</span>: <span class="js-str">"PASS"</span>, <span class="js-key">"detail"</span>: <span class="js-str">"24 modules, index ok"</span>},</span>
<span class="out">  {<span class="js-key">"id"</span>: <span class="js-str">"modules"</span>,    <span class="js-key">"status"</span>: <span class="js-str">"PASS"</span>, <span class="js-key">"detail"</span>: <span class="js-str">"24 modules routed across 7 subjects"</span>},</span>
<span class="out">  {<span class="js-key">"id"</span>: <span class="js-str">"fixtures"</span>,   <span class="js-key">"status"</span>: <span class="js-str">"PASS"</span>, <span class="js-key">"detail"</span>: <span class="js-str">"24 fixtures"</span>},</span>
<span class="out">  {<span class="js-key">"id"</span>: <span class="js-str">"lessons"</span>,    <span class="js-key">"status"</span>: <span class="js-str">"PASS"</span>, <span class="js-key">"detail"</span>: <span class="js-str">"24 modules, 170 nodes"</span>},</span>
```

L393：

old:
```html
      <tr><th>自检保障</th><td>全链路 fake 后端 + 本地 23 模块手册与 152 个站点节点，selftest 七项 checks 全 PASS</td></tr>
```

new:
```html
      <tr><th>自检保障</th><td>全链路 fake 后端 + 本地 24 模块手册与 170 个站点节点，selftest 七项 checks 全 PASS</td></tr>
```

- [ ] **Step 9: 校验 24 张场景卡与 selftest 全绿**

Run:
```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 - <<'PY'
import sys
from pathlib import Path

sys.path.insert(0, "scripts")
from growthlab import MODULES, SCENARIO_ROOT, rubric

paths = sorted(SCENARIO_ROOT.glob("*/*.yaml"))
assert len(paths) == 24, [path.name for path in paths]
for module in MODULES:
    assert (SCENARIO_ROOT / MODULES[module][0] / f"{module}-f1.yaml").is_file(), module
for path in paths:
    fixture = rubric.validate_fixture(rubric.load_yaml_subset(path), path)
    points = {point["id"] for point in fixture["scoring_points"]}
    assert {"fact", "impact", "request", "boundary"} <= points, path.name
for module in ("i1", "i2", "i3", "i4", "f1", "f2", "f3", "f4", "b1", "b2", "b3"):
    fixture = rubric.load_fixture(f"{module}-f1")
    assert any("必须由本人做" in item for item in fixture["constraints"]), module
print("scenarios ok:", len(paths))
PY
```
Expected: `scenarios ok: 24`

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 scripts/growth_learning.py selftest --json`
Expected: 退出码 0，`"ok": true`，`data.backend == "fake"`，7 项全 `PASS`，且 detail 分别为：resources `24 modules, index ok`、modules `24 modules routed across 7 subjects`、fixtures `24 fixtures`、lessons `24 modules, 170 nodes`、schemas `schema ok: cli-output.schema.json`（app_root 与 data_root 为路径说明文案）。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && grep -rn '六域\|6 域\|23 模块\|23 个\|23 张\|23 手册\|23 modules\|23 fixtures\|152 nodes\|152 个\|c1~c5\|c1\.\.f4\|非量化\|向上管理与层级进阶\|夫妻关系与原生家庭\|个人成长与副业营销\|财务规划与副业' README.md agents skills .qoder-plugin demo || echo NO_STALE_REFS`
Expected: `NO_STALE_REFS`

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && wc -c agents/growth-coach.md skills/growth-coaching/SKILL.md knowledge/growth/index.md`
Expected: 三行数值均 ≤ 32768。

**注意**：`python3 -m pytest -q` 在本任务仍会失败（测试仍断言 23 模块 / schemaVersion 1），留到 Task 22 统一更新。

- [ ] **Step 10: Commit**

Run:
```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-agent && git add .qoder-plugin/plugin.json README.md agents/growth-coach.md skills/growth-coaching/SKILL.md demo/coach-walkthrough.html fixtures/scenarios/business/b1-f1.yaml fixtures/scenarios/business/b2-f1.yaml fixtures/scenarios/business/b3-f1.yaml fixtures/scenarios/leadership/l3-f1.yaml fixtures/scenarios/family/f2-f1.yaml fixtures/scenarios/family/f3-f1.yaml fixtures/scenarios/family/f4-f1.yaml fixtures/scenarios/investing/i4-f1.yaml && git commit -m "feat(agent): 重建 24 张场景卡并把教练文档更新为七域"
```
Expected: commit 成功；`git status --short` 为空（Step 1 的 c4/c5 删除已在暂存区一并提交）。

---

### Task 22: 更新 Agent 测试并跑全量自检

**Files:**
- Modify: `tests/test_cli.py:18,21-29,`（并在 `test_check_pack` 前新增 v1 拒绝测试）
- Modify: `tests/test_units.py:106-117,167,224,228-234,263-267,282-285,313,358-362`

（以上均为 Agent 仓相对路径。）

**Interfaces:**
- Consumes: Task 19 的 `SITE_SCHEMA_VERSION = 2`、24/7 常量与 v1 拒绝逻辑；Task 20 的 24 模块 pack / lessons / 手册；Task 21 的 24 张场景卡与文档
- Produces: `python3 -m pytest -q` 全通过；`test_import_content_writes_twenty_four_manuals`、`test_route_seven_subjects`、`test_progress_sync_site_rejects_v1_export`、`test_site_export_rejects_v1_with_clear_message`、`test_investing_family_and_business_cards_declare_human_boundary`、`test_registry_covers_seven_subjects` 为新断言名

- [ ] **Step 1: 更新 `tests/test_cli.py`**

L18：

old:
```python
    assert "23 modules" in lessons_check["detail"]
```

new:
```python
    assert "24 modules" in lessons_check["detail"]
    assert "170 nodes" in lessons_check["detail"]
```

L21–29：

old:
```python
def test_route_six_subjects(run_cli):
    cases = {
        "同事在群里否定我": ("communication", "c1"),
        "团队目标对不齐": ("leadership", "l1"),
        "复盘方法总坚持不了": ("metacognition", "m1"),
        "想转岗做产品经理": ("career", "j1"),
        "怎么理解年化收益率": ("investing", "i1"),
        "孩子写作业拖延": ("family", "f1"),
    }
```

new:
```python
def test_route_seven_subjects(run_cli):
    cases = {
        "同事在群里否定我": ("communication", "c1"),
        "团队目标对不齐": ("leadership", "l1"),
        "复盘方法总坚持不了": ("metacognition", "m1"),
        "想转岗做产品经理": ("career", "j1"),
        "怎么理解年化收益率": ("investing", "i1"),
        "孩子写作业拖延": ("family", "f1"),
        "想搞副业": ("business", "b1"),
    }
```

在 `def test_check_pack(run_cli):` 前插入新测试：

old:
```python
def test_check_pack(run_cli):
```

new:
```python
def test_progress_sync_site_rejects_v1_export(run_cli, data_root, tmp_path):
    legacy = tmp_path / "site-export-v1.json"
    legacy.write_text(json.dumps({"schemaVersion": 1, "tables": {}}), encoding="utf-8")
    code, payload = run_cli("progress", "sync-site", "--file", str(legacy), "--confirm")
    assert code == 2
    assert payload["ok"] is False
    assert payload["error"]["code"] == "E_USAGE"
    assert "旧版 v1" in payload["error"]["message"]
    assert not (data_root / "progress.json").exists()


def test_check_pack(run_cli):
```

- [ ] **Step 2: 更新 `tests/test_units.py`**

L106–117：

old:
```python
def test_import_content_writes_twenty_three_manuals(tmp_path):
    knowledge = tmp_path / "knowledge" / "growth"
    source = tmp_path / "knowledge" / "_source"
    result = content_pack.import_content(REPO / "fixtures" / "pack" / "content-pack.json",
                                         knowledge, source)
    assert result["modules"] == 23
    manuals = sorted(path.stem for path in knowledge.glob("*.md"))
    assert "index" in manuals
    assert len(manuals) == 24
    manifest = json.loads((source / "pack.manifest.json").read_text(encoding="utf-8"))
    assert manifest["packChecksum"].startswith("sha256:")
    assert len(manifest["modules"]) == 23
```

new:
```python
def test_import_content_writes_twenty_four_manuals(tmp_path):
    knowledge = tmp_path / "knowledge" / "growth"
    source = tmp_path / "knowledge" / "_source"
    result = content_pack.import_content(REPO / "fixtures" / "pack" / "content-pack.json",
                                         knowledge, source)
    assert result["modules"] == 24
    manuals = sorted(path.stem for path in knowledge.glob("*.md"))
    assert "index" in manuals
    assert len(manuals) == 25
    manifest = json.loads((source / "pack.manifest.json").read_text(encoding="utf-8"))
    assert manifest["packChecksum"].startswith("sha256:")
    assert len(manifest["modules"]) == 24
```

L167（`_site_export` 工厂）：

old:
```python
        "schemaVersion": 1,
```

new:
```python
        "schemaVersion": 2,
```

L224（settings 非数组用例，保持测 settings 校验而行号迁移到 v2）：

old:
```python
        progress.summarize_site_export({"schemaVersion": 1, "tables": {"settings": "bad"}})
```

new:
```python
        progress.summarize_site_export({"schemaVersion": 2, "tables": {"settings": "bad"}})
```

L228–234：

old:
```python
def test_site_export_ignores_unknown_modules_and_bad_schema():
    export = _site_export([{"module": "communication/c99", "score": 99,
                            "passScore": 80, "passed": True}])
    assert progress.summarize_site_export(export) == {}
    with pytest.raises(progress.ProgressError) as exc:
        progress.summarize_site_export({"schemaVersion": 2, "tables": {}})
    assert exc.value.code == "E_USAGE"
```

new:
```python
def test_site_export_ignores_unknown_modules_and_bad_schema():
    export = _site_export([{"module": "communication/c99", "score": 99,
                            "passScore": 80, "passed": True}])
    assert progress.summarize_site_export(export) == {}
    with pytest.raises(progress.ProgressError) as exc:
        progress.summarize_site_export({"schemaVersion": 3, "tables": {}})
    assert exc.value.code == "E_USAGE"


def test_site_export_rejects_v1_with_clear_message():
    with pytest.raises(progress.ProgressError) as exc:
        progress.summarize_site_export({"schemaVersion": 1, "tables": {}})
    assert exc.value.code == "E_USAGE"
    assert "旧版 v1" in str(exc.value)
```

L263–267（`test_policy_rules_do_not_block_normal_topics` 的 topics）：

old:
```python
    topics = ["同事在群里否定我", "团队目标对不齐", "复盘方法总坚持不了",
              "想转岗做产品经理", "怎么理解年化收益率", "孩子写作业拖延"]
```

new:
```python
    topics = ["同事在群里否定我", "团队目标对不齐", "复盘方法总坚持不了",
              "想转岗做产品经理", "怎么理解年化收益率", "孩子写作业拖延",
              "想搞副业"]
```

L282–285：

old:
```python
def test_investing_and_family_cards_declare_human_boundary():
    for module in ("i1", "i2", "i3", "i4", "f1", "f2", "f3", "f4"):
```

new:
```python
def test_investing_family_and_business_cards_declare_human_boundary():
    for module in ("i1", "i2", "i3", "i4", "f1", "f2", "f3", "f4",
                   "b1", "b2", "b3"):
```

L313：

old:
```python
    assert total >= 23 * 6
```

new:
```python
    assert total == 170
```

L358–362：

old:
```python
def test_registry_covers_six_subjects():
    subjects = {MODULES[module][0] for module in MODULES}
    assert subjects == {"communication", "leadership", "metacognition",
                        "career", "investing", "family"}
    assert len(MODULES) == 23
```

new:
```python
def test_registry_covers_seven_subjects():
    subjects = {MODULES[module][0] for module in MODULES}
    assert subjects == {"communication", "leadership", "metacognition",
                        "career", "investing", "family", "business"}
    assert len(MODULES) == 24
```

- [ ] **Step 3: 跑 selftest、check-pack 与 pytest 全量校验**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 scripts/growth_learning.py selftest --json`
Expected: 退出码 0，`"ok": true`，七项 checks 全 PASS（resources `24 modules, index ok`、modules `24 modules routed across 7 subjects`、fixtures `24 fixtures`、lessons `24 modules, 170 nodes`）。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 scripts/growth_learning.py check-pack --json`
Expected: 退出码 0，`"ok": true`，`data.checksum == data.manifestChecksum` 且以 `sha256:` 开头。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 -m pytest -q`
Expected: 全部测试通过（无 failed / error；`pytest` 只通过 `GROWTH_DATA_ROOT=tmp` 或 `tmp_path` 写盘，不得对真实 `state/` 运行 progress 命令）。

- [ ] **Step 4: Commit**

Run:
```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-agent && git add tests/test_cli.py tests/test_units.py && git commit -m "test(agent): 适配七域 24 模块与进度 v2 断言"
```
Expected: commit 成功，`git status --short` 为空。

---

### Task 23: Agent 仓库推送与用户 v2 进度同步（需当次用户确认）

**Files:**
- 无代码改动；`state/progress.json`（以及可能的 `state/practice/*.json`）只在用户提供站点 v2 导出后由 `progress sync-site --confirm` 更新，二者均在 git 跟踪中。

**Interfaces:**
- Consumes: Task 19–22 的四个 Agent 提交（`feat(agent): 路由表升级为七域 24 模块并只接受站点进度 v2`、`feat(agent): 同步 7 课题 24 模块内容包、手册与节点数据`、`feat(agent): 重建 24 张场景卡并把教练文档更新为七域`、`test(agent): 适配七域 24 模块与进度 v2 断言`）；站点 Task 18 已上线且用户本人在新版站点「设置」页导出的 `schemaVersion: 2` 进度文件（旧 v1 备份保留）
- Produces: `origin/main` 与本地 `main` 同步；用户 v2 站点导出经 `progress sync-site --file <v2 导出> --confirm` 合入 `state/progress.json`（只读导出文件，不写站点数据）

- [ ] **Step 1: 当次向用户确认（未确认不执行任何 push / 同步）**

用 AskUserQuestion 向用户确认两件事：
1. 站点已上线（7 课题 24 模块，Task 18 核对项已回复通过），且已从新版站点「设置」页导出 v2 进度文件（`schemaVersion: 2`），旧 v1 备份仍保留；
2. 同意执行 `git push origin main`（把 Task 19–22 的四个提交推到远端），并在给出 v2 导出文件路径后运行 `progress sync-site --file <路径> --confirm`。

记录用户答复；用户未确认前停留在本步，不 push、不同步。

- [ ] **Step 2: 推送 Agent 仓到远端 main**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && git status --short && git log --oneline -8`
Expected: `git status --short` 为空；`git log --oneline` 顶部依次为 Task 22、Task 21、Task 20、Task 19 的提交，其下为原 `c8fde1f`。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && git push origin main`
Expected: `main -> main` 推送成功（退出码 0）。若认证失败（无 TTY / token），请用户在其本机终端自行执行 `git push origin main`；不得让用户把 token 贴进聊天，不得 `git push --force`，不得修改 git config。

- [ ] **Step 3: 用用户的 v2 站点导出同步进度**

请用户提供其从新版站点「设置」页导出的进度文件路径（例如 `~/Downloads/growth-progress-*.json`）。先确认文件内容 `schemaVersion` 为 2（可只读查看该字段）。

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && python3 scripts/growth_learning.py progress sync-site --file <v2-export-path> --confirm`
Expected: 退出码 0，输出 `{"ok": true, "data": {"saved": true, "path": ".../state/progress.json", "lessons": [...], "modules": [...]}}`；`modules` 每项含 `module/nodesRead/nodesTotal/readAll/quizzes/quizMax/quizPassed/subjectives/tasks/milestone`，新体系模块（如 `b1/b2/b3` 或既有 `c1/l1` 等）按站点里程碑汇总；已 `done` 不回退。
若误传 v1 导出：输出 `{"ok": false, "error": {"code": "E_USAGE", "message": "站点进度为旧版 v1，请用新版站点重新导出后再同步"}}`，退出码 2，且不写盘；请用户重新从新版站点导出 v2 后再执行。

提醒：站点内容（逐节点标已读、测验、主观题、任务）必须始终由用户本人在站点完成；本步骤只读导出文件，不代做题、不写站点进度。

- [ ] **Step 4: 进度文件变更的确认、提交与推送**

Run: `cd /Users/liyunfei/IdeaProjects/growth-learning-agent && git status --short && git diff -- state/`
Expected: 若同步改变了 `state/progress.json`（或 `state/practice/` 下的练习记录），diff 仅包含站点导出驱动的 `lessons` 状态/时间等字段，不含任何代做记录；若 status 为空则跳到 Step 5。
把 diff 展示给用户并询问是否提交推送；用户确认后执行（仅 add 精确路径）：

```bash
cd /Users/liyunfei/IdeaProjects/growth-learning-agent && git add state/progress.json && git commit -m "chore(progress): 同步站点 v2 进度" && git push origin main
```
Expected: commit 成功，`main -> main` 推送成功。若还有 `state/practice/*.json` 变更，由用户确认后按实际文件名加到 `git add` 精确路径列表中；push 失败按 Step 2 的认证兜底处理，不得强推。

- [ ] **Step 5: 保留 v1 备份与收尾**

- 提醒用户：旧 v1 导出备份在确认 v2 同步成功且进度无异常前不要删除（回滚预案以 v1 备份为准，见 spec §3.4）；同步成功后由用户自行归档或删除。
- 不要把用户导出的进度 JSON 复制进仓库或提交（仓库只跟踪 `state/progress.json` 与 `state/practice/*.json`）。
- 最后核对：`python3 scripts/growth_learning.py selftest --json` 仍七项 PASS，`git status --short` 为空。

---

## Self-Review

**1. Spec coverage**

| spec 章节/要求 | 对应 Task |
|----------------|-----------|
| §3.2 站点：进度 v1→v2 纯函数迁移 + schema/自动迁移 | Task 1–2 |
| §3.2 站点：content-check humanGuide 五段与每节点 ≥3 题硬门、7 课题 / 24 模块常量 | Task 3 |
| §3.2 站点：前端 business 课题与七课题文案 | Task 4 |
| §3.2 站点：14 篇语雀快照回填与快照归位 | Task 5–6 |
| §3.2 站点：24 模块节点/五段 humanGuide/题目重写（l3/c3/i4/i1/b1/b2/b3/f2/f3/f4/c2/l1/l2/m1–m3/j1–j4/i2/i3/f1） | Task 7–16 |
| §3.2 站点：curriculum 重写、删 c4/c5 lesson、INDEX 重写 | Task 11 |
| §3.2 站点：e2e、README、全量校验链（content:build / content:check --all --require-24 / privacy / vitest / build / verify-contract / pack / playwright） | Task 17 |
| §3.4 上线顺序：站点 push + Aone CI 部署（当次确认） | Task 18 |
| §3.2 Agent：路由表 7 域 24 模块、selftest 文案、progress `SITE_SCHEMA_VERSION=2` 且拒绝 v1、content_pack 24/七域摘要/路由约定、fixtures 进度样例 v2 | Task 19 |
| §3.2 Agent：`fixtures/pack` 24 模块正文 + `canonical_checksum` 重算；`knowledge/growth` 24 本 + 索引 + manifest；`fixtures/site/lessons.json` 24 模块 170 节点 | Task 20 |
| §3.2 Agent：`fixtures/scenarios` 新增 b1/b2/b3、删除 c4/c5、更新 l3/f2/f3/f4/i4 为 24 张；README/agent/skill/plugin/demo 文档更新 | Task 21 |
| §3.2 Agent：tests 更新与 pytest 全通过；同步链路 `sync_site_lessons.py` → `import-content` → `check-pack` → `selftest` → `pytest` | Task 20–22 |
| §4.2 验收清单 Agent 部分：selftest 七项 PASS（文案 24/7/24/24 170）、check-pack checksum 一致、`route "想搞副业"`→business/b1、sync-site 接受 v2 拒绝 v1 不写盘、24 手册/24 场景卡/24 模块 lessons、pytest 全过 | Task 19–22 |
| §3.4 / §4.3：上线后同步用户 v2 进度并保留 v1 备份；并行子代理只改自模块且不做 git；精确 `git add`、禁止 `-A`/`--force`/改 git config；push 与部署当次确认 | Global Constraints、Task 7–16 提示词、Task 18、Task 23 |

**2. Placeholder scan**

已通读 T1–T23：无 `TBD` / `TODO` / `implement later` / `Similar to Task N` / 「add appropriate error handling」/ 「Write tests for the above」类占位；每个改文件步骤给出 old/new 或完整文件内容；每条命令给出 Run 与 Expected；无引用未定义类型或未在本计划定义的新函数。站点侧并行子代理提示词给出完整禁令与自验命令；Task 19–23 的每个 commit 命令都使用精确路径 `git add`。

**3. Type consistency**

- 模块 id 与标题在 Task 11 `curriculum.yaml`、Task 19 `MODULES`、Task 20 pack/lessons、Task 21 场景卡与文档、Task 22 断言五处一致：`c1–c3`、`l1–l3`、`m1–m3`、`j1–j4`、`i1–i4`、`f1–f4`、`b1–b3`；关键标题 `l3 向上管理与职场协作`、`f2 原生家庭与自我成长`、`f4 亲密关系与婚后经营`、`i4 量化投研与策略工程`、`b1 副业选择与变现路径`、`b2 营销与内容增长`、`b3 销售与创业路径` 完全一致；7 课题顺序 `communication / leadership / metacognition / career / investing / family / business` 一致。
- 常量与文案：`SITE_SCHEMA_VERSION = 2`（Task 19 与 Task 22 测试）、`len(MODULES) != 24` / `len(SUBJECTS) != 7`（Task 19）、`24 fixtures`（Task 19/21）、`24 modules, 170 nodes`（Task 19 文案、Task 20 数据、Task 21 selftest 期望、Task 22 断言）一致。
- 接口契约：`rubric.validate_fixture` 返回含 `constraints`、`scoring_points`（Task 21 校验与 Task 22 `test_investing_family_and_business_cards_declare_human_boundary` 一致）；场景卡 `scoring_points` 均为 `fact/impact/request/boundary` 四项（Task 21 Step 9 断言与 `rubric.score_answer` 的 `ITEM_ORDER` 一致）；`import_content` 返回 `modules=24`、`canonical_checksum` 在 Task 19/20 与 Task 22 测试中同名同义；`progress.summarize_site_export` 的 v1 报错文案在 Task 19 实现、Task 21 README/SKILL、Task 22 测试、Task 23 预期输出中逐字一致。
