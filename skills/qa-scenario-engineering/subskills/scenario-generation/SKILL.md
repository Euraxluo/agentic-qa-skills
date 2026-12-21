---
name: qa-scenario-engineering/scenario-generation
version: 1.0.0
license: MIT
description: Writes behaviour-level Given/When/Then scenarios for a requirement obligation, with actor, risk level and data needs.
kind: subskill
bundle: qa-scenario-engineering
triggers:
  - A requirement asset has no scenario yet
  - A requirement changed and its scenarios need to be revisited
inputs:
  - "asset:requirement"
  - requirement asset with acceptance criteria
  - actor or role that triggers the behaviour
outputs:
  - "asset:scenario"
  - scenario-outline.md
contract: skill.yaml
---
# Scenario Generation（`qa-scenario-engineering/scenario-generation`）

> Sub-skill · Bundle [`qa-scenario-engineering`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Ensure every requirement obligation has at least one scenario that describes observable behaviour a test could assert.

非目标：
- Do not specify selectors, endpoints or fixture ids - that is test-case and automation work.
- Do not create scenarios for requirements that have no source reference.

## 触发条件

- A requirement asset has no scenario yet
- A requirement changed and its scenarios need to be revisited

## 工作流

  1. **pick-obligation** — Select the requirement obligation and quote its acceptance criteria.
  2. **name-actor** — Name the actor and the precondition state the behaviour assumes.
  3. **write-behaviour** — Write given/when/then using observable outcomes only.
  4. **assign-risk** — Assign risk_level from the requirement priority and blast radius.
  5. **link-requirement** — Declare derived_from to the requirement asset.
     - gate: every scenario has exactly one primary derived_from relationship

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `one-behaviour` | Does this scenario assert exactly one behaviour? | If the then-clause lists outcomes that can fail independently, split into separate scenarios. |
| `risk-level` | Which risk level fits? | Use the requirement priority; raise it one level when the behaviour is security, payment or data-integrity related. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement` | — |
| 输出 | `scenario` | `scenario-outline.md` |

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

- Scenario text is behaviour-level and must not mention implementation details.
- Every then-clause must be observable from outside the system.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- asset_id matches ^scn-[a-z0-9][a-z0-9._-]*$
- payload.given, payload.when and payload.then are non-empty arrays
- each scenario declares derived_from to a requirement asset

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/scenario-generation-001-contract.yaml`](evals/scenario-generation-001-contract.yaml) — 契约与资源完整性
- [`evals/scenario-generation-002-output.yaml`](evals/scenario-generation-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Writing selector or endpoint details into a scenario
- Leaving then-clauses non-observable, such as "the system handles it correctly"

## 参考与示例

- [`references/scenario-writing-guide.md`](references/scenario-writing-guide.md) — Writing behaviour-level scenarios
- [`examples/scenario-generation-output.json`](examples/scenario-generation-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-scenario-engineering/scenario-generation --json
qa skills validate
qa skills eval --skill qa-scenario-engineering/scenario-generation
node skills/qa-scenario-engineering/subskills/scenario-generation/scripts/check.mjs
```
