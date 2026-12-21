---
name: qa-test-design/coverage-validation
version: 1.0.0
license: MIT
description: Computes requirement to scenario to test case coverage from relationships and reports the uncovered obligations with reasons.
kind: subskill
bundle: qa-test-design
triggers:
  - A test-design batch is ready for the release gate
  - Someone asks which requirements have no executable test case
inputs:
  - "asset:requirement"
  - "asset:scenario"
  - "asset:test_case"
  - the requirement scope under review
  - accepted relationship graph
outputs:
  - "asset:evidence"
  - coverage-report.json
contract: skill.yaml
---
# Coverage Validation（`qa-test-design/coverage-validation`）

> Sub-skill · Bundle [`qa-test-design`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Give a deterministic coverage verdict per requirement obligation so a release gate can block on facts, not impressions.

非目标：
- Do not estimate coverage from line or code coverage percentages; only relationship-derived QA coverage counts.
- Do not create missing scenarios or cases; report the gap instead.

## 触发条件

- A test-design batch is ready for the release gate
- Someone asks which requirements have no executable test case

## 工作流

  1. **collect-scope** — Collect the requirement obligations in scope, including their acceptance criteria.
  2. **walk-graph** — Walk derived_from and covers relationships to find scenarios and cases per obligation.
  3. **classify-gaps** — Classify each gap as no-scenario, no-case or no-assertion.
  4. **emit-verdict** — Emit a coverage verdict with the exact asset ids behind each number.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `what-counts` | When does a requirement count as covered? | Only when at least one test case is reachable through covers/verifies and that case is not archived. |
| `blocking-gap` | Which gaps block the gate? | A gap on a requirement with priority critical or high blocks; lower priority gaps are warnings. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement`, `scenario`, `test_case` | — |
| 输出 | `evidence` | `coverage-report.json` |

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

- Coverage numbers are derived from relationships only; never from manual claims.
- Every reported gap names the asset ids involved.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- the report lists covered and uncovered requirement ids explicitly
- every uncovered entry names the gap class (no-scenario, no-case, no-assertion)
- coverage percentage equals covered divided by in-scope requirements

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/coverage-validation-001-contract.yaml`](evals/coverage-validation-001-contract.yaml) — 契约与资源完整性
- [`evals/coverage-validation-002-output.yaml`](evals/coverage-validation-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Reporting a coverage percentage without the underlying asset ids
- Counting scenarios as coverage instead of executable test cases

## 参考与示例

- [`references/coverage-definition.md`](references/coverage-definition.md) — Definition of QA coverage
- [`examples/coverage-validation-output.json`](examples/coverage-validation-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-test-design/coverage-validation --json
qa skills validate
qa skills eval --skill qa-test-design/coverage-validation
node skills/qa-test-design/subskills/coverage-validation/scripts/check.mjs
```
