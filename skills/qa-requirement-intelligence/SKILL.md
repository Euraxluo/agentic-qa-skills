---
name: qa-requirement-intelligence
version: 1.0.0
license: MIT
description: Turns raw requirements, tickets and business rules into traceable, testable statements and surfaces what is still ambiguous.
kind: bundle
triggers:
  - A new requirement, user story or PR description needs to become testable QA assets
  - Business rules live in prose or spreadsheets and nobody agrees on the edge cases
  - A reviewer asks which parts of a requirement are still unverifiable
inputs:
  - "asset:requirement"
  - "asset:business_rule"
outputs:
  - "asset:requirement"
  - "asset:business_rule"
contract: bundle.yaml
---
# Requirement Intelligence（`qa-requirement-intelligence`）

> Skill Bundle · 角色：Requirement Analyst · 机器可读契约 [`bundle.yaml`](bundle.yaml) · 契约版本 1.0.0

## 定位

Turns raw requirements, tickets and business rules into traceable, testable statements and surfaces what is still ambiguous.

Produce the requirement anchors every later QA skill depends on: atomic requirement assets, extracted business rules and a ranked ambiguity list.

非目标：
- Do not design test cases or automation; hand them to the scenario and test design bundles.
- Do not invent requirement ids, tickets or acceptance criteria that are absent from the source material.

## 触发条件

- A new requirement, user story or PR description needs to become testable QA assets
- Business rules live in prose or spreadsheets and nobody agrees on the edge cases
- A reviewer asks which parts of a requirement are still unverifiable

## Sub-skills

| Sub-skill | 能力 | 输出资产 |
| --- | --- | --- |
| [`requirement-decomposition`](subskills/requirement-decomposition/SKILL.md) | Produce one requirement asset per verifiable obligation, each with acceptance criteria and a provenance entry pointing at the original source. | `requirement` |
| [`business-rule-extraction`](subskills/business-rule-extraction/SKILL.md) | Make every implicit rule explicit: conditions, expected outcome and exceptions, each as a business_rule asset linked to the requirement it constrains. | `business_rule` |
| [`requirement-ambiguity-analysis`](subskills/requirement-ambiguity-analysis/SKILL.md) | Produce a ranked list of ambiguities, each with the exact quoted text, why it blocks testing and the decision needed to unblock it. | `requirement` |

## 工作流

  1. **register-source** — Record the source reference (ticket, PR, document) that will anchor provenance.
  2. **decompose** — Split the source into atomic requirement statements with acceptance criteria.
  3. **extract-rules** — Lift conditions, outcomes and exceptions into business_rule assets.
  4. **flag-ambiguity** — List every unclear term or missing decision as a ranked ambiguity finding.
  5. **gate-traceability** — Confirm each produced asset carries provenance and the required upstream relationship.
     - gate: every asset has provenance[] and the required relationship type

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `one-obligation-per-asset` | Should two obligations from the same sentence become one asset or two? | Split whenever the obligations can fail independently; keep them together only when a single assertion verifies both. |
| `rule-or-requirement` | Is this statement a requirement or a business rule? | If it constrains how a value is computed, validated or transitioned, it is a business_rule; if it describes observable behaviour, it is a requirement. |

## Adapters

- 本 bundle 不声明 adapter，直接以资产与 CLI 输出为边界。

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `requirement`, `business_rule` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; bypassing sub-skill validation gates; fabricated validation or review records |

## 质量约束

- A bundle orchestrates its sub-skills; it never reimplements their logic inline.
- A bundle hands off only when the sub-skill invoked last passed its static gate.

## 校验与评测

- 契约：`bundle.yaml` + 每个 sub-skill 的 `skill.yaml` 由 `contracts/skill-contract.schema.json` 校验
- 注册：`registry/skills.json` 必须与磁盘目录、版本、权限、依赖一致
- 评测：`evals/qa-requirement-intelligence-bundle.yaml`，`oracle_policy: static_only`
- 追溯：每个产出资产必须带 provenance 与 traceability_policy 声明的 relationship

## 参考与示例

- [`references/requirement-intelligence-map.md`](references/requirement-intelligence-map.md) — Requirement intelligence bundle map
- [`examples/bundle-routing-example.json`](examples/bundle-routing-example.json) — 路由示例

## 命令速查

```bash
qa skills list --bundle qa-requirement-intelligence
qa skills show qa-requirement-intelligence --json
qa skills validate
qa skills eval --skill qa-requirement-intelligence
```
