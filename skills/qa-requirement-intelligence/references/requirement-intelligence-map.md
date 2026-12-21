# Requirement intelligence bundle map

> Requirement Intelligence → Requirement Intelligence · 适用于 `qa-requirement-intelligence` v1.0.0

## 适用场景

- A new requirement, user story or PR description needs to become testable QA assets
- Business rules live in prose or spreadsheets and nobody agrees on the edge cases
- A reviewer asks which parts of a requirement are still unverifiable

## 规则

1. Ambiguity is output, not failure: an undocumented assumption is a defect in the requirement asset, not a reason to stop.
2. Every requirement asset must name a source reference. Once a requirement asset is trusted, later edits only arrive through asset-versioning.
3. The ambiguity score is deterministic: each open finding adds 1, each finding that blocks a scenario adds 2.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `business_rule` |
| 输出资产 | `requirement`, `business_rule` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not design test cases or automation; hand them to the scenario and test design bundles.
- Do not invent requirement ids, tickets or acceptance criteria that are absent from the source material.
