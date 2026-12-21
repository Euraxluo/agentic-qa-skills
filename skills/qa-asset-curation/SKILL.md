---
name: qa-asset-curation
version: 1.0.0
license: MIT
description: 对 QA asset 做结构化治理：规范化字段、去重合并、评审生命周期与成熟度、维护标签与 provenance，并保持 qa-data 校验与快照可复现。
triggers:
  - 新增了 proposed 候选，需要评审是否进入 active
  - 资产列表出现重复、过期、缺标签、缺负责人或字段不一致
  - 定期资产盘点：归档废弃资产、复核高风险资产
  - qa validate 报出 schema / 关系 / 快照漂移问题，需要修复数据
inputs:
  - qa-data/assets/*.json
  - qa-data/test-sets/*.json、qa-data/test-plans/*.json（评估资产被引用情况）
  - qa-data/test-runs/*.json、qa-data/evidence/*.json（评估最近执行情况）
outputs:
  - 规范化后的 qa-data/assets/*.json
  - 去重/合并/归档决策说明
  - 更新后的快照（qa-data/snapshots/*.json）
quality_gates:
  - 不删除仍被 test run 结果或 evidence 引用的资产，只能降级为 deprecated/archived
  - 每次编辑后必须通过 node bin/qa.js validate（schema + 关系 + 快照可复现）
  - 资产 id 与文件名保持稳定，不因重命名标签而改动 id
---

# QA Asset Curation

让 `qa-data/assets` 保持可查询、可追溯、可复现：字段规范、生命周期清晰、重复受控。

## 触发条件

- `qa-intent-mining`、`qa-impact-analysis` 或 `qa-failure-diagnosis` 产出了 `proposed` 候选。
- 资产出现重复、过期、标签漂移、缺少 `owner` 或 `provenance` 不完整。
- 需要归档已下线功能对应的资产，或把 `developing` 资产提升为 `stable`。
- `qa validate` 报告 schema、引用关系或快照不一致。

## 工作流

1. **盘点现状**：运行 `node bin/qa.js summary` 与 `node bin/qa.js assets list --json`，记录总数、生命周期分布与待处理候选。
2. **规范化字段**：按 [references/curation-checklist.md](references/curation-checklist.md) 检查每个资产：
   - 必填：`id`、`name`、`asset_type`、`tags`、`lifecycle_status`、`maturity_level`、`related_component`、`risk_level`、`provenance`。
   - `tags` 至少一个，覆盖领域与用途（如 `checkout`、`regression`、`smoke`）。
   - `provenance.source` 使用 schema 枚举值（`manual`、`intent-mining`、`impact-analysis`、`incident`、`migration`、`automation`）。
3. **去重与合并**：对同一组件的近义资产，保留信息最完整的为主资产，把重复资产标为 `deprecated` 并在 `notes` 写明替代者；不要直接删除被引用的记录。
4. **生命周期评审**：
   - `proposed → active`：已有明确负责人、可执行断言、并至少被一个 test set 或 plan 覆盖。
   - `active → deprecated`：功能即将下线或已有替代资产。
   - `deprecated → archived`：确认没有 test run / evidence / plan 门禁依赖（`require_asset`、`require_evidence`）。
   - `maturity_level`：`experimental → developing → stable → hardened`，依据执行稳定性与断言完备度递进。
5. **标签与风险校准**：确认 `risk_level` 与最新事故/资金/身份影响一致；标签变更后检查 selector 是否仍解析出预期资产。
6. **验证与快照**：运行 `node bin/qa.js validate`；通过后运行 `node bin/qa.js snapshot create`，再运行 `node bin/qa.js snapshot verify` 确认可复现。
7. **记录决策**：在变更说明中列出每个资产的变更类型（新增/规范化/合并/归档）与理由。

## 输入

- `qa-data/assets` 全部资产记录。
- 资产在 `test-sets`、`test-plans`、`test-runs`、`evidence` 中的引用情况。
- 来自其他 QA 技能的候选、事故与影响评估结论。

## 输出

- 更新后的 `qa-data/assets/*.json` 与 `qa-data/snapshots/*.json`。
- 治理记录：变更清单、合并/归档决策、风险与成熟度调整理由。
- 校验结果（`qa validate` 与 `qa snapshot verify` 输出）。

## 质量约束

- **可追溯**：任何状态变化都要能说出依据；不删除历史 `provenance`。
- **不破坏引用**：被 plan 或 run 引用的资产只能降级，不能删除文件。
- **枚举合法**：`asset_type`、`lifecycle_status`、`maturity_level`、`risk_level`、`provenance.source` 必须属于 schema 枚举。
- **快照一致**：数据改动完成后必须重建快照，否则 `qa validate` 会报 `snapshot-digest-mismatch`。
- **最小化改动**：一次只处理一个主题（去重、归档或风险校准），便于评审与回滚。
- **不做伪证据**：不为资产补造 test run 或 evidence；证据来自真实执行记录。

## 参考与示例

- 治理检查清单：[references/curation-checklist.md](references/curation-checklist.md)
- 治理后的资产示例：[examples/curated-asset.json](examples/curated-asset.json)

## 命令速查

```bash
node bin/qa.js assets list --lifecycle proposed --json
node bin/qa.js assets list --tag regression --risk high
node bin/qa.js validate
node bin/qa.js snapshot create
node bin/qa.js snapshot verify
```

## 上下游衔接

- 上游：`qa-intent-mining`（候选）、`qa-impact-analysis`（受影响范围）、`qa-failure-diagnosis`（缺口资产）。
- 下游：`qa-test-planning`（用治理后的标签与风险构建动态 Test Set 与门禁）、`qa-dashboard`（看板展示）。
