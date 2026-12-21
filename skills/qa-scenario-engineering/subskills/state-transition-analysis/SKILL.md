---
name: qa-scenario-engineering/state-transition-analysis
version: 1.0.0
license: MIT
description: Models the states an entity moves through, then derives scenarios for allowed transitions and explicit negatives for forbidden ones.
kind: subskill
bundle: qa-scenario-engineering
triggers:
  - An entity has lifecycle states (draft, pending, consumed, expired, refunded)
  - A defect involved an operation being accepted in the wrong state
inputs:
  - "asset:business_rule"
  - "asset:requirement"
  - entity name and its states
  - operations that change state
outputs:
  - "asset:scenario"
  - state-model.md
contract: skill.yaml
---
# State Transition Analysis（`qa-scenario-engineering/state-transition-analysis`）

> Sub-skill · Bundle [`qa-scenario-engineering`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Produce a state model with transition scenarios that cover every allowed transition and every forbidden one that could cause damage.

非目标：
- Do not model implementation internals such as database columns or queue names.
- Do not enumerate transitions the source material never implies.

## 触发条件

- An entity has lifecycle states (draft, pending, consumed, expired, refunded)
- A defect involved an operation being accepted in the wrong state

## 工作流

  1. **enumerate-states** — List states from the requirement and rule sources with their entry conditions.
  2. **enumerate-events** — List operations and events that can change state.
  3. **build-matrix** — Build the state x event matrix and mark allowed, forbidden and undefined cells.
  4. **emit-transitions** — Emit one scenario per allowed transition and one per damaging forbidden transition.
  5. **mark-undefined** — Report undefined cells as ambiguities instead of inventing behaviour.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `forbidden-worth-covering` | Which forbidden transitions get a negative scenario? | Cover every forbidden transition that could double-charge, leak data or bypass approval; skip the rest. |
| `undefined-cell` | What do we do with a cell the sources never define? | Report it as an ambiguity to requirement-ambiguity-analysis instead of choosing behaviour. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `business_rule`, `requirement` | — |
| 输出 | `scenario` | `state-model.md` |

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

- The state model is explicit: states, events and the matrix are all listed.
- Undefined transitions are surfaced, never assumed.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- every emitted scenario has payload.type=state_transition
- the state model lists at least two states and the events that move between them
- forbidden transitions either have a scenario or a documented reason they are not covered

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/state-transition-analysis-001-contract.yaml`](evals/state-transition-analysis-001-contract.yaml) — 契约与资源完整性
- [`evals/state-transition-analysis-002-output.yaml`](evals/state-transition-analysis-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Assuming behaviour for a state/event cell that no source defines
- Modelling database columns instead of observable entity states

## 参考与示例

- [`references/state-model-notation.md`](references/state-model-notation.md) — State model notation
- [`examples/state-transition-analysis-output.json`](examples/state-transition-analysis-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-scenario-engineering/state-transition-analysis --json
qa skills validate
qa skills eval --skill qa-scenario-engineering/state-transition-analysis
node skills/qa-scenario-engineering/subskills/state-transition-analysis/scripts/check.mjs
```
