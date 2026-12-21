---
name: qa-failure-diagnosis
version: 1.0.0
license: MIT
description: 对失败、flaky 与 blocked 的测试结果做结构化诊断：收集 evidence、判定根因类别、区分产品缺陷与测试缺陷，并决定隔离、补资产或调整测试计划。
triggers:
  - 某次 test run 状态为 failed，或出现 failed / flaky / blocked 结果
  - 看板显示 high-risk uncovered，或事故复盘需要定位漏测根因
  - 需要判断失败是产品缺陷、环境问题、数据问题还是测试本身问题
  - 需要决定是否隔离 flaky 资产、补回归资产或调整计划门禁
inputs:
  - qa-data/test-runs/*.json（结果、耗时、关联计划）
  - qa-data/evidence/*.json（日志、截图、trace、报告）
  - qa-data/assets/*.json、qa-data/test-plans/*.json（影响与覆盖范围）
outputs:
  - 诊断结论：根因类别、证据链、影响资产与风险级别
  - 后续动作清单：修复产品缺陷 / 修测试 / 隔离 flaky / 新增或更新资产 / 调整计划
  - 需要时更新后的 qa-data 记录与重新生成的快照
quality_gates:
  - 每条结论必须引用至少一条 evidence（id + kind + 摘要）
  - 不把 flaky 当作 passed；不把缺少 evidence 的失败直接归因
  - 隔离/降级资产时不得破坏 test run 与 evidence 的历史记录
---

# QA Failure Diagnosis

把"红了"变成可行动的诊断：是产品缺陷、测试缺陷、环境抖动还是数据问题；下一步该修什么、补什么、隔离什么。

## 触发条件

- `qa summary` / 看板出现 open failure，或某计划最近一次运行为 failed。
- 出现 `flaky` 结果需要判断是否隔离。
- 事故复盘发现原有回归网未覆盖导致漏测。
- `high_risk_uncovered` 中包含需要定位原因的资产。

## 工作流

1. **定位失败现场**：
   - `node bin/qa.js summary --json` 查看 `failures.items`（含 `is_latest`、`latest_status`、`evidence`）。
   - 读取对应 `qa-data/test-runs/<run-id>.json` 的 `results` 与 `evidence` 字段。
2. **收集证据**：打开每条 evidence 的 `kind`、`summary`、`uri`、`captured_at`；优先看 `log`、`trace`、`screenshot`、`report`。没有 evidence 的失败只能标记"证据不足"，不得臆断根因。
3. **分类根因**：按 [references/diagnosis-rubric.md](references/diagnosis-rubric.md) 判定类别：
   - 产品缺陷（功能、数据、幂等、并发、权限）
   - 测试缺陷（断言过严、选择器脆弱、测试数据过期）
   - 环境/基础设施（依赖超时、配额、部署未就绪）
   - 数据一致性（夹具/账本/缓存状态不一致）
   - 需求变更（行为按新规格变化，旧断言过期）
4. **判定 flaky**：对照同一资产在相邻 run 的结果序列；若无代码变更而状态在 passed/failed 间摆动，且 evidence 显示时序/重试差异，则标为 flaky，并决定隔离策略（保留在资产库、从门禁移除或 `deprecated` 待修）。
5. **确定后续动作**：
   - 产品缺陷：记录影响资产与事故编号，必要时创建或更新 `provenance.source=incident` 的资产（交接 `qa-intent-mining` / `qa-asset-curation`）。
   - 测试缺陷：修改测试实现或资产断言说明，补 evidence；数据改动后重新快照。
   - 覆盖缺口：由 `qa-impact-analysis` 评估影响面，`qa-test-planning` 增加 selector 或 gate。
   - flaky：在资产 `notes` 记录隔离原因，避免把 flaky 计为通过。
6. **校验与收尾**：任何 qa-data 修改后运行 `node bin/qa.js validate`；通过后运行 `node bin/qa.js snapshot create` 与 `snapshot verify`。输出诊断报告（参考 [examples/failure-triage.json](examples/failure-triage.json)）。

## 输入

- `qa-data/test-runs` 与 `qa-data/evidence` 中失败/异常结果。
- 相关资产、计划与动态集合的解析结果。
- 可选的代码变更信息（PR、commit）用于区分产品缺陷与需求变更。

## 输出

- 诊断报告：失败资产、run、根因类别、证据链、置信度、后续动作与负责人。
- 需要时的数据更新（资产 notes、隔离状态、事故 provenance、计划门禁调整）。
- 校验结果与新的可复现快照。

## 质量约束

- **证据优先**：结论必须引用 evidence id；证据不足时明确写"证据不足，待补"。
- **区分 flaky 与 failure**：flaky 不得计为 passed，也不得作为产品缺陷的唯一证据。
- **不破坏历史**：不删除失败 run 或 evidence；更新资产时保留 provenance 与时间线。
- **风险对齐**：`critical`/`high` 资产的失败必须给出明确负责人和下一动作；不能以"观察"结案。
- **范围控制**：一次诊断聚焦一个失败簇；跨组件扩散的问题先建事故编号再展开。
- **可复现**：结论中给出可复跑的命令（`plans resolve`、`assets list`、`summary`）。

## 参考与示例

- 根因判定标准与 flaky 识别：[references/diagnosis-rubric.md](references/diagnosis-rubric.md)
- 诊断报告示例：[examples/failure-triage.json](examples/failure-triage.json)

## 命令速查

```bash
node bin/qa.js summary --json
node bin/qa.js plans resolve plan-payments-canary --json
node bin/qa.js assets list --component payments-api --json
node bin/qa.js validate
node bin/qa.js snapshot create
```

## 上下游衔接

- 上游：`qa-impact-analysis`（受影响范围）、`qa-dashboard`（看板告警）。
- 下游：`qa-intent-mining`（事故 → 新回归资产）、`qa-asset-curation`（隔离/成熟度调整）、`qa-test-planning`（根据失败调整门禁与范围）。
