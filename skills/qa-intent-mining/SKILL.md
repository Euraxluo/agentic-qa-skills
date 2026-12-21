---
name: qa-intent-mining
version: 1.0.0
license: MIT
description: 从需求、Issue、PR、事故记录中挖掘可测试意图，产出带 provenance 的 QA asset 候选，供资产治理与测试规划技能继续处理。
triggers:
  - 新需求、用户故事或验收标准进入仓库，需要判断应补哪些 QA asset
  - Pull Request 描述里出现行为变更、边界条件或兼容性承诺
  - 线上事故复盘产出了回归诉求，需要沉淀为可执行的 QA asset
  - 用户询问"还有哪些意图没被测试覆盖"或要求做测试缺口盘点
inputs:
  - 需求/PR/Issue/事故记录文本（含链接或编号）
  - qa-data/assets/*.json（用于去重与关联组件）
  - 目标组件名称或相关路径
outputs:
  - qa-data/assets/<asset-id>.json 候选（lifecycle_status=proposed，provenance.source=intent-mining）
  - 意图清单：意图陈述、来源引用、风险理由、建议 asset_type 与 tags
quality_gates:
  - 每个候选必须引用来源编号（provenance.reference），不得凭空发明需求
  - 候选 id 唯一且稳定（asset-<component-short>-<intent-slug>），与现有资产不重复
  - 未确认的候选保持 proposed + experimental，不得直接标为 active/stable
---

# QA Intent Mining

把散落在需求、PR、Issue 和事故记录里的"行为承诺"转成结构化、可追溯的 QA 资产候选。

## 触发条件

- 新需求 / 用户故事 / 验收标准落地，需要决定补哪些测试资产。
- 一个 PR 改变了外部行为、边界条件、幂等性或兼容性承诺。
- 线上事故复盘提出"必须加回归"，需要形成资产而不是口头约定。
- 定期盘点测试缺口：哪些组件有新意图但 `qa-data/assets` 里没有对应资产。

## 工作流

1. **收集来源**：读取需求、PR 描述、Issue、事故记录，记录编号（如 `REQ-CHK-009`、`PR-204`、`INC-2087`）。无编号时先补引用，不要进入下一步。
2. **抽取意图陈述**：每条意图写成"在什么条件下，系统必须表现出什么可观察行为"的单句，避免"测试一下结算"这类不可判定表述。方法见 [references/intent-extraction.md](references/intent-extraction.md)。
3. **去重与归属**：在 `qa-data/assets` 中按 `related_component`、`tags`、`name` 搜索是否已有资产；能合并则提出更新，不新建重复资产。
4. **生成候选**：按 [examples/intent-to-asset.json](examples/intent-to-asset.json) 的形状写候选 JSON，字段必须符合 `qa-data` schema：
   - `lifecycle_status: "proposed"`、`maturity_level: "experimental"`
   - `provenance: { source: "intent-mining", reference: "<编号>", created_at, created_by }`
   - `risk_level` 依据影响面、资金/身份/数据安全维度给出，并写进意图清单的理由。
5. **落地并校验**：把候选写入 `qa-data/assets/<asset-id>.json`，运行 `node bin/qa.js validate` 确认 schema 与关系无错误。
6. **交接**：运行 `node bin/qa.js summary` 查看覆盖变化；把候选交给 `qa-asset-curation` 做生命周期与成熟度评审，把需要进入发布门禁的意图交给 `qa-test-planning`。

## 输入

- 需求 / PR / Issue / 事故文本与编号。
- 现有 `qa-data/assets/*.json` 资产清单（用于去重）。
- 目标组件名（与 `related_component` 对齐，例如 `checkout-web`）。

## 输出

- `qa-data/assets/*.json`：状态为 `proposed` 的新资产候选。
- 意图清单（可放在回复或 PR 描述中）：意图陈述 → 来源 → 建议 `asset_type` / `tags` / `risk_level` → 理由。
- 去重说明：合并了哪些现有资产，或为什么判定为新资产。

## 质量约束

- **可追溯**：没有来源引用的候选不予创建；`provenance.reference` 必须指向真实编号或链接。
- **可判定**：意图陈述必须包含可观察的期望结果（状态码、界面状态、账本行数、延迟阈值等）。
- **不越权**：只产出 `proposed` / `experimental` 候选；提升为 `active` / `stable` 属于 `qa-asset-curation` 的评审范围。
- **确定性命名**：id 使用小写、连字符，前缀 `asset-`，与文件名一致（`assets/<asset-id>.json`）。
- **证据边界**：不虚构执行结果或 evidence；本技能只挖掘意图，不伪造测试通过记录。
- **变更最小化**：优先补充已有资产（新增 requirement 引用、调整 tags），避免制造近义重复。

## 参考与示例

- 抽取方法与意图模板：[references/intent-extraction.md](references/intent-extraction.md)
- 候选 JSON 示例：[examples/intent-to-asset.json](examples/intent-to-asset.json)

## 命令速查

```bash
node bin/qa.js assets list --component checkout-web --json
node bin/qa.js validate
node bin/qa.js summary
```

## 下游交接

- 交给 `qa-asset-curation`：对 `proposed` 候选做生命周期、成熟度、标签与去重评审。
- 交给 `qa-impact-analysis`：当新意图由某个 PR 或事故触发时，评估需要纳入的现有资产。
- 交给 `qa-test-planning`：把高风险的意图资产纳入动态 Test Set 或发布计划的门禁。
