---
name: qa-test-design/test-case-review
version: 1.0.0
license: MIT
description: Applies a fixed rubric to drafted test cases and returns approve or rework with the specific failing rule per case.
kind: subskill
bundle: qa-test-design
triggers:
  - A batch of drafted test cases is ready for a quality gate
  - A test case failed in review and needs a re-review after rework
inputs:
  - "asset:test_case"
  - drafted test case with steps and expected result
  - the review rubric version
outputs:
  - "asset:evidence"
  - test-case-review.json
contract: skill.yaml
---
# Test Case Review（`qa-test-design/test-case-review`）

> Sub-skill · Bundle [`qa-test-design`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Produce a review record per test case that names the rubric rule ids it fails, so rework is mechanical rather than opinionated.

非目标：
- Do not rewrite the test case inside the review; return findings and let generation rework them.
- Do not approve a case whose expected result is not observable.

## 触发条件

- A batch of drafted test cases is ready for a quality gate
- A test case failed in review and needs a re-review after rework

## 工作流

  1. **load-rubric** — Load the rubric rule ids and their acceptance thresholds.
  2. **check-observability** — Check each expectation is observable from outside the system.
  3. **check-granularity** — Check one action and one expectation per step.
  4. **check-traceability** — Check the case links to a scenario and names its data needs.
  5. **decide** — Approve, or return rework with the failing rule ids attached.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `approve-or-rework` | Approve or request rework? | Any failing rule with severity blocker means rework; warnings alone never block the batch. |
| `needs-human` | Does this case need a human reviewer instead of the rubric? | Escalate when the expected result depends on an unstated product decision, and record it as an ambiguity instead. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `test_case` | — |
| 输出 | `evidence` | `test-case-review.json` |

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

- Review findings cite a rubric rule id; free-form opinions are not findings.
- A review never edits the reviewed asset in place.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- every finding references a rubric rule id and a severity of blocker or warning
- approve decisions carry zero blocker findings
- each review record names the reviewed asset id and its version

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/test-case-review-001-contract.yaml`](evals/test-case-review-001-contract.yaml) — 契约与资源完整性
- [`evals/test-case-review-002-output.yaml`](evals/test-case-review-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Approving a case with a blocker finding open
- Rewriting the test case inside the review record

## 参考与示例

- [`references/test-case-review-rubric.md`](references/test-case-review-rubric.md) — Test case review rubric (tc-rubric-v1)
- [`examples/test-case-review-output.json`](examples/test-case-review-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-test-design/test-case-review --json
qa skills validate
qa skills eval --skill qa-test-design/test-case-review
node skills/qa-test-design/subskills/test-case-review/scripts/check.mjs
```
