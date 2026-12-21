---
name: qa-asset-governance/asset-promotion
version: 1.0.0
license: MIT
description: Decides lifecycle promotion from validation, review and runtime evidence and refuses promotion when the chain is incomplete.
kind: subskill
bundle: qa-asset-governance
triggers:
  - An asset is validated and its producer asks for promotion
  - A release gate requires proven assets for critical coverage
inputs:
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_data"
  - asset with validation and review records
  - target lifecycle level
outputs:
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_data"
  - promotion-decision.json
contract: skill.yaml
---
# Asset Promotion（`qa-asset-governance/asset-promotion`）

> Sub-skill · Bundle [`qa-asset-governance`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Move an asset up the lifecycle only when the required records exist and pass, and record the promotion decision with its reasons.

非目标：
- Do not promote an asset to proven without a bound runtime record and resolvable evidence.
- Do not promote on the strength of a verbal approval; reviews must be recorded.

## 触发条件

- An asset is validated and its producer asks for promotion
- A release gate requires proven assets for critical coverage

## 工作流

  1. **check-chain** — Check which required records exist for the target level.
  2. **check-evidence** — Resolve every evidence reference and confirm its runtime binding.
  3. **check-provenance** — For trusted, confirm at least two independent provenance sources.
  4. **decide** — Promote, hold, or demote with the reasons recorded.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `chain-incomplete` | A required record is missing - promote or hold? | Hold. Report the missing record kind and keep the current lifecycle level. |
| `evidence-unbound` | Evidence exists but has no runtime binding - acceptable? | Not acceptable: an unbound evidence asset cannot support the proven level. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` | — |
| 输出 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` | `promotion-decision.json` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | — |
| write | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| promote | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Promotion decisions cite the record ids they rely on.
- A demotion is recorded with a reason, never silently applied.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- proven requires a passing runtime record with run_id, build_id, commit and target
- reviewed requires a passing review record naming the reviewer
- trusted requires at least two independent provenance sources

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/asset-promotion-001-contract.yaml`](evals/asset-promotion-001-contract.yaml) — 契约与资源完整性
- [`evals/asset-promotion-002-output.yaml`](evals/asset-promotion-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Promoting to proven with evidence that has no runtime binding
- Treating a verbal approval as a review record

## 参考与示例

- [`references/promotion-gate-matrix.md`](references/promotion-gate-matrix.md) — Promotion gate matrix
- [`examples/asset-promotion-output.json`](examples/asset-promotion-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-asset-governance/asset-promotion --json
qa skills validate
qa skills eval --skill qa-asset-governance/asset-promotion
node skills/qa-asset-governance/subskills/asset-promotion/scripts/check.mjs
```
