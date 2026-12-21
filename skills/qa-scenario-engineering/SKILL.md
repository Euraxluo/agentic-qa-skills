---
name: qa-scenario-engineering
version: 1.0.0
license: MIT
description: "Turns requirement anchors into behavioural scenarios: happy paths, edge cases and state transitions, each traceable back to a requirement."
kind: bundle
triggers:
  - Requirement assets are validated and someone asks "what should we actually test?"
  - A coverage gap is reported for a requirement that has no scenario
inputs:
  - "asset:requirement"
  - "asset:business_rule"
outputs:
  - "asset:scenario"
contract: bundle.yaml
---
# Scenario Engineering（`qa-scenario-engineering`）

> Skill Bundle · 角色：Scenario Designer · 机器可读契约 [`bundle.yaml`](bundle.yaml) · 契约版本 1.0.0

## 定位

Turns requirement anchors into behavioural scenarios: happy paths, edge cases and state transitions, each traceable back to a requirement.

Produce a scenario set that covers each requirement obligation from normal, boundary and transition perspectives without guessing at undefined behaviour.

非目标：
- Do not write executable steps or selectors; scenario design stops at observable behaviour.
- Do not add requirements that the requirement bundle never produced.

## 触发条件

- Requirement assets are validated and someone asks "what should we actually test?"
- A coverage gap is reported for a requirement that has no scenario

## Sub-skills

| Sub-skill | 能力 | 输出资产 |
| --- | --- | --- |
| [`scenario-generation`](subskills/scenario-generation/SKILL.md) | Ensure every requirement obligation has at least one scenario that describes observable behaviour a test could assert. | `scenario` |
| [`edge-case-discovery`](subskills/edge-case-discovery/SKILL.md) | Cover the boundaries and failure modes of each business rule with explicitly derived edge scenarios and a stated derivation technique. | `scenario` |
| [`state-transition-analysis`](subskills/state-transition-analysis/SKILL.md) | Produce a state model with transition scenarios that cover every allowed transition and every forbidden one that could cause damage. | `scenario` |

## 工作流

  1. **enumerate-behaviour** — Enumerate observable behaviours per requirement obligation.
  2. **design-happy-paths** — Write one happy path scenario per obligation with explicit preconditions.
  3. **hunt-edges** — Add boundary, negative and concurrency scenarios around each rule.
  4. **model-transitions** — Model state machines and cover every allowed and forbidden transition.
  5. **gate-upstream-link** — Confirm each scenario declares derived_from to the requirement that motivated it.
     - gate: every scenario resolves to a requirement asset

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `scenario-or-test-case` | Is this detail a scenario step or a test case step? | If it names concrete data, endpoints or selectors, it belongs in a test case; scenarios stay behaviour-level. |
| `split-negative` | Should a negative case reuse the happy path scenario? | Give every negative outcome its own scenario so failures point at one behaviour. |

## Adapters

- 本 bundle 不声明 adapter，直接以资产与 CLI 输出为边界。

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `scenario` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; bypassing sub-skill validation gates; fabricated validation or review records |

## 质量约束

- A bundle orchestrates its sub-skills; it never reimplements their logic inline.
- A bundle hands off only when the sub-skill invoked last passed its static gate.

## 校验与评测

- 契约：`bundle.yaml` + 每个 sub-skill 的 `skill.yaml` 由 `contracts/skill-contract.schema.json` 校验
- 注册：`registry/skills.json` 必须与磁盘目录、版本、权限、依赖一致
- 评测：`evals/qa-scenario-engineering-bundle.yaml`，`oracle_policy: static_only`
- 追溯：每个产出资产必须带 provenance 与 traceability_policy 声明的 relationship

## 参考与示例

- [`references/scenario-engineering-map.md`](references/scenario-engineering-map.md) — Scenario engineering bundle map
- [`examples/bundle-routing-example.json`](examples/bundle-routing-example.json) — 路由示例

## 命令速查

```bash
qa skills list --bundle qa-scenario-engineering
qa skills show qa-scenario-engineering --json
qa skills validate
qa skills eval --skill qa-scenario-engineering
```
