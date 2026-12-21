# Decomposition rules and acceptance criteria format

> Requirement Intelligence → Requirement Decomposition · 适用于 `qa-requirement-intelligence/requirement-decomposition` v1.0.0

## 适用场景

- A ticket or PR description arrives with acceptance criteria in prose
- A requirement asset is too coarse to attach a scenario to

## 规则

1. Granularity=atomic yields one requirement asset per obligation; granularity=coarse keeps one asset per paragraph and is meant for triage only.
2. Acceptance criteria ids restart per asset: ac-1, ac-2, ... and never renumber after publication.
3. A decomposed requirement inherits the source ticket in provenance[].reference so coverage reports can group by source.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement` |
| 输出资产 | `requirement` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not write scenarios or test cases; that is scenario-generation territory.
- Do not resolve ambiguity silently - record it for requirement-ambiguity-analysis.
