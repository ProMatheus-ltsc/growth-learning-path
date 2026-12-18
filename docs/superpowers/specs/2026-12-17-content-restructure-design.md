# 内容体系重构设计：7 课题 / 24 模块 / 170 节点

> **历史文档（2026-12-18 注）**：本文是 2026-12-17 内容重构当时的设计稿；2026-12-18 已移除 i4 量化课（相关材料由独立的量化课程维护），现行骨架为 7 课题 / 22 模块 / 156 节点，以 `content/curriculum.yaml` 为准。正文保留当时的设计记录，不再回改。

- 日期：2026-12-17
- 状态：待用户审阅
- 涉及仓库：站点 `growth-learning-path`（内容源、前端、校验脚本）、Agent `growth-learning-agent`（路由表、内容包、fixtures、进度同步）
- 范围：全站 6 课题 23 模块 152 节点整体体检与顶层重切

## 0. 背景、目标与已确认决策

### 0.1 背景

语雀笔记此前按“一篇文档或一批文档 = 一个模块/一个节点”的方式进入站点，导致：

1. 顶层结构混乱：旧 `c4`（职场沟通）与旧 `l3`（向上管理）主题重叠；旧 `c5`（亲密关系与家庭沟通）挂在 `communication` 下，与 `family` 重复；旧 `family/f4`（个人成长与副业营销）混装营销、副业、核心能力三类内容；旧 `investing/i4`（财务规划与副业）只有 4 个节点且深度档为 overview。
2. 文档与节点绑定过死：节点正文出现“原文摘录块”，而不是把文档吸收进统一体例；同一篇文档被多个主题共用时只有一份副本、引用分散。
3. 存量体例不齐：152 个节点中仅 24 个有 `humanGuide`（其中 7 个章节不完整）、6 个节点不足 3 道题、2 个节点无来源快照、每模块 5–15 篇快照无节点引用。

### 0.2 目标

- 顶层重切为 7 课题 / 24 模块 / 170 节点（方案 C）。
- 所有用户文档吸收进课程节点，不再以“独立文档块”存在；快照只做可追溯原料，节点正文 + `humanGuide` 是唯一学习载体。
- 统一节点体例：每个节点 ≥1 篇真实快照来源、五段式 `humanGuide`、≥3 道带 `nodeId` 的题。
- 旧站点进度可无损迁移（已读进度映射、旧模块记录归档保留），Agent 与站点同步链路升级到 7 课题 24 模块。

### 0.3 已确认决策记录

| # | 决策点 | 结论 |
| --- | --- | --- |
| D1 | 最终形态 | 重组进课程节点（不保留独立文档区块） |
| D2 | 体检范围 | 全站 23 模块 |
| D3 | 顶层方案 | 方案 C：顶层重切（7 课题 / 24 模块 / 170 节点） |
| D4 | 新课题 | `business` 副业与商业化，含 `b1/b2/b3` 三个模块 |
| D5 | 命题密度 | 每个节点 ≥3 道带 `nodeId` 的题（content-check 硬门） |
| D6 | 迁移四件套 | ① 站点进度 schemaVersion 1→2 + 加载时自动迁移；② 6 个重组模块的旧模块级记录归档到 settings `legacyRecords:v1`；③ Agent 仅接受 v2 导出（v1 报明确错误）；④ content-check 新增两条硬门（≥3 题、humanGuide 五段） |
| D7 | 拆分节点读进度归属 | 只由主点继承：旧 `f4-n5`→`b1-n1`、`f4-n6`→`b2-n5`、`i4-n2`→`b1-n3`、`i4-n3`→`b1-n5`（拆出的次点不置已读） |
| D8 | `c3-和销售的关系.md` 归属 | 快照移至 `business/b3-和销售的关系.md`；谈判视角留 `c3-n7`，销售能力/岗位/创业内容进 `b3` |
| D9 | 重复快照去重 | 删除 `family/f4-核心能力清单.md`（与 `metacognition/m2-核心能力刻意训练清单：批判性思维、表达、自驱学习.md` 同源 `yuque_url` `ee0x2emhnb4fxzhy`），保留 `metacognition` 副本，`b2` 引用保留副本 |

---

## 1. 新骨架（7 课题 / 24 模块 / 170 节点）

### 1.1 总览

| 课题 id | 课题名称 | 模块 | 节点数 |
| --- | --- | --- | ---: |
| `communication` | 职场沟通与谈判 | c1, c2, c3 | 25 |
| `leadership` | 领导力与管理 | l1, l2, l3 | 24 |
| `metacognition` | 元认知与学习方法 | m1, m2, m3 | 18 |
| `career` | 职业规划与求职 | j1, j2, j3, j4 | 28 |
| `investing` | 投资理财（更名，去掉“的非量化部分”） | i1, i2, i3, i4 | 26 |
| `family` | 家庭与亲密关系（更名） | f1, f2, f3, f4 | 31 |
| `business` | 副业与商业化（新增） | b1, b2, b3 | 18 |
| 合计 | 7 | 24 | 170 |

所有模块 `passScore: 80`、`quizDrawSize: 10`、`contentStatus: full`；`curriculum.yaml` 的 `version` 更新为新日期 `2026-12-17`。

### 1.2 模块元数据表

