---
name: qa-asset-governance/relationship-discovery
version: 1.0.0
license: MIT
description: Finds missing traceability edges between assets and proposes typed relationships, flagging orphan assets that have none.
kind: subskill
bundle: qa-asset-governance
triggers:
  - A coverage report shows requirements with no downstream assets
  - New assets arrived without relationships
inputs:
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_data"
  - asset store with existing relationships
  - traceability policy per asset type
outputs:
  - "asset:scenario"
  - "asset:test_case"
  - "asset:evidence"
  - relationship-graph.json
contract: skill.yaml
---
# Relationship Discovery（`qa-asset-governance/relationship-discovery`）

> Sub-skill · Bundle [`qa-asset-governance`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Close traceability gaps: every scenario links to a requirement, every test case to a scenario, every script to a test case.

非目标：
- Do not create relationship types outside the relationship contract.
- Do not link assets by guessing when the evidence points at two equally likely targets; report the ambiguity.

## 触发条件

- A coverage report shows requirements with no downstream assets
- New assets arrived without relationships

## 工作流

  1. **find-orphans** — List assets with no inbound or outbound relationship.
  2. **match-targets** — Match orphans to candidate targets by scope, tags and wording.
  3. **confirm** — Confirm each link against the asset content, not only similarity.
  4. **record** — Record the relationship with a rationale and confidence.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `link-or-flag` | Link it or flag it as ambiguous? | Link only when one candidate clearly dominates; with two or more plausible targets, report the ambiguity. |
| `relationship-type` | Which relationship type applies? | derived_from points upstream to what an asset came from; covers and verifies point at what an asset proves. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` | — |
| 输出 | `scenario`, `test_case`, `evidence` | `relationship-graph.json` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | — |
| write | `scenario`, `test_case`, `evidence` |
| promote | `scenario`, `test_case`, `evidence` |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Every new relationship carries a rationale and a confidence.
- Relationship ids are stable and never reused for a different edge.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- every discovered relationship uses a type from the relationship contract
- each relationship records from, to, type and provenance
- orphan assets that cannot be linked are reported instead of silently ignored

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/relationship-discovery-001-contract.yaml`](evals/relationship-discovery-001-contract.yaml) — 契约与资源完整性
- [`evals/relationship-discovery-002-output.yaml`](evals/relationship-discovery-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Linking an orphan to the first textually similar asset without checking behaviour
- Inventing a relationship type outside the asset relationship contract

## 参考与示例

- [`references/relationship-types.md`](references/relationship-types.md) — Relationship types and direction rules
- [`examples/relationship-discovery-output.json`](examples/relationship-discovery-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-asset-governance/relationship-discovery --json
qa skills validate
qa skills eval --skill qa-asset-governance/relationship-discovery
node skills/qa-asset-governance/subskills/relationship-discovery/scripts/check.mjs
```
