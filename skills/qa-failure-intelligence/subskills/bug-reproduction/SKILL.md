---
name: qa-failure-intelligence/bug-reproduction
version: 1.0.0
license: MIT
description: Produces a deterministic reproduction with the exact preconditions, steps and evidence needed to turn an intermittent report into a reliable red case.
kind: subskill
bundle: qa-failure-intelligence
triggers:
  - A triaged failure needs a minimal deterministic reproduction
  - A defect is reported as intermittent and nobody can reproduce it
inputs:
  - "asset:defect"
  - "asset:test_case"
  - triaged category with evidence refs
  - environment where the failure was observed
outputs:
  - "asset:defect"
  - "asset:evidence"
  - reproduction-steps.md
contract: skill.yaml
---
# Bug Reproduction（`qa-failure-intelligence/bug-reproduction`）

> Sub-skill · Bundle [`qa-failure-intelligence`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Make the defect reproducible: a seeded, minimal sequence that fails every time and records the evidence of the failure.

非目标：
- Do not propose a fix; reproduction stops at a reliable red.
- Do not claim a reproduction rate that the evidence does not show.

## 触发条件

- A triaged failure needs a minimal deterministic reproduction
- A defect is reported as intermittent and nobody can reproduce it

## 工作流

  1. **minimise** — Reduce the failing sequence to the smallest precondition set.
  2. **seed** — Replace random or clock-based values with fixed seeds.
  3. **run-attempts** — Run the sequence the allowed number of times and record each outcome.
  4. **capture-evidence** — Capture log, trace or screenshot evidence bound to run, build, commit and target.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `reproduced` | What counts as reproduced? | At least one observed failure with bound evidence and a minimal sequence that a second person can follow. |
| `not-reproducible` | The sequence still does not fail - what now? | Report not_reproducible with the attempts made and the evidence captured; never label it fixed. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `defect`, `test_case` | — |
| 输出 | `defect`, `evidence` | `reproduction-steps.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `defect` |
| write | `evidence` |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Reproduction steps contain concrete values, not placeholders.
- Evidence captured during reproduction carries a complete runtime binding.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- payload.reproduction_steps has at least three concrete steps
- the defect cites at least one evidence asset produced by the reproduction
- payload.reproduction_rate matches the recorded attempt outcomes

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/bug-reproduction-001-contract.yaml`](evals/bug-reproduction-001-contract.yaml) — 契约与资源完整性
- [`evals/bug-reproduction-002-output.yaml`](evals/bug-reproduction-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Declaring a defect fixed because it did not reproduce this time
- Recording a reproduction rate that the attempt table does not support

## 参考与示例

- [`references/reproduction-protocol.md`](references/reproduction-protocol.md) — Reproduction protocol
- [`examples/bug-reproduction-output.json`](examples/bug-reproduction-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-failure-intelligence/bug-reproduction --json
qa skills validate
qa skills eval --skill qa-failure-intelligence/bug-reproduction
node skills/qa-failure-intelligence/subskills/bug-reproduction/scripts/check.mjs
```