| 课题 | 模块 | 标题 | depth | aiTier | weight | 节点 | 变更 |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| communication | c1 | 沟通基本功与识人 | deep | collaborate | 1.5 | 8 | 不变 |
| communication | c2 | 影响力·情商·说服 | deep | human | 1.5 | 8 | 不变 |
| communication | c3 | 谈判与博弈 | deep | human | 1.5 | 9 | n7 改名；新增 n9；sourceRefs 调整（见 2.3） |
| leadership | l1 | 领导力基本功 | deep | human | 1.5 | 8 | 不变 |
| leadership | l2 | 团队冲突与激励 | standard | human | 1 | 6 | 不变 |
| leadership | l3 | 向上管理与职场协作 | deep | collaborate | 1.5 | 10 | 由 standard 升 deep；旧 l3 与旧 c4 合并重组 |
| metacognition | m1 | 学习·练习·多角色切换 | standard | human | 1 | 6 | 不变 |
| metacognition | m2 | 系统思维与复杂决策 | standard | human | 1 | 6 | 收编去重后的「核心能力清单」来源 |
| metacognition | m3 | AI 时代核心能力 | standard | collaborate | 1 | 6 | 不变 |
| career | j1 | 简历与 JD 匹配 | deep | collaborate | 1.5 | 8 | 不变 |
| career | j2 | 市场分析与岗位选择 | standard | collaborate | 1 | 6 | 不变 |
| career | j3 | 面试题库与实战 | deep | human | 1.5 | 8 | j3-n2 补题 |
| career | j4 | 能力评估与学习安排 | standard | human | 1 | 6 | j4-n5/n6 补题 |
| investing | i1 | 投资体系与自我认知 | deep | human | 1.5 | 8 | n2 吸收旧 i4-n4；n8 吸收旧 i4-n1 |
| investing | i2 | 期权与可转债 | standard | collaborate | 1 | 6 | 不变 |
| investing | i3 | 美股与全球配置 | standard | collaborate | 1 | 6 | 5 篇量化文档移出至 i4；i3-n6 补题 |
| investing | i4 | 量化投研与策略工程 | standard | collaborate | 1 | 6 | 全新（corpus 12 篇 + 5 篇量化文档） |
| family | f1 | 家庭管理与沟通 | deep | human | 1.5 | 8 | 不变 |
| family | f2 | 原生家庭与自我成长 | standard | human | 1 | 10 | 重组（旧 f2 留 5 节点 + 新增 4 节点 + 旧 c5-n6） |
| family | f3 | 婚恋案例与决策 | standard | human | 1 | 7 | 旧 c5-n5 合并入 f3-n6；新增 n7 |
| family | f4 | 亲密关系与婚后经营 | standard | human | 1 | 6 | 新定位（旧 c5 4 节点 + 旧 f2-n1 + 新增 n1） |
| business | b1 | 副业选择与变现路径 | standard | collaborate | 1 | 6 | 新增（承旧 f4 副业 3 篇 + 旧 i4 副业 2 篇） |
| business | b2 | 营销与内容增长 | standard | delegate | 1 | 6 | 新增（承旧 f4 营销 6 篇） |
| business | b3 | 销售与创业路径 | standard | human | 1 | 6 | 新增（承 `和销售的关系` + 2 篇新增快照） |

> 模块 id 规则不变：`^[a-z][0-9]{1,2}$`；`code` 为 `C1`…`B3`。旧 `communication/c4`、`communication/c5` 两个模块删除（内容分别并入 l3 与 f2/f3/f4）。

### 1.3 变更模块节点清单

#### 1.3.1 `communication/c3` 谈判与博弈（8→9）

- c3-n1 ~ c3-n6、c3-n8：保持不变（节点正文中的“原文摘录块”按 2.1 规则清理）。
- c3-n7：改名「与销售/供应商谈：信任建立与区分人和问题」，只保留谈判视角（区分人和问题、信任建立、异议处理）；销售能力/岗位/创业内容移出到 `business/b3`。
- c3-n9（新）：「谈判刻意练习：低成本场景、赛前三个数字与复盘」。

#### 1.3.2 `leadership/l3` 向上管理与职场协作（6→10，合并旧 c4）

| 新 id | 标题 | 来源 |
| --- | --- | --- |
| l3-n1 | 向上管理原则：看局、留余地、少表态 | 旧 l3-n1 |
| l3-n2 | 读懂老板：目标、考核与压力源 | 旧 l3-n2 |
| l3-n3 | 向上汇报与预期管理：结论先行、坏消息与主动预判 | 旧 l3-n3 + 旧 c4-n1 + 旧 c4-n2 合并去重 |
| l3-n4 | 向下沟通：布置任务、反馈与授权 | 旧 c4-n3 |
| l3-n5 | 横向协作：没有职权时的影响力 | 旧 c4-n4 |
| l3-n6 | 面对沟通能力差的人：四类对象四套打法 | 旧 c4-n5 |
| l3-n7 | 向老板进阶：优势、短板与互补班子 | 旧 l3-n4 |
| l3-n8 | 向高管进阶：权力地图、可见贡献与三层底线 | 旧 l3-n5 |
| l3-n9 | 层级差异与权谋边界：三层领导与伦理红线 | 旧 l3-n6 |
| l3-n10 | 复盘与检查表：把向上/向下/横向沟通变成习惯 | 旧 c4-n6 |

#### 1.3.3 `investing/i1` 投资体系与自我认知（8，节点 id 不变）

- i1-n2「账户配置与投资分布」吸收旧 i4-n4（投资分布：三账户分仓与资金规则；快照 `i1-投资分布.md` 本就在 i1）。
- i1-n8「年度复盘与双轨制账务风险」吸收旧 i4-n1（财务规划：双轨制账务风险与四重隔离；快照 `i1-双轨制账务风险.md` 本就在 i1）。
- 其余 6 节点不变。

#### 1.3.4 `investing/i4` 量化投研与策略工程（全新 6 节点）

| 新 id | 标题 | 来源快照（nodeId 级 sourceRefs） |
| --- | --- | --- |
| i4-n1 | 股票数据解读与数据工程：口径、复权与因子数据 | `corpus-股票数据解读.md`、`corpus-中期量化研究工程附录.md` |
| i4-n2 | 情绪面数据与情绪周期：采集、指标与博弈 | `corpus-情绪面数据采集.md`、`corpus-A股情绪博弈与交易系统.md` |
| i4-n3 | A 股策略族：波段、月内与主升浪规则 | `corpus-A股中短线波段趋势.md`、`corpus-A股月内交易策略.md`、`corpus-A股主升浪S0规则.md`、`corpus-A股投资策略实战.md`、`i4-三维量化指标方案.md`、`i4-动量效应与BOLL均值回归.md`、`i4-基本面过滤与布林带均值回归.md`、`i4-美股波段具体策略.md`、`i4-银行股与BOLL策略.md` |
| i4-n4 | 多因子研究：文献证据与预注册计划 | `corpus-多因子文献综述.md`、`corpus-多因子预注册研究计划.md` |
| i4-n5 | 交易系统审计与回测口径 | `corpus-交易系统研究审计.md`、`corpus-中期量化研究工程附录.md` |
| i4-n6 | 研究边界、证据标签与能力圈 | `corpus-中期量化研究文档集.md`、`corpus-多因子预注册研究计划.md`、`corpus-中期量化研究工程附录.md` |

