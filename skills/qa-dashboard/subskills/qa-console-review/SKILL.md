---
name: qa-dashboard/qa-console-review
version: 1.0.0
license: MIT
description: Reads the dashboard JSON API and produces a review that keeps static validation, eval checks and runtime evidence as separate verdicts.
kind: subskill
bundle: qa-dashboard
triggers:
  - A release or sprint review needs a QA status statement
  - The console shows red panels and the team needs the follow-up list
inputs:
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_data"
  - dashboard summary, validation, registry, eval and traceability payloads
  - the review audience and deadline
outputs:
  - "asset:evidence"
  - console-review.md
contract: skill.yaml
---
# QA Console Review（`qa-dashboard/qa-console-review`）

> Sub-skill · Bundle [`qa-dashboard`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Produce a console review with one line per health dimension, each labelled pass, fail or not-run, plus owned follow-ups.

非目标：
- Do not merge not-run into pass to make a review look complete.
- Do not modify assets or registry entries from a review.

## 触发条件

- A release or sprint review needs a QA status statement
- The console shows red panels and the team needs the follow-up list

## 工作流

  1. **read-panels** — Read each API panel and record its raw state verbatim.
  2. **label-dimensions** — Label static validation, eval static checks and runtime evidence separately.
  3. **list-followups** — Turn each non-pass state into a follow-up with an owning bundle.
  4. **state-limits** — State what the console cannot prove without runtime evidence.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `not-run-reporting` | How is runtime evidence reported when nothing has run? | As NOT_RUN with the reason; it is never counted as a pass in the review total. |
| `review-scope` | Does a failing eval static check block the review? | Yes: a failing static check means a contract or example is inconsistent, which invalidates the green claim. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` | — |
| 输出 | `evidence` | `console-review.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json`, `dashboard/**` |
| propose | `evidence` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Every review line quotes the state it read from the API.
- Not-run and blocked states are reported as missing, not as pass.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- the review reports static validation, eval static checks and runtime evidence as three separate lines
- every non-pass line names an owning bundle
- the review never reports a NOT_RUN state as pass

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/qa-console-review-001-contract.yaml`](evals/qa-console-review-001-contract.yaml) — 契约与资源完整性
- [`evals/qa-console-review-002-output.yaml`](evals/qa-console-review-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Reporting NOT_RUN runtime evidence as a pass
- Merging the three health dimensions into a single verdict

## 参考与示例

- [`references/console-api-reading.md`](references/console-api-reading.md) — Reading the console API
- [`examples/qa-console-review-output.json`](examples/qa-console-review-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-dashboard/qa-console-review --json
qa skills validate
qa skills eval --skill qa-dashboard/qa-console-review
node skills/qa-dashboard/subskills/qa-console-review/scripts/check.mjs
```
