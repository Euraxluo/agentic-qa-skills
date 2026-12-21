---
name: qa-asset-governance/asset-deduplication
version: 1.0.0
license: MIT
description: Finds assets that assert the same behaviour on the same scope and proposes a deterministic merge that keeps the surviving id stable.
kind: subskill
bundle: qa-asset-governance
triggers:
  - Multiple skills produced scenarios or cases for the same requirement
  - A review spots two assets with near-identical text
inputs:
  - "asset:scenario"
  - "asset:test_case"
  - "asset:requirement"
  - candidate asset set within one component scope
  - existing duplicate reports if any
outputs:
  - "asset:scenario"
  - "asset:test_case"
  - dedupe-report.json
contract: skill.yaml
---
# Asset Deduplication（`qa-asset-governance/asset-deduplication`）

> Sub-skill · Bundle [`qa-asset-governance`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Reduce duplication without losing coverage: merge equivalent assets, keep the older stable id, and record what was merged.

非目标：
- Do not merge assets that assert different behaviour, even if the wording is close.
- Do not delete the losing asset id outright; supersede it so references keep resolving.

## 触发条件

- Multiple skills produced scenarios or cases for the same requirement
- A review spots two assets with near-identical text

## 工作流

  1. **normalise** — Normalise titles and payloads (case, whitespace, punctuation) before comparing.
  2. **score-pairs** — Score candidate pairs on text similarity plus scope overlap.
  3. **confirm-behaviour** — Confirm the pair asserts the same behaviour before merging.
  4. **merge** — Merge into the older id and supersede the newer one.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `merge-or-relate` | Merge or merely relate? | Merge only when behaviour and scope match; when scope differs, keep both and add a relationship. |
| `survivor-id` | Which id survives a merge? | The older id with more incoming relationships survives; the other is marked superseded. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `scenario`, `test_case`, `requirement` | — |
| 输出 | `scenario`, `test_case` | `dedupe-report.json` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | — |
| write | `scenario`, `test_case` |
| promote | `scenario`, `test_case` |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- A merge never reduces requirement coverage.
- Superseded ids stay resolvable through supersedes relationships.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- every merge names the surviving id and the superseded id
- the merged asset keeps the union of both provenance lists
- no requirement loses its last covering test case through a merge

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/asset-deduplication-001-contract.yaml`](evals/asset-deduplication-001-contract.yaml) — 契约与资源完整性
- [`evals/asset-deduplication-002-output.yaml`](evals/asset-deduplication-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Merging two assets because the wording is similar without checking scope
- Deleting a duplicate id so existing references break

## 参考与示例

- [`references/dedupe-decision-guide.md`](references/dedupe-decision-guide.md) — Deduplication decision guide
- [`examples/asset-deduplication-output.json`](examples/asset-deduplication-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-asset-governance/asset-deduplication --json
qa skills validate
qa skills eval --skill qa-asset-governance/asset-deduplication
node skills/qa-asset-governance/subskills/asset-deduplication/scripts/check.mjs
```