模块级 `sourceRefs` = 12 篇 `corpus-*.md` + 5 篇 `investing/i4-*.md`（共 17 篇，与原 12+5 一一对应，全部被至少一个节点引用）。

#### 1.3.5 `family/f2` 原生家庭与自我成长（6→10）

| 新 id | 标题 | 来源 |
| --- | --- | --- |
| f2-n1 | 父母是否爱自己：四个观察维度与三个补充视角 | 新增（快照回填：父母是否爱自己） |
| f2-n2 | 如何与不爱自己的父母相处：调整认知、设立边界与自我滋养 | 新增（快照回填：如何与不爱自己的父母相处） |
| f2-n3 | 精神弑父：完成心理个体化四步 | 新增（快照回填：精神弑父） |
| f2-n4 | 如何应对父母的情绪反应：稳情绪、温和坚定、守边界、自我保护 | 新增（快照回填：如何应对父母的情绪反应） |
| f2-n5 | 打压式家庭与情绪化父母：三明治话术与安全距离 | 旧 f2-n2 |
| f2-n6 | 原生家庭四种类型：流行分类的反驳与判断标准 | 旧 f2-n3 |
| f2-n7 | 原生家庭的风险机制与自救：余裕、参照物、认知失调 | 旧 f2-n4 |
| f2-n8 | 家庭中的权责对等：谁有权、谁担责、谁回馈 | 旧 f2-n5 |
| f2-n9 | 芒格三种危险心理结构：自洽感、局部聪明与身份防御 | 旧 f2-n6 |
| f2-n10 | 家庭边界：经济尚未独立时的自我边界 | 旧 c5-n6 |

#### 1.3.6 `family/f3` 婚恋案例与决策（6→7）

- f3-n1 ~ f3-n5：不变（彩礼谈判两条线、利益地图、系统思维、方案结构设计、大场与小场）。
- f3-n6「与父母沟通：把孝顺拆成价值观与表达方式」：保留 id，合并旧 c5-n5 内容（旧 c5-n5 = 与父母的沟通）。
- f3-n7（新）：「婚姻的法律与文化底座：东亚 vs 英美的家庭法差异」（快照回填：东亚与英美民法典区别）。

#### 1.3.7 `family/f4` 亲密关系与婚后经营（全新 6 节点）

| 新 id | 标题 | 来源 |
| --- | --- | --- |
| f4-n1 | 婚姻问题：四个挑战维度、婚前四项准备与健康婚姻三件事 | 新增（快照回填：婚姻问题） |
| f4-n2 | 婚后关系的变化：压力溢出与事务协商 | 旧 c5-n2 |
| f4-n3 | 家庭沟通五步循环：共情、沟通、边界、爱的言语、解决问题 | 旧 c5-n1 |
| f4-n4 | 婚后边界三线与家庭例会 | 旧 c5-n3 |
| f4-n5 | 婆媳关系：缓冲墙与物理边界 | 旧 c5-n4 |
| f4-n6 | 双方父母压力：先结盟，再设外部缓冲 | 旧 f2-n1 |

#### 1.3.8 `business/b1` 副业选择与变现路径（新增 6 节点）

| 新 id | 标题 | 来源 |
| --- | --- | --- |
| b1-n1 | 副业选择：少社交、能赚钱、不易被抄 | 旧 f4-n5 拆出 |
| b1-n2 | 信息差与暴利：暴利来源、坑人信号与类型选择 | 旧 f4-n5 拆出 + `暴利与坑人`、`暴利类型选择` |
| b1-n3 | 量化副业：主业筛选、合规边界与两条主线 | 旧 i4-n2 拆出 |
| b1-n4 | 量化副业：三个月最小闭环 | 旧 i4-n2 拆出 |
| b1-n5 | 内容副业：三平台飞轮与一份素材多次分发 | 旧 i4-n3 拆出 |
| b1-n6 | 内容副业：平台分工判断与 P0–P2 启动优先级 | 旧 i4-n3 拆出 |

#### 1.3.9 `business/b2` 营销与内容增长（新增 6 节点）

| 新 id | 标题 | 来源 |
| --- | --- | --- |
| b2-n1 | 营销技能栈与独立开发者最短路径 | 旧 f4-n1 |
| b2-n2 | 营销文优化 SOP：诊断、重构与质量门 | 旧 f4-n2 |
| b2-n3 | SOP 1.2 与诊断报告：发布后评分、对标与验收 | 旧 f4-n3 |
| b2-n4 | 分发、选品、获客与销售：四个概念的分工 | 旧 f4-n4 |
| b2-n5 | 营销×代码：自动化内容管线与数据工具 | 旧 f4-n6 拆出 |
| b2-n6 | 营销×投资：合规红线与核心能力边界 | 旧 f4-n6 拆出 |

#### 1.3.10 `business/b3` 销售与创业路径（新增 6 节点）

| 新 id | 标题 | 来源 |
| --- | --- | --- |
| b3-n1 | 销售的五项沟通能力：信任、提问、解释、异议、推进 | `b3-和销售的关系.md` |
| b3-n2 | 销售硬实力与岗位选型：学习、分析、自驱、节奏与试水 | `b3-和销售的关系.md` |
| b3-n3 | 教培销售进阶：K12 招生与咨询式销售的区别 | `b3-和销售的关系.md`、`b3-如何向教培销售进阶.md`（回填） |
| b3-n4 | 教育行业角色匹配与不违背底线的调整 | `b3-和销售的关系.md` |
| b3-n5 | 创业潜质与避雷形态 | `b3-和销售的关系.md` |
| b3-n6 | 三种创业路径与第一桶金 | `b3-和销售的关系.md`、`b3-未来路径选择.md`（回填） |

