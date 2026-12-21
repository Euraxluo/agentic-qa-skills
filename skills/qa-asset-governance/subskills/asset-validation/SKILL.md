---
name: qa-asset-governance/asset-validation
version: 1.0.0
license: MIT
description: Validates assets against the envelope, payload, provenance and relationship contracts and records the outcome as validation records.
kind: subskill
bundle: qa-asset-governance
triggers:
  - An asset is proposed and needs a contract verdict
  - A contract version changed and assets need revalidation
inputs:
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_data"
  - asset records under validation
  - contract schema versions in force
outputs:
  - "asset:scenario"
  - "asset:test_case"
  - "asset:evidence"
  - validation-report.json
contract: skill.yaml
---
# Asset Validation（`qa-asset-governance/asset-validation`）

> Sub-skill · Bundle [`qa-asset-governance`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Produce a per-asset validation verdict with explicit check ids, so promotion can cite a record instead of an opinion.

非目标：
- Do not repair the asset inside validation; return findings and let the producing skill fix them.
- Do not treat not_run or blocked checks as passing checks.

## 触发条件

- An asset is proposed and needs a contract verdict
- A contract version changed and assets need revalidation

## 工作流

  1. **load-contracts** — Load the envelope, payload and relationship schemas for the asset type.
  2. **validate-structure** — Validate envelope and payload structure against the schemas.
  3. **validate-traceability** — Check id prefix, provenance binding and required relationships.
  4. **record** — Append a validation record with per-check statuses and the contract version.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `verdict` | What is the overall verdict? | pass only when every required check passed; any failed check means fail; missing inputs mean not_run, never pass. |
| `revalidation` | Does this asset need revalidation? | Set revalidation_required when the contract version or the generating skill version differs from the recorded one. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` | — |
| 输出 | `scenario`, `test_case`, `evidence` | `validation-report.json` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | — |
| write | `scenario`, `test_case`, `evidence` |
| promote | `scenario`, `test_case`, `evidence` |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Validation records are append-only and never rewritten.
- Each record names the contract version it validated against.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- every validation record lists per-check statuses with pass, fail, not_run, blocked or insufficient_evidence
- the record names the contract schema version
- an asset with revalidation_required=true may not claim proven or trusted

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/asset-validation-001-contract.yaml`](evals/asset-validation-001-contract.yaml) — 契约与资源完整性
- [`evals/asset-validation-002-output.yaml`](evals/asset-validation-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Recording pass when a required check was not_run
- Rewriting an earlier validation record instead of appending a new one

## 参考与示例

- [`references/validation-check-catalog.md`](references/validation-check-catalog.md) — Validation check catalog
- [`examples/asset-validation-output.json`](examples/asset-validation-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-asset-governance/asset-validation --json
qa skills validate
qa skills eval --skill qa-asset-governance/asset-validation
node skills/qa-asset-governance/subskills/asset-validation/scripts/check.mjs
```
