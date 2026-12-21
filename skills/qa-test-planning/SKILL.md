---
name: qa-test-planning
version: 1.0.0
license: MIT
description: 用确定性的 selector DSL 设计动态 Test Set 与风险驱动的测试计划，包含参数化、解析门禁、快照可复现与发布门禁验证。
triggers:
  - 需要为发布、热修或 canary 设计测试范围与门禁
  - 需要创建或修改动态 Test Set（all/any/none、tags、asset_type、lifecycle_status、maturity_level、related_component、provenance、{{param}}）
  - 需要检查某个计划会解析出哪些资产、是否满足门禁
  - 覆盖目标调整：纳入高风险资产、补齐 incident 回归或新增参数化范围
inputs:
  - qa-data/assets/*.json（资产、标签、生命周期、成熟度、风险、provenance）
  - 现有 qa-data/test-sets/*.json 与 qa-data/test-plans/*.json
  - 发布/热修的目标组件、风险承受度与必要资产
outputs:
  - 新增或更新后的 qa-data/test-sets/<id>.json、qa-data/test-plans/<id>.json
  - 解析结果（qa plans resolve）与门禁评估
  - 更新后的快照与验证结果
quality_gates:
  - selector 必须确定性可复现：同一数据与参数解析出相同的有序资产集合
  - 每个参数化 selector 的 {{param}} 必须由测试集 params 提供默认值或由计划 params 提供
  - 计划至少包含一个 target 与一个可度量 gate；门禁失败必须显式暴露而不是忽略
---

# QA Test Planning

把风险与覆盖目标落成**确定性的**动态 Test Set 和测试计划：声明式 selector、参数化、门禁、可复现快照。

## 触发条件

- 为 release / hotfix / canary 需要定义"必须跑什么、必须满足什么才算过"。
- 需要新建或调整动态 Test Set（新增标签、组件、provenance 条件或参数）。
- 需要核对某个计划解析出的资产集合与门禁结果。
- 事故后需要把新回归资产纳入门禁，或调整风险覆盖要求。

## 工作流

1. **明确目标与风险**：写下计划目的（objective）、风险级别（`risk_level`）和必须覆盖的资产/风险等级。先看 `node bin/qa.js summary` 与 `node bin/qa.js assets list --json`。
2. **优先复用动态 Test Set**：检查现有集合是否已覆盖目标；需要新集合时按 [references/selector-dsl.md](references/selector-dsl.md) 写 selector：
   - 组合器：`all`（全部满足）、`any`（至少一条）、`none`（全部不满足）；
   - 判定字段：`tags`、`tags_any`、`asset_type`、`lifecycle_status`、`maturity_level`、`related_component`、`provenance`、`risk_level`、`owner`、`id`；
   - 参数化：`{{name}}` 或 `{{name|default}}`；整值占位符可传入数组（如 `tags: "{{requiredTags}}"`）。
3. **参数默认值**：参数化测试集必须提供 `params` 默认值，否则只能由计划提供；确保单独 `qa plans resolve` 或看板解析时不报错。
4. **组装计划**：targets 可混用 `"ts-id"`、`{ "test_set": "ts-id" }`、`{ "selector": {...} }`；参数优先级 `test-set.params < plan.params < target.params < CLI --param`。
5. **设置门禁**：按 [references/planning-playbook.md](references/planning-playbook.md) 选择：
   - `min_asset_count` / `max_asset_count`
   - `require_asset`（指定关键资产必须命中）
   - `require_risk_coverage`（必须覆盖的风险等级）
   - `require_evidence`（解析出的每个资产必须有 evidence 记录）
6. **解析验证**：`node bin/qa.js plans resolve <plan-id> --json`，检查 `count`、`ids`、`gates`、`ok`；使用 `--param key=value` 验证参数化重定向（例如 `component=checkout-web`）。`--strict` 会在门禁失败时返回非零退出码。
7. **校验与快照**：`node bin/qa.js validate` 通过后运行 `node bin/qa.js snapshot create`；计划与集合的解析结果会被写入快照，`snapshot verify` 用于确认后续数据变更没有破坏可复现性。
8. **交接**：看板 `qa serve` 展示动态集合与门禁状态；`qa-failure-diagnosis` 在门禁失败时基于 evidence 定位原因。

## 输入

- 资产库（标签、组件、生命周期、成熟度、风险、provenance）与现有集合/计划。
- 发布目标、必须覆盖的关键资产、风险承受度。
- 可选的参数（组件、标签数组等）。

## 输出

- `qa-data/test-sets/<id>.json`、`qa-data/test-plans/<id>.json`。
- 解析结果与门禁评估（JSON 或 CLI 输出），必要时附带新快照。
- 范围说明：为什么选这些 selector、为什么这些门禁值与风险匹配。

## 质量约束

- **确定性**：不使用随机、时间或外部状态；解析结果按资产 id 升序。`selector` 与 `params` 变更后必须重新解析验证。
- **参数可追溯**：所有 `{{param}}` 都有默认值或有计划显式提供；禁止依赖"碰巧存在"的全局参数。
- **标签纪律**：`tags` 条件为"全部包含"，需要"任一"时用 `tags_any`；避免用宽泛标签导致集合膨胀，用 `none` 排除 deprecated/archived。
- **门禁有意义**：门禁值要能失败（例如 `min_asset_count` 应高于当前最小合理范围）；不要设置永远成立的 gate。
- **证据链**：`require_evidence` 打开时要能解释证据来源；新增门禁前确认不会让现有计划因历史资产无 evidence 而永久失败。
- **可复现**：数据变更后必须重建快照，避免 `snapshot-digest-mismatch` / `snapshot-plan-drift`。

## 参考与示例

- Selector DSL 完整语义：[references/selector-dsl.md](references/selector-dsl.md)
- 风险驱动规划手册与门禁目录：[references/planning-playbook.md](references/planning-playbook.md)
- 参数化 Test Set 示例：[examples/test-set-regression.json](examples/test-set-regression.json)
- 热修计划示例：[examples/test-plan-hotfix.json](examples/test-plan-hotfix.json)

## 命令速查

```bash
node bin/qa.js plans list --json
node bin/qa.js plans resolve plan-auth-release --json
node bin/qa.js plans resolve plan-checkout-hotfix --param component=checkout-web --json
node bin/qa.js plans resolve --all --strict --json
node bin/qa.js validate
node bin/qa.js snapshot create
node bin/qa.js serve
```

## 上下游衔接

- 上游：`qa-asset-curation`（治理后的标签/风险/成熟度）、`qa-impact-analysis`（受影响组件与缺口）。
- 下游：`qa-dashboard`（门禁状态可视化）、`qa-failure-diagnosis`（门禁失败诊断）、`qa-intent-mining`（缺口资产补充）。
