---
name: qa-requirement-intelligence/requirement-decomposition
version: 1.0.0
license: MIT
description: Splits a requirement source into atomic, independently verifiable requirement assets with acceptance criteria and source provenance.
kind: subskill
bundle: qa-requirement-intelligence
triggers:
  - A ticket or PR description arrives with acceptance criteria in prose
  - A requirement asset is too coarse to attach a scenario to
inputs:
  - "asset:requirement"
  - requirement source text with a ticket or document reference
  - target component and owner
outputs:
  - "asset:requirement"
  - decomposition-matrix.md
contract: skill.yaml
---
# Requirement Decomposition（`qa-requirement-intelligence/requirement-decomposition`）

> Sub-skill · Bundle [`qa-requirement-intelligence`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Produce one requirement asset per verifiable obligation, each with acceptance criteria and a provenance entry pointing at the original source.

非目标：
- Do not write scenarios or test cases; that is scenario-generation territory.
- Do not resolve ambiguity silently - record it for requirement-ambiguity-analysis.

## 触发条件

- A ticket or PR description arrives with acceptance criteria in prose
- A requirement asset is too coarse to attach a scenario to

## 工作流

  1. **read-source** — Read the source and quote the exact sentence behind each obligation.
  2. **split-obligations** — Split into statements that can fail independently of each other.
  3. **write-criteria** — Give each statement acceptance criteria with stable ac- ids.
  4. **record-provenance** — Record the source reference, capture time and author on every asset.
  5. **self-check** — Verify ids are unique and prefixed req-, criteria are testable, and provenance is present.
     - gate: contract + traceability checks pass before handoff

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `split-rule` | Does this sentence contain one obligation or several? | If two obligations could be true/false independently, split them; otherwise keep one asset. |
| `criteria-shape` | Is the acceptance criterion observable by a test? | Rewrite until the criterion names an observable output, state or error; otherwise mark it as an ambiguity instead. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement` | — |
| 输出 | `requirement` | `decomposition-matrix.md` |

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

- Requirement statements keep the source wording where it is already precise; do not paraphrase away constraints.
- Every acceptance criterion needs a stable ac- id so scenarios and test cases can reference it.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- asset_id matches ^req-[a-z0-9][a-z0-9._-]*$ and is unique in the store
- payload.acceptance_criteria is non-empty and every criterion has an ac- id and text of at least 5 characters
- provenance[] contains at least one entry with an external reference (ticket, PR or document)

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/requirement-decomposition-001-contract.yaml`](evals/requirement-decomposition-001-contract.yaml) — 契约与资源完整性
- [`evals/requirement-decomposition-002-output.yaml`](evals/requirement-decomposition-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Merging two independent obligations into one asset so neither can fail alone
- Inventing a ticket reference that does not exist in the source material

## 参考与示例

- [`references/decomposition-rules.md`](references/decomposition-rules.md) — Decomposition rules and acceptance criteria format
- [`examples/requirement-decomposition-output.json`](examples/requirement-decomposition-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-requirement-intelligence/requirement-decomposition --json
qa skills validate
qa skills eval --skill qa-requirement-intelligence/requirement-decomposition
node skills/qa-requirement-intelligence/subskills/requirement-decomposition/scripts/check.mjs
```