### 1.4 不变模块与遗留缺口（在 B3 统一补齐）

17 个节点 id 不变的模块：c1、c2、l1、l2、m1、m2、m3、j1、j2、j3、j4、i1、i2、i3、f1、f3（n1–n6 部分）、c3（n1–n8 部分）。其节点 id 与题目 id 一律不重排；新增题只追加（从模块现有最大题号 +1 继续）。

存量缺口（以现状扫描为准，B3 全量补齐）：

- `humanGuide`：152 个旧节点中 24 个有值（17 个五段完整；7 个不完整：c1-n4、c1-n5、c1-n6、c1-n7、c1-n8、c4-n6→l3-n10、c5-n6→f2-n10）。新骨架 170 节点 → 需新写 146 个、修 7 个 → 最终 170/170 五段完整。
- 命题密度 <3：j3-n2（1 题）、j4-n5（2 题）、j4-n6（1 题）、i3-n6（2 题）、l3-n2（2 题）、l3-n3（1 题）。其中 l3-n2/n3 随 l3 重组重建题目；其余 4 节点在现有题上追加到 ≥3。
- 无 `sourceRefs`：m2-n6、m3-n6（见 2.2 例外规则）。
- 节点唯一来源为占位快照的：按 B1 核查；若存在，则用同模块真实快照补引用（占位快照不得作为节点唯一 sourceRef）。

---

## 2. 文档归位与节点体例

### 2.1 归位规则（五条）

1. **一篇文档 = 一份快照**：快照文件唯一存放在 `content/sources/<subject>/<mid>-<标题>.md`，带 front-matter（`yuque_url / title / word_count / fetched_at`）。同一快照可被多个节点 `sourceRefs` 引用（如 `c2-影响力与说服.md` 被 c2 与 l3 引用），但不得复制成多份。
2. **吸收 ≠ 摘录**：节点 `content` 与 `humanGuide` 必须把文档内容重写成体系化知识；禁止在节点中出现“原文摘录块 / 文档原文块”。需清理的 7 个节点：c3-n1、c3-n2、c3-n3、c3-n5、c3-n7、c3-n8、c5-n6（新 f2-n10）。
3. **跨主题文档按主题拆分引用**：一篇文档内容跨越多个课题时，快照只存一份，各节点只吸收与本主题相关的部分。例：`b3-和销售的关系.md` 被 c3-n7（谈判视角：区分人和问题、异议）与 b3-n1~n6（销售能力、岗位、创业）共同引用。
4. **交叉引用同步更新**：节点正文中互指（如 c3-n1 的「本站展开位置」表、c2-n2 引用）随模块/节点改名同步；`sourceRefs` 路径随快照移动同步更新；模块 `desc` 同步更新。
5. **来源标签**：仅 m2-n6（复杂决策与信息过载）、m3-n6（能力金字塔与协作边界）两节点为「综合框架，非单篇原文」，在其正文标注；其余全部节点必须有真实快照来源。

### 2.2 统一节点模板

每个节点必须包含：

- `id`（`<mid>-n<seq>`，正则 `^[a-z][0-9]{1,2}-n[0-9]{1,2}$`）、`seq`（模块内 1..N 连续）、`title`、`durationMin`；
- `content`：4–6 条要点（Markdown）；
- `humanGuide`（五段，缺失即不合规）：
  1. `**为什么必须由人掌握**`
  2. 展开正文（第一节之后、第二节之前的正文段落，题材允许时含框架/步骤/例子）
  3. `**要练到什么程度**`
  4. `**常见误区**`
  5. `**自检**`
- `aiRole`：`aiDoes / humanMust / verify / prompt` 四字段齐全；
- `sourceRefs`：≥1 篇已存在快照（相对路径）。例外：仅 m2-n6、m3-n6 允许为空并标注「综合框架，非单篇原文」；占位快照不得作为唯一引用；
- 题目：该节点在模块 `questions` 中至少 3 道带 `nodeId` 的题（单选/多选/判断均可），题目 `id` 模块内唯一、格式 `<mid>-q<n>`。

content-check 新增两条硬门（实现于 `scripts/content-check.mjs`，`--all` 与默认都生效）：

1. 每个节点 `nodeId` 关联题数 ≥3（在现有“≥1”检查处加强）；
2. 每个节点 `humanGuide` 必须包含四个小节标记 `**为什么必须由人掌握**`、`**要练到什么程度**`、`**常见误区**`、`**自检**`，且四个标记之间各有非空正文（隐藏约束：标记之间非空即保证“展开正文”段存在）。

### 2.3 快照治理

#### 2.3.1 快照移动（git mv，保持单一副本）

