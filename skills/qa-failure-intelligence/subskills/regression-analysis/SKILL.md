---
name: qa-failure-intelligence/regression-analysis
version: 1.0.0
license: MIT
description: Decides which regression cases and scenario updates a defect requires, and verifies the red-to-green trail after the fix.
kind: subskill
bundle: qa-failure-intelligence
triggers:
  - A defect has a root cause and needs a permanent regression case
  - A fix is merged and the team needs proof that the same sequence now passes
inputs:
  - "asset:defect"
  - "asset:test_case"
  - "asset:scenario"
  - defect with root cause and evidence
  - existing cases covering the component
outputs:
  - "asset:test_case"
  - regression-matrix.md
contract: skill.yaml
---
# Regression Analysis（`qa-failure-intelligence/regression-analysis`）

> Sub-skill · Bundle [`qa-failure-intelligence`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Prevent recurrence: name the exact cases to add or update and confirm they fail before the fix and pass after it.

非目标：
- Do not write implementation fixes; this sub-skill produces the regression test assets.
- Do not accept a regression case that passes before the fix.

## 触发条件

- A defect has a root cause and needs a permanent regression case
- A fix is merged and the team needs proof that the same sequence now passes

## 工作流

  1. **find-nearest-case** — Find the existing case closest to the defect, if any.
  2. **derive-case** — Derive the new or updated case from the reproduction sequence.
  3. **verify-red** — Confirm the case fails on the pre-fix build and record that evidence.
  4. **verify-green** — Confirm the case passes on the fixed build and record that evidence.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `new-or-update` | Should we add a case or extend an existing one? | Add a case when the failure mode is new; extend only when the existing case already asserts the same behaviour and needs a boundary. |
| `red-to-green` | What proves the regression case is real? | A failing run on the pre-fix commit and a passing run on the fixed commit, both bound to run, build, commit and target. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `defect`, `test_case`, `scenario` | — |
| 输出 | `test_case` | `regression-matrix.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `test_case` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- A regression case must be red before the fix and green after it.
- The case links back to the defect with reproduces.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- the new or updated test case links to the defect with reproduces
- the analysis records both a failing pre-fix run and a passing post-fix run
- the case asserts the boundary named in the root cause

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/regression-analysis-001-contract.yaml`](evals/regression-analysis-001-contract.yaml) — 契约与资源完整性
- [`evals/regression-analysis-002-output.yaml`](evals/regression-analysis-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Accepting a regression case that already passed before the fix
- Asserting general behaviour instead of the boundary named by the root cause

## 参考与示例

- [`references/regression-case-rubric.md`](references/regression-case-rubric.md) — Regression case rubric
- [`examples/regression-analysis-output.json`](examples/regression-analysis-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-failure-intelligence/regression-analysis --json
qa skills validate
qa skills eval --skill qa-failure-intelligence/regression-analysis
node skills/qa-failure-intelligence/subskills/regression-analysis/scripts/check.mjs
```
