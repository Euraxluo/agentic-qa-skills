---
name: qa-impact-analysis
version: 1.0.0
license: MIT
description: 把代码变更、组件风险或线上事件映射到受影响的 QA asset、动态 Test Set 与测试计划，产出可追溯的变更影响分析与建议执行范围。
triggers:
  - 收到 PR / commit / 变更文件列表，需要判断应回归哪些 QA asset
  - 某组件计划发布或热修，需要评估影响面与最小回归集
  - 线上事故发生后，需要找出受影响组件对应的资产与计划
  - 用户询问"这次改动会影响哪些测试"或"哪些计划会被阻塞"
inputs:
  - 变更描述：PR 编号、commit、修改路径或组件名
  - qa-data/assets/*.json（related_component、tags、risk_level、provenance）
  - qa-data/test-sets/*.json、qa-data/test-plans/*.json（动态解析范围）
outputs:
  - 影响报告：变更 → 组件 → 受影响资产 → 相关 Test Set / Plan 的映射
  - 建议的 selector / plan params（可直接用于 plans resolve）
  - 测试缺口清单：受影响但缺少资产或只有 proposed/experimental 资产的部分
quality_gates:
  - 每条影响结论必须给出依据（组件匹配、标签匹配、provenance 或事故引用）
  - 只使用 qa CLI 的确定性解析结果，不手工编造资产清单
  - 明确区分"直接受影响"与"回归友军/间接关联"
---

# QA Impact Analysis

将变更转换为可执行的回归范围：哪些资产被影响、哪些动态集合会命中它们、哪些计划门禁会因此变化。

## 触发条件

- 有 PR、commit、文件变更列表或组件发布计划需要评估测试影响面。
- 线上事故或回滚触发，需要定位相关资产、历史 evidence 和所属计划。
- 需要为 hotfix 生成最小回归范围与参数化 selector。

## 工作流

1. **归类变更**：把文件路径/PR 描述映射到组件名（与 `related_component` 对齐）。无法映射时先列出假设，再继续。映射规则见 [references/impact-mapping.md](references/impact-mapping.md)。
2. **取资产全集**：运行 `node bin/qa.js assets list --json`，按 `related_component`、`tags`、`provenance` 过滤受影响资产。
3. **计算动态集合命中**：`node bin/qa.js plans resolve --all --json` 或针对具体计划 / `--param` 解析，记录每个 Test Set 与 Plan 解析出的资产集合。
4. **区分影响层级**：
   - 直接受影响：`related_component` 命中变更组件，或标签命中变更领域。
   - 契约相邻：共享 `contract` 标签、上下游组件，或计划门禁 `require_asset` 指定。
   - 回归友军：`ts-incident-regressions` 命中以及高风险资产（`critical`/`high`）且最新结果非 passed。
5. **发现缺口**：检查受影响组件下是否存在：
   - 完全没有资产的组件；
   - 只有 `proposed` / `experimental` 资产的组件；
   - `risk high/critical` 但最新结果不是 `passed` 的资产（看板 `high_risk_uncovered` 同源）。
6. **输出建议**：给出建议命令与参数，例如：
   - `node bin/qa.js plans resolve plan-checkout-hotfix --param component=checkout-web --json`
   - 针对临时范围：写一个 inline `selector` 或新建 Test Set（交由 `qa-test-planning` 落地）。
7. **交接与校验**：若新增/调整资产或 Test Set，运行 `node bin/qa.js validate`；若变更了数据，运行 `node bin/qa.js snapshot create`。

## 输入

- 变更来源：PR / commit / 变更路径列表 / 组件名 / 事故编号。
- `qa-data` 中资产、动态集合、计划与运行记录。
- 可选的额外参数（例如指定 `component`）。

## 输出

- 影响报告（见 [examples/impact-report.json](examples/impact-report.json)）：变更 → 组件 → 直接资产 → 相邻资产 → 命中的 Test Set / Plan → 缺口。
- 建议的 selector / `--param` 与可直接运行的 CLI 命令。
- 缺口清单，交给 `qa-test-planning` 补范围、`qa-asset-curation` 补资产。

## 质量约束

- **证据化**：每条影响结论标注依据字段（component / tag / provenance / plan gate）。
- **确定性**：资产清单来自 `qa plans resolve` / `qa assets list` 的真实输出；不手写资产名字。
- **范围克制**：区分"必须回归"与"可选扩展"，避免用"全量回归"掩盖分析缺失。
- **门禁意识**：注意 `require_asset`、`require_risk_coverage`、`require_evidence` 等门禁的变化，明确哪些计划会从 OK 变成 NOT OK。
- **只读优先**：本技能默认不修改 qa-data；需要改数据时明确交接给资产治理或测试规划。

## 参考与示例

- 组件映射与影响分级：[references/impact-mapping.md](references/impact-mapping.md)
- 影响报告结构示例：[examples/impact-report.json](examples/impact-report.json)

## 命令速查

```bash
node bin/qa.js assets list --component payments-api --json
node bin/qa.js assets list --tag regression --risk high --json
node bin/qa.js plans resolve plan-payments-canary --json
node bin/qa.js plans resolve --all --json
node bin/qa.js summary
```

## 上下游衔接

- 上游：`qa-intent-mining`（新意图）、`qa-asset-curation`（最新治理后的资产）。
- 下游：`qa-test-planning`（落地 Test Set 与 Plan 范围）、`qa-failure-diagnosis`（高风险缺口的原因追踪）、`qa-dashboard`（看板查看覆盖与风险）。
