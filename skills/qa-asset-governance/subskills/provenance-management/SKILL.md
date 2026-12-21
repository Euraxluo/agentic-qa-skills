---
name: qa-asset-governance/provenance-management
version: 1.0.0
license: MIT
description: Audits and completes provenance entries so every asset states its sources, references and the skill version that produced it.
kind: subskill
bundle: qa-asset-governance
triggers:
  - An asset has empty or single-source provenance
  - A governance audit asks where an asset came from
inputs:
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_data"
  - asset with its provenance list
  - source links or references available
outputs:
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_data"
  - provenance-audit.json
contract: skill.yaml
---
# Provenance Management（`qa-asset-governance/provenance-management`）

> Sub-skill · Bundle [`qa-asset-governance`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Guarantee that no asset is an orphan: at least one external reference, a capture time, an author and the producing skill version.

非目标：
- Do not invent a source reference to satisfy the contract.
- Do not overwrite existing provenance entries; append missing ones.

## 触发条件

- An asset has empty or single-source provenance
- A governance audit asks where an asset came from

## 工作流

  1. **audit** — List every asset whose provenance is missing a reference, a time or an author.
  2. **resolve-sources** — Resolve the actual source (ticket, PR, run, review) for each gap.
  3. **append** — Append provenance entries with source, reference, captured_at and captured_by.
  4. **verify-independence** — Mark whether sources are independent for the trusted level.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `source-counts` | What counts as an independent source? | Two entries are independent only when they come from different origin systems (requirement tracker, CI run, human review). |
| `missing-source` | The source cannot be determined - what now? | Keep provenance unchanged and report the asset as unverifiable provenance; never fabricate a reference. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` | — |
| 输出 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` | `provenance-audit.json` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | — |
| write | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| promote | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Provenance entries are append-only.
- A source reference must be resolvable to a real artefact.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- every provenance entry has source, reference, captured_at and captured_by
- at least one entry carries skill_id and skill_version for skill-generated assets
- trusted assets list at least two independent sources

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/provenance-management-001-contract.yaml`](evals/provenance-management-001-contract.yaml) — 契约与资源完整性
- [`evals/provenance-management-002-output.yaml`](evals/provenance-management-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Fabricating a ticket reference to satisfy the provenance rule
- Counting two entries from the same run as independent sources

## 参考与示例

- [`references/provenance-audit-checklist.md`](references/provenance-audit-checklist.md) — Provenance audit checklist
- [`examples/provenance-management-output.json`](examples/provenance-management-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-asset-governance/provenance-management --json
qa skills validate
qa skills eval --skill qa-asset-governance/provenance-management
node skills/qa-asset-governance/subskills/provenance-management/scripts/check.mjs
```