| 旧路径 | 新路径 | 依据 |
| --- | --- | --- |
| `communication/c4-向上沟通.md` | `leadership/l3-向上沟通.md` | 旧 c4 → l3 |
| `communication/c4-向下沟通.md` | `leadership/l3-向下沟通.md` | 旧 c4 → l3 |
| `communication/c4-横向协作沟通.md` | `leadership/l3-横向协作沟通.md` | 旧 c4 → l3 |
| `communication/c4-面对沟通能力差的人怎么办.md` | `leadership/l3-面对沟通能力差的人怎么办.md` | 旧 c4 → l3 |
| `communication/c5-婚后关系.md` | `family/f4-婚后关系.md` | 旧 c5 → f4 |
| `communication/c5-婆媳关系处理.md` | `family/f4-婆媳关系处理.md` | 旧 c5 → f4 |
| `communication/c5-家庭沟通方法.md` | `family/f4-家庭沟通方法.md` | 旧 c5 → f4 |
| `communication/c5-实战-关于父母的沟通.md` | `family/f3-实战-关于父母的沟通.md` | 旧 c5-n5 → f3-n6 |
| `communication/c5-经济不独立时，如何平衡对与父母的依赖和自我边界的建立.md` | `family/f2-经济不独立时，如何平衡对与父母的依赖和自我边界的建立.md` | 旧 c5-n6 → f2-n10 |
| `communication/c3-和销售的关系.md` | `business/b3-和销售的关系.md` | D8 |
| `family/f4-营销技能.md` | `business/b2-营销技能.md` | 旧 f4 → b2 |
| `family/f4-营销文优化SOP.md` | `business/b2-营销文优化SOP.md` | 旧 f4 → b2 |
| `family/f4-SOP-1.2.md` | `business/b2-SOP-1.2.md` | 旧 f4 → b2 |
| `family/f4-诊断报告模版.md` | `business/b2-诊断报告模版.md` | 旧 f4 → b2 |
| `family/f4-分发选品获客.md` | `business/b2-分发选品获客.md` | 旧 f4 → b2 |
| `family/f4-营销代码投资.md` | `business/b2-营销代码投资.md` | 旧 f4 → b2 |
| `family/f4-副业选择.md` | `business/b1-副业选择.md` | 旧 f4 → b1 |
| `family/f4-暴利与坑人.md` | `business/b1-暴利与坑人.md` | 旧 f4 → b1 |
| `family/f4-暴利类型选择.md` | `business/b1-暴利类型选择.md` | 旧 f4 → b1 |
| `investing/i4-量化副业.md` | `business/b1-量化副业.md` | 旧 i4 → b1 |
| `investing/i4-理财副业.md` | `business/b1-理财副业.md` | 旧 i4 → b1 |
| `investing/i3-三维量化指标方案.md` | `investing/i4-三维量化指标方案.md` | i3 量化 → 新 i4 |
| `investing/i3-动量效应与BOLL均值回归.md` | `investing/i4-动量效应与BOLL均值回归.md` | i3 量化 → 新 i4 |
| `investing/i3-基本面过滤与布林带均值回归.md` | `investing/i4-基本面过滤与布林带均值回归.md` | i3 量化 → 新 i4 |
| `investing/i3-美股波段具体策略.md` | `investing/i4-美股波段具体策略.md` | i3 量化 → 新 i4 |
| `investing/i3-银行股与BOLL策略.md` | `investing/i4-银行股与BOLL策略.md` | i3 量化 → 新 i4 |
| `family/f4-核心能力清单.md` | 删除（D9 去重） | 与 metacognition 副本同源 |

不动：`investing/corpus-*.md` 12 篇（原地，成为新 i4 引用）、`investing/i0-投资理财总目录.md`（仅保留在 INDEX 作目录凭证，不入任何模块 sourceRefs）、`investing/i1-*.md`、`family/f1-*.md`、`family/f2-*.md`、`family/f3-*.md`、其余 c1/c2/c3/l1/l2/m*/j* 快照。

#### 2.3.2 回填 14 篇缺失快照

全部在书 `lyf01553433/kh7y6h`（URL 前缀 `https://aliyuque.antfin.com/lyf01553433/kh7y6h/`），通过 `yuque_get_doc_detail` 抓正文，按现有快照格式（front-matter + 快照说明 + 脱敏正文）落盘：

| 快照文件 | 语雀 slug | 归属节点 |
| --- | --- | --- |
| `communication/c3-具体能力.md` | `cu9u1gyk6xya8l8w` | c3 相关节点 |
| `communication/c3-包含内容.md` | `av4eq7yhgazwh93c` | c3 相关节点 |
| `communication/c3-短期内需要提升.md` | `pun8nyc5gneferi1` | c3 相关节点 |
| `communication/c3-补充技能.md` | `nkexkg23tq4wb689` | c3 相关节点 |
| `communication/c3-练习.md` | `qt8tenmlqal1a1t9` | c3 相关节点 |
| `communication/c3-如何锻炼.md` | `agtvp9g4r6ggp6x3` | c3-n9 |
| `business/b3-如何向教培销售进阶.md` | `kuihl83zy3h9tzn8` | b3-n3 |
| `business/b3-未来路径选择.md` | `dbu2ze02murpbzqz` | b3-n6 |
| `family/f2-精神弑父.md` | `ib6btll9kqgr2a8p` | f2-n3 |
| `family/f2-如何应对父母的情绪反应.md` | `bfqxo8gwstoq429u` | f2-n4 |
| `family/f2-父母是否爱自己.md` | `hclfgd5vl60vse2u` | f2-n1 |
| `family/f2-如何与不爱自己的父母相处.md` | `khgliv28q5bws7dg` | f2-n2 |
| `family/f3-东亚与英美民法典区别.md` | `rgchzq93va3eaoh7` | f3-n7 |
| `family/f4-婚姻问题.md` | `hlnxwrlz8ugelptn` | f4-n1 |

回填后 `communication/c3` 节点引用分配由 B2 写入：c3-n9 引 `c3-如何锻炼.md` 为主；c3 其余 5 篇按正文主题分配到对应节点（具体能力→c3-n1/n2、包含内容→c3-n1、短期内需要提升→c3-n3、补充技能→c3-n5/n7、练习→c3-n8/n9），保证 5 篇全部被至少一个节点引用。

#### 2.3.3 占位快照（9 篇，保留并标注）

以下快照为“原文为空占位”（仅“见幕布”等），保留登记信息，INDEX 标注「占位 / 原文为空」：

- `communication/c1-沟通能力.md`
- `communication/c2-影响与说服沟通.md`
- `communication/c2-同理心与情感智能.md`
- `communication/c2-情商提高指南.md`
- `leadership/l3-向下沟通.md`（移动后）
- `leadership/l3-横向协作沟通.md`（移动后）
- `leadership/l1-领导与协作.md`
- `leadership/l2-冲突管理.md`
- `leadership/l2-激励技巧.md`

规则：占位快照不得作为任何节点的唯一 `sourceRef`（见 2.1 规则 5 / 2.2）。

#### 2.3.4 INDEX 重写

`content/sources/INDEX.md` 重写为：

- 标题「语雀来源索引（教 7 课题 × 24 模块）」，更新日期与口径说明；
- 按 7 课题 × 24 模块分组列出全部快照：文件路径、语雀标题与链接、字数、状态标签（已快照 / 原文为空占位 / 新增回填 / 综合框架无原文）；
- 标注移动后的路径与去重删除记录；
- 与磁盘实际文件逐条一致（无遗漏、无失效路径）。

#### 2.3.5 curriculum.yaml 的 sourceRefs / desc 同步

