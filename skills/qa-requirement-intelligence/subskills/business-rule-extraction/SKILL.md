---
name: qa-requirement-intelligence/business-rule-extraction
version: 1.0.0
license: MIT
description: Extracts conditions, outcomes and exceptions from prose, policies and code into explicit business_rule assets with worked examples.
kind: subskill
bundle: qa-requirement-intelligence
triggers:
  - A requirement references rules such as eligibility, pricing, limits or permissions
  - Two stakeholders describe the same rule differently
inputs:
  - "asset:requirement"
  - rule text or code reference
  - known exception list from support or policy
outputs:
  - "asset:business_rule"
  - rule-matrix.md
contract: skill.yaml
---
# Business Rule Extraction（`qa-requirement-intelligence/business-rule-extraction`）

> Sub-skill · Bundle [`qa-requirement-intelligence`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Make every implicit rule explicit: conditions, expected outcome and exceptions, each as a business_rule asset linked to the requirement it constrains.

非目标：
- Do not implement or fix the rule; extracting the rule never edits product code.
- Do not collapse distinct exception paths into one rule statement.

## 触发条件

- A requirement references rules such as eligibility, pricing, limits or permissions
- Two stakeholders describe the same rule differently

## 工作流

  1. **collect** — Collect every statement that constrains a value, transition or permission.
  2. **classify** — Classify each rule as validation, calculation, state, access or policy.
  3. **formalise** — Write conditions and outcome as explicit expressions instead of narrative.
  4. **capture-exceptions** — Record exception paths separately and note who can trigger them.
  5. **link-requirement** — Link each rule to the requirement it constrains with derived_from.
     - gate: every business_rule has a derived_from relationship to a requirement

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `exception-or-rule` | Is this a separate rule or an exception to an existing one? | If it changes the outcome only under an enumerated condition, model it as an exception on that rule; otherwise create a new rule. |
| `rule-type` | Which rule_type applies? | Pick validation for accepted input, calculation for derived numbers, state for allowed transitions, access for permissions, policy for org rules. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement` | — |
| 输出 | `business_rule` | `rule-matrix.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `business_rule` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Conditions must be written so a test can evaluate them without reading product code.
- Exceptions are never folded into the main outcome; keep them enumerable.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- payload.rule_type is one of validation, calculation, state, access, policy
- payload.conditions is non-empty and each condition has an expression and an expected value
- each business_rule asset declares a derived_from relationship to a requirement asset

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/business-rule-extraction-001-contract.yaml`](evals/business-rule-extraction-001-contract.yaml) — 契约与资源完整性
- [`evals/business-rule-extraction-002-output.yaml`](evals/business-rule-extraction-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Writing a rule with hedged wording such as "usually" instead of an enumerated condition
- Hiding an exception inside the main outcome text

## 参考与示例

- [`references/business-rule-extraction-guide.md`](references/business-rule-extraction-guide.md) — Extracting rules without inventing them
- [`examples/business-rule-extraction-output.json`](examples/business-rule-extraction-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-requirement-intelligence/business-rule-extraction --json
qa skills validate
qa skills eval --skill qa-requirement-intelligence/business-rule-extraction
node skills/qa-requirement-intelligence/subskills/business-rule-extraction/scripts/check.mjs
```
