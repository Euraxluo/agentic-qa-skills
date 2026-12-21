---
name: qa-requirement-intelligence/requirement-ambiguity-analysis
version: 1.0.0
license: MIT
description: Finds undefined terms, contradictory statements and missing decisions in a requirement set and ranks them by their impact on testability.
kind: subskill
bundle: qa-requirement-intelligence
triggers:
  - A requirement set is about to enter scenario design and reviewers disagree on interpretation
  - A scenario cannot be written because a boundary or a term is undefined
inputs:
  - "asset:requirement"
  - "asset:business_rule"
  - the requirement set under review
  - glossary or prior decisions if they exist
outputs:
  - "asset:requirement"
  - ambiguity-report.md
contract: skill.yaml
---
# Requirement Ambiguity Analysis（`qa-requirement-intelligence/requirement-ambiguity-analysis`）

> Sub-skill · Bundle [`qa-requirement-intelligence`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Produce a ranked list of ambiguities, each with the exact quoted text, why it blocks testing and the decision needed to unblock it.

非目标：
- Do not decide the ambiguity yourself by picking a plausible reading.
- Do not report style or wording preferences that do not affect verification.

## 触发条件

- A requirement set is about to enter scenario design and reviewers disagree on interpretation
- A scenario cannot be written because a boundary or a term is undefined

## 工作流

  1. **collect-terms** — List every term that carries meaning for verification (timeouts, limits, roles).
  2. **check-definitions** — Flag each term with no definition in the source material or glossary.
  3. **check-contradictions** — Compare statements for conflicting numbers, ordering or ownership.
  4. **rank** — Rank each finding by whether it blocks a scenario or a test case today.
  5. **ask-specific** — Write the exact question a product owner can answer in one sentence.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `blocks-testing` | Does this ambiguity block a scenario or test case today? | If no scenario can be written without guessing, severity is high; if a scenario exists but its expected value is uncertain, medium; otherwise low. |
| `missing-vs-contradictory` | Is the finding missing information or a contradiction? | Contradictions always outrank missing information because both readings cannot be tested at once. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement`, `business_rule` | — |
| 输出 | `requirement` | `ambiguity-report.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `requirement` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Every finding quotes the source text verbatim; paraphrase only in the discussion field.
- Findings never propose a product decision as if it were already made.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- every finding has a verbatim quote, a severity and a single-sentence decision question
- at least one finding is recorded when a term used by an acceptance criterion is undefined
- severity values are limited to low, medium, high

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/requirement-ambiguity-analysis-001-contract.yaml`](evals/requirement-ambiguity-analysis-001-contract.yaml) — 契约与资源完整性
- [`evals/requirement-ambiguity-analysis-002-output.yaml`](evals/requirement-ambiguity-analysis-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Resolving the ambiguity by choosing a plausible reading instead of asking
- Listing wording preferences as blocking ambiguities

## 参考与示例

- [`references/ambiguity-detection-checklist.md`](references/ambiguity-detection-checklist.md) — Ambiguity detection checklist
- [`examples/requirement-ambiguity-analysis-output.json`](examples/requirement-ambiguity-analysis-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-requirement-intelligence/requirement-ambiguity-analysis --json
qa skills validate
qa skills eval --skill qa-requirement-intelligence/requirement-ambiguity-analysis
node skills/qa-requirement-intelligence/subskills/requirement-ambiguity-analysis/scripts/check.mjs
```
