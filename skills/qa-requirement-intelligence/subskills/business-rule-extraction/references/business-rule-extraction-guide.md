# Extracting rules without inventing them

> Requirement Intelligence → Business Rule Extraction · 适用于 `qa-requirement-intelligence/business-rule-extraction` v1.0.0

## 适用场景

- A requirement references rules such as eligibility, pricing, limits or permissions
- Two stakeholders describe the same rule differently

## 规则

1. A rule statement is rejected if it contains words like "usually", "may" or "as appropriate" without an enumerated condition.
2. Worked examples make rules reviewable: one example per condition boundary, plus one per exception.
3. Rules extracted from code cite the file and symbol in provenance[].reference.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement` |
| 输出资产 | `business_rule` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not implement or fix the rule; extracting the rule never edits product code.
- Do not collapse distinct exception paths into one rule statement.
