# Ambiguity detection checklist

> Requirement Intelligence → Requirement Ambiguity Analysis · 适用于 `qa-requirement-intelligence/requirement-ambiguity-analysis` v1.0.0

## 适用场景

- A requirement set is about to enter scenario design and reviewers disagree on interpretation
- A scenario cannot be written because a boundary or a term is undefined

## 规则

1. Score = 1 per open finding, +2 when the finding blocks a scenario, +3 when it contradicts a second requirement.
2. A finding is closed only by a decision recorded in the requirement asset provenance, never by an assumption.
3. Common patterns: undefined units (seconds vs minutes), unbounded sets (which roles), unstated clock source, silent ordering.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `business_rule` |
| 输出资产 | `requirement` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not decide the ambiguity yourself by picking a plausible reading.
- Do not report style or wording preferences that do not affect verification.
