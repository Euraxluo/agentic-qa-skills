---
name: qa-asset-governance
version: 1.0.0
license: MIT
description: "Owns the lifecycle of QA assets: deduplication, validation, promotion, versioning, provenance and relationship discovery."
kind: bundle
triggers:
  - Assets enter the store from several skills and need dedupe and validation
  - An asset wants to leave draft and needs a promotion decision
  - Traceability reports show orphan assets or missing relationships
inputs:
  - "asset:scenario"
  - "asset:test_case"
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:test_script"
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_data"
outputs:
  - "asset:scenario"
  - "asset:test_case"
  - "asset:evidence"
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:test_script"
  - "asset:defect"
  - "asset:test_data"
contract: bundle.yaml
---
# Asset Governance（`qa-asset-governance`）

> Skill Bundle · 角色：QA Critic and Asset Governor · 机器可读契约 [`bundle.yaml`](bundle.yaml) · 契约版本 1.0.0

## 定位

Owns the lifecycle of QA assets: deduplication, validation, promotion, versioning, provenance and relationship discovery.

Keep the asset store trustworthy: no duplicate assets, every promotion backed by records, every version and source explainable.

非目标：
- Do not create new QA content; governance promotes, merges or retires what other bundles produced.
- Do not promote an asset whose evidence or review records are missing.

## 触发条件

- Assets enter the store from several skills and need dedupe and validation
- An asset wants to leave draft and needs a promotion decision
- Traceability reports show orphan assets or missing relationships

## Sub-skills

| Sub-skill | 能力 | 输出资产 |
| --- | --- | --- |
| [`asset-deduplication`](subskills/asset-deduplication/SKILL.md) | Reduce duplication without losing coverage: merge equivalent assets, keep the older stable id, and record what was merged. | `scenario`, `test_case` |
| [`asset-validation`](subskills/asset-validation/SKILL.md) | Produce a per-asset validation verdict with explicit check ids, so promotion can cite a record instead of an opinion. | `scenario`, `test_case`, `evidence` |
| [`asset-promotion`](subskills/asset-promotion/SKILL.md) | Move an asset up the lifecycle only when the required records exist and pass, and record the promotion decision with its reasons. | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| [`asset-versioning`](subskills/asset-versioning/SKILL.md) | Make every asset change auditable: a new version, a history entry naming the skill version and schema version in force, and a reset promotion chain. | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| [`provenance-management`](subskills/provenance-management/SKILL.md) | Guarantee that no asset is an orphan: at least one external reference, a capture time, an author and the producing skill version. | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| [`relationship-discovery`](subskills/relationship-discovery/SKILL.md) | Close traceability gaps: every scenario links to a requirement, every test case to a scenario, every script to a test case. | `scenario`, `test_case`, `evidence` |

## 工作流

  1. **detect-duplicates** — Find semantically duplicate assets and propose a merge.
  2. **validate** — Validate structure, contracts, provenance and relationships.
  3. **promote** — Promote assets only when validation, review and evidence support the level.
  4. **version** — Record every content change as a new version with its own history entry.
  5. **audit-provenance** — Audit that every asset states where it came from.
  6. **discover-relationships** — Add missing traceability edges between assets.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `promote-or-hold` | Does this asset earn the next lifecycle level? | Promote only when the required records exist and have result=pass; not_run, blocked and insufficient_evidence never promote. |
| `merge-or-keep` | Are two assets duplicates? | Merge only when they assert the same behaviour on the same scope; otherwise keep both and add a relationship instead. |

## Adapters

- 本 bundle 不声明 adapter，直接以资产与 CLI 输出为边界。

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | — |
| write | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| promote | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| forbidden_side_effects | network access without an approved target; production data writes; bypassing sub-skill validation gates; fabricated validation or review records |

## 质量约束

- A bundle orchestrates its sub-skills; it never reimplements their logic inline.
- A bundle hands off only when the sub-skill invoked last passed its static gate.

## 校验与评测

- 契约：`bundle.yaml` + 每个 sub-skill 的 `skill.yaml` 由 `contracts/skill-contract.schema.json` 校验
- 注册：`registry/skills.json` 必须与磁盘目录、版本、权限、依赖一致
- 评测：`evals/qa-asset-governance-bundle.yaml`，`oracle_policy: static_only`
- 追溯：每个产出资产必须带 provenance 与 traceability_policy 声明的 relationship

## 参考与示例

- [`references/governance-lifecycle.md`](references/governance-lifecycle.md) — Asset lifecycle governance (draft to trusted)
- [`examples/bundle-routing-example.json`](examples/bundle-routing-example.json) — 路由示例

## 命令速查

```bash
qa skills list --bundle qa-asset-governance
qa skills show qa-asset-governance --json
qa skills validate
qa skills eval --skill qa-asset-governance
```
