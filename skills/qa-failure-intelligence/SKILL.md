---
name: qa-failure-intelligence
version: 1.0.0
license: MIT
description: "Explains failures: triage, reproduction, root cause, flakiness and regression analysis, each grounded in bound evidence."
kind: bundle
triggers:
  - A run reports failed, flaky or blocked results
  - A production incident needs a regression case and a root cause
inputs:
  - "asset:evidence"
  - "asset:test_case"
  - "asset:defect"
  - "asset:test_script"
  - "asset:scenario"
outputs:
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_case"
contract: bundle.yaml
---
# Failure Intelligence（`qa-failure-intelligence`）

> Skill Bundle · 角色：Failure Analyst · 机器可读契约 [`bundle.yaml`](bundle.yaml) · 契约版本 1.0.0

## 定位

Explains failures: triage, reproduction, root cause, flakiness and regression analysis, each grounded in bound evidence.

Turn an unlabelled red run into a decision: reproduce, fix, rerun, quarantine or accept, with evidence bound to the run.

非目标：
- Do not declare a fix without a red-to-green reproduction trail.
- Do not classify a failure as flaky without evidence of differing outcomes for the same build and commit.

## 触发条件

- A run reports failed, flaky or blocked results
- A production incident needs a regression case and a root cause

## Sub-skills

| Sub-skill | 能力 | 输出资产 |
| --- | --- | --- |
| [`failure-triage`](subskills/failure-triage/SKILL.md) | Assign every failed, blocked or flaky result to a category with the evidence that supports the call and the next action. | `defect` |
| [`bug-reproduction`](subskills/bug-reproduction/SKILL.md) | Make the defect reproducible: a seeded, minimal sequence that fails every time and records the evidence of the failure. | `defect`, `evidence` |
| [`root-cause-analysis`](subskills/root-cause-analysis/SKILL.md) | Answer "why" with a falsifiable claim backed by evidence and a pointer to the code or configuration responsible. | `defect`, `evidence` |
| [`flaky-test-detection`](subskills/flaky-test-detection/SKILL.md) | Decide whether a test is flaky, with the paired pass and fail evidence for the same build and commit, or prove that it is consistently broken. | `evidence` |
| [`regression-analysis`](subskills/regression-analysis/SKILL.md) | Prevent recurrence: name the exact cases to add or update and confirm they fail before the fix and pass after it. | `test_case` |

## 工作流

  1. **triage** — Classify each non-passing result as product, test, environment or flaky.
  2. **reproduce** — Reproduce the defect deterministically and capture evidence.
  3. **analyse-cause** — Locate the root cause from evidence, not from guesses.
  4. **check-regression** — Decide which cases must be added or updated to prevent recurrence.
  5. **gate-evidence** — Block any conclusion that cites evidence without a run/build/commit/target binding.
     - gate: every cited evidence asset carries a complete runtime binding

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `product-or-test` | Is this failure a product defect or a test defect? | If the expected result is still correct per the requirement, it is a test defect; otherwise it is a product defect. |
| `flaky-or-broken` | Is this flaky or consistently broken? | Same build and commit with differing outcomes means flaky; consistent failure means broken and must not be quarantined. |

## Adapters

- 本 bundle 不声明 adapter，直接以资产与 CLI 输出为边界。

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `defect` |
| write | `evidence` |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; bypassing sub-skill validation gates; fabricated validation or review records |

## 质量约束

- A bundle orchestrates its sub-skills; it never reimplements their logic inline.
- A bundle hands off only when the sub-skill invoked last passed its static gate.

## 校验与评测

- 契约：`bundle.yaml` + 每个 sub-skill 的 `skill.yaml` 由 `contracts/skill-contract.schema.json` 校验
- 注册：`registry/skills.json` 必须与磁盘目录、版本、权限、依赖一致
- 评测：`evals/qa-failure-intelligence-bundle.yaml`，`oracle_policy: static_only`
- 追溯：每个产出资产必须带 provenance 与 traceability_policy 声明的 relationship

## 参考与示例

- [`references/failure-intelligence-map.md`](references/failure-intelligence-map.md) — Failure intelligence bundle map
- [`examples/bundle-routing-example.json`](examples/bundle-routing-example.json) — 路由示例

## 命令速查

```bash
qa skills list --bundle qa-failure-intelligence
qa skills show qa-failure-intelligence --json
qa skills validate
qa skills eval --skill qa-failure-intelligence
```
