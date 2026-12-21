---
name: qa-test-intelligence/test-set-curation
version: 1.0.0
license: MIT
description: Curates a reproducible test set from an impact report with explicit include and exclude reasons plus a risk coverage summary.
kind: subskill
bundle: qa-test-intelligence
triggers:
  - An impact report exists and a run set must be chosen
  - A curated set needs to be re-derived after assets changed
inputs:
  - "asset:test_case"
  - "asset:scenario"
  - impact report with impacted assets and gaps
  - time budget or environment constraints
outputs:
  - "asset:evidence"
  - curated-test-set.json
contract: skill.yaml
---
# Test Set Curation（`qa-test-intelligence/test-set-curation`）

> Sub-skill · Bundle [`qa-test-intelligence`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Produce a curated, reproducible set of assets that covers every critical impacted behaviour without unbounded scope growth.

非目标：
- Do not reorder execution or define environments; that is test-execution-planning.
- Do not drop an asset because the set is long - document the exclusion instead.

## 触发条件

- An impact report exists and a run set must be chosen
- A curated set needs to be re-derived after assets changed

## 工作流

  1. **seed-set** — Seed the set with every critical impacted asset.
  2. **add-by-risk** — Add high and medium risk assets while the time budget allows.
  3. **record-exclusions** — Record every excluded asset with a reason and an owner.
  4. **verify-reproducibility** — Recompute the set from the same inputs and confirm it is identical.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `budget-tradeoff` | The set exceeds the budget - what gets cut first? | Cut low risk first, then medium; never cut a critical asset without a documented exclusion and risk owner. |
| `duplicate-coverage` | Two cases cover the same behaviour - keep both? | Keep the lower-layer case; keep the other only when it asserts something the first cannot observe. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `test_case`, `scenario` | — |
| 输出 | `evidence` | `curated-test-set.json` |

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

- The curated set is reproducible from its inputs.
- Exclusions carry a reason and an owner.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- every included asset id exists in the asset store
- every exclusion records a reason and a risk owner
- the set contains every critical impacted asset or an explicit exclusion for it

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/test-set-curation-001-contract.yaml`](evals/test-set-curation-001-contract.yaml) — 契约与资源完整性
- [`evals/test-set-curation-002-output.yaml`](evals/test-set-curation-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Dropping a critical asset to fit a time budget without an exclusion record
- Producing a curated set that changes between two runs on identical inputs

## 参考与示例

- [`references/curation-policy.md`](references/curation-policy.md) — Test set curation policy
- [`examples/test-set-curation-output.json`](examples/test-set-curation-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-test-intelligence/test-set-curation --json
qa skills validate
qa skills eval --skill qa-test-intelligence/test-set-curation
node skills/qa-test-intelligence/subskills/test-set-curation/scripts/check.mjs
```
