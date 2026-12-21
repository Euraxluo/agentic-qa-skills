---
name: qa-test-design
version: 1.0.0
license: MIT
description: Turns scenarios into executable-ready test cases, reviews them against a fixed rubric and validates that the resulting coverage map has no holes.
kind: bundle
triggers:
  - Scenarios exist and someone needs executable steps with expected results
  - A reviewer asks whether the test set actually covers every requirement
inputs:
  - "asset:scenario"
  - "asset:test_case"
  - "asset:requirement"
outputs:
  - "asset:test_case"
  - "asset:evidence"
contract: bundle.yaml
---
# Test Design（`qa-test-design`）

> Skill Bundle · 角色：Test Designer · 机器可读契约 [`bundle.yaml`](bundle.yaml) · 契约版本 1.0.0

## 定位

Turns scenarios into executable-ready test cases, reviews them against a fixed rubric and validates that the resulting coverage map has no holes.

Deliver test cases that a human or an automation adapter can execute without re-reading the requirement, plus a coverage verdict per requirement.

非目标：
- Do not write framework code or selectors; automation belongs to qa-test-automation.
- Do not accept a test case whose expected result is not observable from outside the system.

## 触发条件

- Scenarios exist and someone needs executable steps with expected results
- A reviewer asks whether the test set actually covers every requirement

## Sub-skills

| Sub-skill | 能力 | 输出资产 |
| --- | --- | --- |
| [`test-case-generation`](subskills/test-case-generation/SKILL.md) | Produce test cases whose steps a human or adapter can execute verbatim, with one observable expectation per step. | `test_case` |
| [`test-case-review`](subskills/test-case-review/SKILL.md) | Produce a review record per test case that names the rubric rule ids it fails, so rework is mechanical rather than opinionated. | `evidence` |
| [`coverage-validation`](subskills/coverage-validation/SKILL.md) | Give a deterministic coverage verdict per requirement obligation so a release gate can block on facts, not impressions. | `evidence` |

## 工作流

  1. **select-scenarios** — Pick scenarios to realise and fix their execution layer.
  2. **write-cases** — Write steps with one action and one observable expectation each.
  3. **review-cases** — Run the review rubric on every drafted case.
  4. **validate-coverage** — Confirm every requirement obligation maps to at least one test case.
  5. **gate-coverage** — Block handoff while any critical requirement has no covering test case.
     - gate: coverage-validation reports zero uncovered critical requirements

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `layer-choice` | Which test layer should this scenario run at? | Choose the lowest layer that can observe the expected result; move up only when the behaviour is only visible end to end. |
| `automatable` | Is the case automatable today? | Mark automatable=false only when a human judgement or an unavailable environment is required, and say which. |

## Adapters

- 本 bundle 不声明 adapter，直接以资产与 CLI 输出为边界。

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `test_case` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; bypassing sub-skill validation gates; fabricated validation or review records |

## 质量约束

- A bundle orchestrates its sub-skills; it never reimplements their logic inline.
- A bundle hands off only when the sub-skill invoked last passed its static gate.

## 校验与评测

- 契约：`bundle.yaml` + 每个 sub-skill 的 `skill.yaml` 由 `contracts/skill-contract.schema.json` 校验
- 注册：`registry/skills.json` 必须与磁盘目录、版本、权限、依赖一致
- 评测：`evals/qa-test-design-bundle.yaml`，`oracle_policy: static_only`
- 追溯：每个产出资产必须带 provenance 与 traceability_policy 声明的 relationship

## 参考与示例

- [`references/test-design-map.md`](references/test-design-map.md) — Test design bundle map
- [`examples/bundle-routing-example.json`](examples/bundle-routing-example.json) — 路由示例

## 命令速查

```bash
qa skills list --bundle qa-test-design
qa skills show qa-test-design --json
qa skills validate
qa skills eval --skill qa-test-design
```
