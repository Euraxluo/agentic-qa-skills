---
name: qa-test-intelligence/test-execution-planning
version: 1.0.0
license: MIT
description: Turns a curated set into an ordered execution plan with environments, parallelism, entry and exit gates and required evidence per run.
kind: subskill
bundle: qa-test-intelligence
triggers:
  - A curated test set is ready to run
  - A plan needs gate thresholds before a release candidate is tested
inputs:
  - "asset:test_script"
  - "asset:test_case"
  - curated set with risk levels
  - available environments and time windows
outputs:
  - "asset:evidence"
  - execution-plan.json
contract: skill.yaml
---
# Test Execution Planning（`qa-test-intelligence/test-execution-planning`）

> Sub-skill · Bundle [`qa-test-intelligence`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Produce an executable plan whose gates and evidence requirements make a pass/fail decision deterministic.

非目标：
- Do not run the plan; planning never triggers execution.
- Do not redefine which assets are in scope - that is curation.

## 触发条件

- A curated test set is ready to run
- A plan needs gate thresholds before a release candidate is tested

## 工作流

  1. **order-run** — Order execution so smoke and critical paths run first.
  2. **assign-environments** — Assign each item to an environment and parallelism slot.
  3. **declare-gates** — Declare entry, failure and exit gates with explicit thresholds.
  4. **require-evidence** — Name the evidence each run must produce and what a missing artefact means.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `gate-threshold` | What makes a run fail the gate? | Any failed critical result, any blocked critical result, or any missing required evidence fails the gate. |
| `missing-evidence` | The run finished but evidence is missing - pass or fail? | Fail closed: missing evidence is insufficient_evidence, never a pass. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `test_script`, `test_case` | — |
| 输出 | `evidence` | `execution-plan.json` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `evidence` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- A plan never treats a blocked or not-run result as a pass.
- Every planned item names the evidence it must produce.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- the plan lists every curated asset exactly once
- gates declare thresholds for critical and missing-evidence outcomes
- every run item names at least one required evidence kind

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/test-execution-planning-001-contract.yaml`](evals/test-execution-planning-001-contract.yaml) — 契约与资源完整性
- [`evals/test-execution-planning-002-output.yaml`](evals/test-execution-planning-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Treating a blocked or not-run result as a pass in the exit gate
- Planning execution of assets the curated set excluded

## 参考与示例

- [`references/execution-plan-contract.md`](references/execution-plan-contract.md) — Execution plan contract and gate semantics
- [`examples/test-execution-planning-output.json`](examples/test-execution-planning-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-test-intelligence/test-execution-planning --json
qa skills validate
qa skills eval --skill qa-test-intelligence/test-execution-planning
node skills/qa-test-intelligence/subskills/test-execution-planning/scripts/check.mjs
```
