---
name: qa-failure-intelligence/failure-triage
version: 1.0.0
license: MIT
description: Classifies each non-passing result as product defect, test defect, environment issue or flaky using evidence and the requirement expectation.
kind: subskill
bundle: qa-failure-intelligence
triggers:
  - A run ends with failed, flaky or blocked results
  - A result has been retried and needs a category before anyone acts on it
inputs:
  - "asset:evidence"
  - "asset:test_case"
  - run results with statuses and evidence references
  - the requirement expectation for the failing case
outputs:
  - "asset:defect"
  - triage-report.md
contract: skill.yaml
---
# Failure Triage（`qa-failure-intelligence/failure-triage`）

> Sub-skill · Bundle [`qa-failure-intelligence`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Assign every failed, blocked or flaky result to a category with the evidence that supports the call and the next action.

非目标：
- Do not fix the product or rewrite the test inside triage.
- Do not guess a root cause from the error message alone.

## 触发条件

- A run ends with failed, flaky or blocked results
- A result has been retried and needs a category before anyone acts on it

## 工作流

  1. **read-results** — Read each non-passing result and its evidence refs.
  2. **check-evidence** — Confirm the evidence is bound to run, build, commit and target.
  3. **compare-expectation** — Compare actual to the expected result of the test case.
  4. **classify** — Classify as product, test, environment or flaky and state the next action.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `evidence-sufficient` | Is the evidence sufficient to classify? | If the evidence has no runtime binding or shows no failing assertion, report insufficient_evidence instead of a category. |
| `product-vs-test` | Product defect or test defect? | Product when the requirement expectation holds and the system breaks it; test when the expectation or the assertion is wrong. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `evidence`, `test_case` | — |
| 输出 | `defect` | `triage-report.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `defect` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Every classification cites at least one evidence asset id.
- insufficient_evidence is a legitimate outcome and is never recorded as a pass.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- each triage entry names a category from product, test, environment, flaky, insufficient_evidence
- each entry cites at least one evidence id that exists in the store
- insufficient_evidence entries state what evidence is missing

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/failure-triage-001-contract.yaml`](evals/failure-triage-001-contract.yaml) — 契约与资源完整性
- [`evals/failure-triage-002-output.yaml`](evals/failure-triage-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Classifying a failure from the error message alone without evidence
- Reporting insufficient evidence as a pass

## 参考与示例

- [`references/triage-decision-table.md`](references/triage-decision-table.md) — Triage decision table
- [`examples/failure-triage-output.json`](examples/failure-triage-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-failure-intelligence/failure-triage --json
qa skills validate
qa skills eval --skill qa-failure-intelligence/failure-triage
node skills/qa-failure-intelligence/subskills/failure-triage/scripts/check.mjs
```
