# Regression case rubric

> Failure Intelligence → Regression Analysis · 适用于 `qa-failure-intelligence/regression-analysis` v1.0.0

## 适用场景

- A defect has a root cause and needs a permanent regression case
- A fix is merged and the team needs proof that the same sequence now passes

## 规则

1. Red-to-green is the acceptance criterion: a case that already passed before the fix proves nothing.
2. Assert the boundary the root cause names, not just the general behaviour.
3. Prefer a new case when the failure mode differs from existing cases; update when only a boundary was missing.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `defect`, `test_case`, `scenario` |
| 输出资产 | `test_case` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not write implementation fixes; this sub-skill produces the regression test assets.
- Do not accept a regression case that passes before the fix.