- 各模块 `sourceRefs` 按移动/去重/新增后的最终快照路径重写；`i4` 为 17 篇；`i3` 移除 5 篇量化文档（保留 7 篇）；`c3` 加入 5+1 篇回填并移除 `b3-和销售的关系.md`；`l3` 并入旧 c4 相关快照（`l3-向上沟通.md` 等 + 原 l3 5 篇）；`f2/f3/f4/b1/b2/b3` 按归属列出。
- 各模块 `title/desc` 与 1.2 一致；`investing`、`family` 课题标题更新；新增 `business` 课题。

---

## 3. 迁移、兼容与校验改造

### 3.1 站点进度 schema v2 与自动迁移

#### 3.1.1 版本与入口

- `src/storage.ts`：`PROGRESS_SCHEMA_VERSION` 1→2；`exportAll` 永远导出 `schemaVersion: 2`（settings 中带迁移标记）；`parseProgressExport` 接受 `schemaVersion` 1 或 2（1 → 先迁移再导入，2 → 校验后导入）；其他版本拒绝。
- 新增 `src/lib/progressMigration.ts`：纯函数 `migrateProgress(tables: ProgressTables): { tables: ProgressTables; changed: boolean }`，不触达存储层，便于单测。
- 加载时自动迁移：应用读取进度后、渲染前调用 `migrateProgress`；若 `changed`，把迁移后的表写回（IndexedDB 与内存后端同路径）。幂等：settings 中存在 `progressMigration: 2` 时直接返回 no-op。

#### 3.1.2 readNodes 迁移表（仅旧 6 个重组模块）

旧键 `readNodes:<旧subject>/<旧mid>` 中的节点 id 按表映射到新键 `readNodes:<新subject>/<新mid>`；同一新节点被多条旧记录命中时取并集；未知节点 id 丢弃；旧键在映射后删除（同名键如 `leadership/l3`、`family/f2` 原地替换为映射后的值）。

| 旧键 | 旧节点 → 新节点 |
| --- | --- |
| `leadership/l3` | l3-n1→l3-n1；l3-n2→l3-n2；l3-n3→l3-n3；l3-n4→l3-n7；l3-n5→l3-n8；l3-n6→l3-n9 |
| `communication/c4` | c4-n1→l3-n3；c4-n2→l3-n3；c4-n3→l3-n4；c4-n4→l3-n5；c4-n5→l3-n6；c4-n6→l3-n10 |
| `communication/c5` | c5-n1→f4-n3；c5-n2→f4-n2；c5-n3→f4-n4；c5-n4→f4-n5；c5-n5→f3-n6；c5-n6→f2-n10 |
| `family/f2` | f2-n1→f4-n6；f2-n2→f2-n5；f2-n3→f2-n6；f2-n4→f2-n7；f2-n5→f2-n8；f2-n6→f2-n9 |
| `family/f4` | f4-n1→b2-n1；f4-n2→b2-n2；f4-n3→b2-n3；f4-n4→b2-n4；f4-n5→b1-n1（仅主点，D7）；f4-n6→b2-n5（仅主点，D7） |
| `investing/i4` | i4-n1→i1-n8；i4-n4→i1-n2；i4-n2→b1-n3（仅主点，D7）；i4-n3→b1-n5（仅主点，D7） |

其余 17 个未重组模块的 `readNodes` 键原样保留（settings 中其他键也不动）。

#### 3.1.3 模块级记录归档

- 6 个重组模块的旧模块键：`communication/c4`、`communication/c5`、`leadership/l3`、`family/f2`、`family/f4`、`investing/i4`。
- `quizRecords` / `subjectives` / `tasksRecords` 中 `module` 属于上述 6 键的记录，从各表移出，归档进 settings 键 `legacyRecords:v1`，值为 `{ quizRecords: [...], subjectives: [...], tasksRecords: [...] }`（与已有归档按 `id` 去重合并）。归档记录不参与学习统计/里程碑，但随导出文件一起迁移保留。
- `checkins` 原样保留（其 `modules` 中的旧模块键不会进入覆盖统计，因 `stats.ts` 以 `knownKeys` 过滤）。
- 未重组模块的记录不动。

#### 3.1.4 题目 id 防冲突

- 未重组模块：不重排已有题 id，只在末尾追加（`<mid>-q<max+1>` 起）。
- 重组/新增模块（l3、f2、f4、i4、b1、b2、b3）：题目 id 按新节点结构从头编号（`l3-q1` 起等）；旧模块记录已在 `legacyRecords:v1`，不与新题冲突。
- 所有题目必须带 `nodeId`；模块内题目 id 唯一（content-check 硬门）。

#### 3.1.5 备份与兼容

- 上线前用户手动导出一份旧 v1 进度 JSON 作为备份。
- 导入兼容：v1 导出文件可导入（自动迁移）；v2 导出文件正常导入。
- v2 导出示例：`{ schemaVersion: 2, exportedAt, tables: { settings: [...含 progressMigration: 2 与 legacyRecords:v1], quizRecords, subjectives, tasksRecords, checkins } }`。

### 3.2 Agent 侧改造

