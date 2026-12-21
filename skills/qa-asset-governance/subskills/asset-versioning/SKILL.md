---
name: qa-asset-governance/asset-versioning
version: 1.0.0
license: MIT
description: Records content changes as new asset versions with their own history entries, keeping asset, schema and skill versions independent.
kind: subskill
bundle: qa-asset-governance
triggers:
  - An asset payload or relationship set changes
  - The asset contract gains a new schema version and assets migrate
inputs:
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_data"
  - current asset with its version history
  - the change being applied
outputs:
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_data"
  - version-history-diff.md
contract: skill.yaml
---
# Asset Versioning（`qa-asset-governance/asset-versioning`）

> Sub-skill · Bundle [`qa-asset-governance`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Make every asset change auditable: a new version, a history entry naming the skill version and schema version in force, and a reset promotion chain.

非目标：
- Do not rewrite history entries; a correction is a new version.
- Do not treat a schema migration as an asset content change.

## 触发条件

- An asset payload or relationship set changes
- The asset contract gains a new schema version and assets migrate

## 工作流

  1. **diff** — Diff payload, scope, tags and relationships against the previous version.
  2. **bump-version** — Increment the asset version and append a history entry.
  3. **record-triplet** — Record asset version, schema version and skill version separately.
  4. **reset-chain** — Reset promotion state when content changed.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `content-or-metadata` | Is this change a content change? | Payload, scope, tags and relationships are content; provenance appends and validation records are metadata and do not bump the version. |
| `schema-bump` | Does a contract schema change bump the asset version? | No: a schema migration keeps the asset version and records the new schema_version plus revalidation_required=true. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` | — |
| 输出 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` | `version-history-diff.md` |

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

- version_history is append-only and the newest entry matches the current version.
- Schema migration never silently bumps the asset version.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- version_history is non-empty and its last entry matches the asset version
- each history entry names skill_version and schema_version separately
- a schema_version change without a version change sets revalidation_required=true

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/asset-versioning-001-contract.yaml`](evals/asset-versioning-001-contract.yaml) — 契约与资源完整性
- [`evals/asset-versioning-002-output.yaml`](evals/asset-versioning-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Bumping the asset version to signal a schema migration
- Editing an older history entry instead of appending a new version

## 参考与示例

- [`references/versioning-rules.md`](references/versioning-rules.md) — Versioning rules and the version triplet
- [`examples/asset-versioning-output.json`](examples/asset-versioning-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-asset-governance/asset-versioning --json
qa skills validate
qa skills eval --skill qa-asset-governance/asset-versioning
node skills/qa-asset-governance/subskills/asset-versioning/scripts/check.mjs
```
