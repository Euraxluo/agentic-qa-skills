# Failure intelligence bundle map

> Failure Intelligence → Failure Intelligence · 适用于 `qa-failure-intelligence` v1.0.0

## 适用场景

- A run reports failed, flaky or blocked results
- A production incident needs a regression case and a root cause

## 规则

1. Every conclusion cites evidence_refs; a failure diagnosis without evidence is reported as insufficient_evidence, not as a root cause.
2. Defects are assets: they carry severity, reproduction steps, expected and actual, and they link back to the scenario they broke.
3. Quarantine is a governance decision; this bundle recommends it and records the recommendation.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `evidence`, `test_case`, `defect`, `test_script`, `scenario` |
| 输出资产 | `defect`, `evidence`, `test_case` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not declare a fix without a red-to-green reproduction trail.
- Do not classify a failure as flaky without evidence of differing outcomes for the same build and commit.