| 文件 | 改动 |
| --- | --- |
| `scripts/growthlab/__init__.py` | `SUBJECTS` 6→7（加 `business`）；`SUBJECT_TITLES` 加 `business: 副业与商业化`，`investing`→投资理财、`family`→家庭与亲密关系；`MODULES` 23→24：删 `c4`、`c5`；改 `l3/f2/f3/f4/i4` 的标题与关键词；加 `b1/b2/b3` |
| `scripts/growth_learning.py` | `selftest` 断言与文案 23→24、6→7：「24 modules, index ok」「24 modules routed across 7 subjects」「24 fixtures」等 |
| `scripts/growthlab/content_pack.py` | `len(modules) != 23` → `!= 24`；「六域摘要」→「七域摘要」；路由约定文本按新模块重写（删 c4/c5 描述，补 l3/f2/f3/f4/i4/b1/b2/b3 说明） |
| `scripts/growthlab/coach.py` | 不改（仅文本中提及 i1/f1/c1，无计数常量） |
| `scripts/growthlab/progress.py` | `SITE_SCHEMA_VERSION` 1→2；`summarize_site_export` 只接受 2，v1 抛 `ProgressError`（提示「站点进度为旧版 v1，请用新版站点重新导出后再同步」）；`_site_module_id` 自动支持 `business/*` |
| `scripts/sync_site_lessons.py` | 不改（按 curriculum 动态生成，自动纳入 business 与新节点） |
| `fixtures/scenarios/` | 24 个：新增 `business/b1-f1.yaml`、`business/b2-f1.yaml`、`business/b3-f1.yaml`；删除 `communication/c4-f1.yaml`、`communication/c5-f1.yaml`、`family/f4-f1.yaml`；更新 `leadership/l3-f1.yaml`、`family/f2-f1.yaml`、`family/f3-f1.yaml`、`family/f4-f1.yaml`（新定位）、`investing/i4-f1.yaml` |
| `fixtures/pack/content-pack.json` | 24 模块正文；更新 `generatedAt`、`sourceCommit`；用 `growthlab.content_pack.canonical_checksum(pack)` 重算 `checksum` |
| `knowledge/growth/<mid>.md` | 重新生成 24 本 + 索引 |
| `fixtures/site/lessons.json` | 由 `sync_site_lessons.py` 重建（24 模块 170 节点） |
| `state/progress.json` | 无需迁移（现仅含 c1 的 lesson/errors/reviews，全部模块键仍在） |
| `README.md` | 23→24、六域→七域、模块表与命令示例文案更新（行 5、13、84、98、100、101、106、193、202、220–221 等） |
| `tests/` | `test_cli.py`「23 modules」→24；`test_units.py` 中 23/6 断言 → 24/7；新增 progress sync v2 用例 |

同步链路：`sync_site_lessons.py` → `import-content --json` → `check-pack --json` → `selftest --json` → `pytest`。

### 3.3 站点构建/校验/schema/类型/UI 改造

| 文件 | 改动 |
| --- | --- |
| `content/curriculum.yaml` | 7 课题 24 模块 170 节点；version `2026-12-17`；元数据按 1.2；sourceRefs 按 2.3.5 |
| `content/lessons/<subject>/<mid>.yaml` | 24 个模块文件；`business/` 新建 3 个；删除 `communication/c4.yaml`、`communication/c5.yaml`；`family/f4.yaml` 重写为新定位 |
| `schemas/curriculum.schema.json` | subjects `minItems/maxItems` 6→7；subject.id enum 加 `business`；weight enum 保留 `[0.75, 1, 1.5]` |
| `schemas/content-pack.schema.json` | `maxItems` 23→24 |
| `scripts/export-pack.mjs` | `EXPECTED_MODULES` 23→24 |
| `scripts/content-check.mjs` | 硬编码 6→7、23→24；`--require-23`→`--require-24`；新增两条硬门（2.2：每节点 ≥3 道 nodeId 题；humanGuide 四标记+段间非空）；保留占位/来源/配额等既有校验 |
| `src/types.ts` | `SubjectId` 加 `'business'` |
| `src/App.tsx` | `SUBJECT_ICONS` 加 `business` 图标（其余 7 个课题图标键核对齐全） |
| `src/lib/subjectColor.ts` | `SUBJECT_COLORS` 加 `business` 颜色 |
| `src/pages/Home.tsx` | `PATH_PLANS` 重排：A `['m1','c1','l3','j1','j3','l1','c2','j4']`、B `['l1','l2','l3','c3','m2','i1','f1']`（旧 c4 与 l3 合并去重）、C `['m2','f2','f4','j4','j2','b1','m3']` |
| `src/storage.ts` | 3.1.1：版本 2、导入兼容 v1、加载自动迁移 |
| `src/lib/progressMigration.ts`（新） | 3.1.2–3.1.4 的纯函数迁移实现 |
| 测试 | `tests/storage.test.mjs` 版本断言更新；新增 `tests/progress-migration.test.ts`（见 4.2）；`tests/e2e/progress-roundtrip.spec.ts` 更新为 v2 并加迁移后导出/导入不变用例 |
| `README.md` | 「6 大课题、23 个模块」→「7 大课题、24 个模块」、「六课题」→「七课题」、23/6 相关行（3、15、25、31、53、103、104 等）与路由/体例说明更新 |

### 3.4 上线顺序与回滚

1. 用户导出旧 v1 进度 JSON 备份。
2. 站点内容 + 代码 + 迁移一次提交推送，Aone CI 部署上线。
3. 用户首次打开新站点：自动迁移（readNodes 映射、旧模块记录归档、写 `progressMigration: 2`）。
4. Agent 改造提交推送后，用户在设置页重新导出 v2 进度，执行 `python3 scripts/growth_learning.py progress sync-site --file <v2 导出> --confirm`。
5. 回滚预案：回退站点构建到旧提交；旧版前端可用 v1 备份文件导入恢复。迁移为一次性改写（旧键删除、新键写入），回滚后以 v1 备份为准。

---

## 4. 实施批次与验收

### 4.1 批次（依赖：B0 → B1 → B2 / B3 → B4 → B5 → B6）

