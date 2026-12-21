---
name: qa-scenario-engineering/edge-case-discovery
version: 1.0.0
license: MIT
description: Derives boundary, negative, concurrency and data-volume scenarios from business rules instead of guesswork.
kind: subskill
bundle: qa-scenario-engineering
triggers:
  - A business rule has numeric limits, enumerations or ordering constraints
  - A defect escaped that the existing scenarios did not cover
inputs:
  - "asset:business_rule"
  - "asset:requirement"
  - business rule with conditions and exceptions
  - known production incidents for the component
outputs:
  - "asset:scenario"
  - edge-case-matrix.md
contract: skill.yaml
---
# Edge Case Discovery（`qa-scenario-engineering/edge-case-discovery`）

> Sub-skill · Bundle [`qa-scenario-engineering`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Cover the boundaries and failure modes of each business rule with explicitly derived edge scenarios and a stated derivation technique.

非目标：
- Do not enumerate every possible input combination; derive from rule boundaries only.
- Do not duplicate scenario-generation happy paths under a new name.

## 触发条件

- A business rule has numeric limits, enumerations or ordering constraints
- A defect escaped that the existing scenarios did not cover

## 工作流

  1. **read-rule** — Read each condition and record its boundary values.
  2. **apply-techniques** — Apply boundary, equivalence, negative and concurrency techniques in that order.
  3. **dedupe** — Drop edge cases already covered by an existing scenario.
  4. **justify** — State which technique and boundary produced each scenario.
  5. **link-rule** — Link each edge scenario derived_from the business rule it exercises.
     - gate: every edge scenario names its derivation technique and upstream rule

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `boundary-inclusive` | Are boundaries inclusive or exclusive? | If the rule expression uses < or >, the boundary value itself is the negative case; use <= and >= to derive both sides. |
| `worth-testing` | Is this edge case worth a scenario? | Keep it when the outcome differs from the adjacent value or when it has production blast radius; otherwise drop it. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `business_rule`, `requirement` | — |
| 输出 | `scenario` | `edge-case-matrix.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `scenario` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Every edge scenario states the technique that produced it.
- Boundary values are concrete numbers, not placeholders.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- each scenario records a derivation technique in payload.type or its rationale
- boundary scenarios use concrete values that appear in the source rule
- no edge scenario duplicates an existing scenario asset_id or behaviour

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/edge-case-discovery-001-contract.yaml`](evals/edge-case-discovery-001-contract.yaml) — 契约与资源完整性
- [`evals/edge-case-discovery-002-output.yaml`](evals/edge-case-discovery-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Listing edge cases without saying which boundary produced them
- Using placeholder values such as <some number> instead of the rule boundary

## 参考与示例

- [`references/edge-case-techniques.md`](references/edge-case-techniques.md) — Deterministic edge case techniques
- [`examples/edge-case-discovery-output.json`](examples/edge-case-discovery-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-scenario-engineering/edge-case-discovery --json
qa skills validate
qa skills eval --skill qa-scenario-engineering/edge-case-discovery
node skills/qa-scenario-engineering/subskills/edge-case-discovery/scripts/check.mjs
```