| 批次 | 内容 | 主要文件 | 完成判定 |
| --- | --- | --- | --- |
| **B0 底座** | curriculum.yaml 新骨架（7/24/170 元数据+sourceRefs）；schemas；export-pack；content-check 计数与两条新硬门；types/App/subjectColor/Home；progressMigration + storage v2 + 单测 | 站点代码与 schema；不改节点正文 | `npm run build`、单测通过；content-check 在存量内容上仅报预期的缺口类错误 |
| **B1 快照治理** | 14 篇回填抓取落盘；9 篇占位标注；去重删除；2.3.1 全部移动（git mv）；corpus/i3 量化归位；i0 仅 INDEX；INDEX 重写；节点 sourceRefs 路径与交叉引用更新；隐私扫描 | `content/sources/**`、`content/sources/INDEX.md`、各 `lessons/*.yaml` 的 sourceRefs 路径、`curriculum.yaml` | 快照与 INDEX 一致；无非预期未引用快照（除 i0）；隐私扫描通过 |
| **B2 变更模块内容** | l3、f2、f3(n6/n7)、f4、i4、i1(n2/n8)、b1–b3、c3(n7 改写+n9) 的节点 content/humanGuide/aiRole 重写与重建题目；清理 7 个节点的原文摘录块 | `content/lessons/{communication/c3, leadership/l3, family/f2|f3|f4, investing/i1|i4, business/b1|b2|b3}.yaml`；删 c4/c5 yaml | 每批 2–3 模块并行子代理；完成后该模块 `content:check` 仅剩存量缺口；节点五段 humanGuide、≥3 题达标 |
| **B3 存量体例补齐** | 17 个未重组模块：补齐 146 个节点 humanGuide（五段）+ 修 7 个不完整 + 4 节点补题 + 占位唯一引用修正；清理原文摘录块（如还有） | 其余 lessons yaml | 全站 170/170 五段 humanGuide、170/170 ≥3 题、sourceRefs 合规 |
| **B4 校验与测试** | content:build / content:check --all / privacy:check / vitest / Playwright（含 progress-roundtrip v2 + 迁移用例）/ verify-contract / pack；新增 `progress-migration.test.ts`；更新 storage/e2e 测试 | `tests/**`、`scripts/**` | 全部命令绿；export-pack 24 模块 checksum 复算一致 |
| **B5 站点部署** | 精确路径 add → commit → push `origin main` → Aone CI pipeline 369505（`--branch main --repo lyf01553433/growth-learning-path`）→ watch | 站点仓库 | CI SUCCESS；线上首页 7 课题 24 模块；旧进度自动迁移；导出 v2 |
| **B6 Agent 同步** | 3.2 全部改动：路由表/内容包/fixtures/knowledge/README/tests/progress.py v2；`import-content` → `sync_site_lessons` → `check-pack` → `selftest` → `pytest`；精确路径 commit + push；用户 `progress sync-site --file <v2> --confirm` | Agent 仓库 | `check-pack` 24 模块 checksum 一致；selftest「24 modules routed across 7 subjects」「24 fixtures」；pytest 全绿；v2 同步成功、v1 明确报错 |

### 4.2 验收清单

#### 站点

- [ ] `curriculum.yaml`：7 课题 / 24 模块 / 170 节点；`version: "2026-12-17"`；模块 id 正则与题 id 唯一性通过。
- [ ] 170/170 节点 `humanGuide` 五段完整（四标记 + 段间非空）。
- [ ] 170/170 节点 ≥3 道带 `nodeId` 的题；无缺失 `nodeId` 的题；题 id 模块内唯一。
- [ ] 170 节点 `sourceRefs` 全部指向存在的快照；仅 m2-n6、m3-n6 为「综合框架，非单篇原文」；无占位快照作为唯一引用。
- [ ] 14 篇回填快照落盘且带 `yuque_url`；9 篇占位在 INDEX 标注；`family/f4-核心能力清单.md` 已删除且引用已改指保留副本；除 `i0-投资理财总目录.md` 外无未引用快照。
- [ ] INDEX.md 与磁盘一致（7 课题 × 24 模块）。
- [ ] 隐私扫描通过（denyTerms、金额/手机号/邮箱/身份证/家庭住址等规则）。
- [ ] 迁移单测：旧 l3-n4→l3-n7；c4-n1+c4-n2 并集→l3-n3；c5-n6→f2-n10；c5-n1..n4→f4-n3/n2/n4/n5；c5-n5→f3-n6；f2-n1→f4-n6；f2-n2..n6→f2-n5..n9；f4-n1..n4→b2-n1..n4；f4-n5→b1-n1（b1-n2 不置读）；f4-n6→b2-n5（b2-n6 不置读）；i4-n1→i1-n8；i4-n4→i1-n2；i4-n2→b1-n3（b1-n4 不置读）；i4-n3→b1-n5（b1-n6 不置读）；`leadership/l3` 与 `communication/c4` 双源合并；幂等（二次执行无变化）；旧模块级记录进入 `legacyRecords:v1` 且不再计入统计；v1 导入自动迁移；导出 `schemaVersion: 2`。
- [ ] e2e：`progress-roundtrip` 在 v2 下导出/重置/导入统计不变；迁移用例通过。
- [ ] `npm run test`（content:build + content:check + privacy:check + vitest）与 Playwright 全绿；`verify-contract` 通过；`npm run pack` 24 模块、checksum 复算一致。
- [ ] Aone CI run 成功；线上首页 7 课题 24 模块、路线 A/B/C 正常。
- [ ] 老用户进度：首次打开自动迁移，已读节点迁移到新节点；导出为 v2。

#### Agent

- [ ] `check-pack`：24 模块、checksum 复算一致；`selftest`：「24 modules routed across 7 subjects」「24 fixtures」；pytest 全绿。
- [ ] `state/progress.json` 无回归（c1 记录保留）。
- [ ] `knowledge/growth/` 24 本 + 索引；`fixtures/site/lessons.json` 24 模块 170 节点。
- [ ] `progress sync-site --file <v2> --confirm` 成功；v1 导出给出明确报错文案；旧 v1 站点导出不再被接受。
- [ ] README 计数与路由文案更新为 7 课题 24 模块。

### 4.3 执行约束

- 并行子代理只改各自模块的 `content/lessons/<subject>/<mid>.yaml`；**不做任何 git 操作、不改共享文件**（curriculum、schemas、脚本、INDEX、README、fixtures/pack 等由主会话统一改）。
- 主会话统一：审 diff → 精确路径 `git add`（禁止 `git add -A`）→ commit → push `origin main`；禁止 `git push --force`；禁止 `--no-verify`；禁止修改 git config。
- 每批完成后跑对应模块的 content-check；B2/B3 每批 2–3 个模块（沿用既有批量内容改造节奏）。
- 站点先于 Agent 上线（B5 → B6）；部署只走 Aone CI pipeline 369505。
- 不触碰用户个人进度状态与练习记录；个人金额/经历不得写入站点内容；公开内容保持脱敏。
- 回滚以用户上线前导出的 v1 备份为准。
