# Definition of QA coverage

> Test Design → Coverage Validation · 适用于 `qa-test-design/coverage-validation` v1.0.0

## 适用场景

- A test-design batch is ready for the release gate
- Someone asks which requirements have no executable test case

## 规则

1. Covered means: a non-archived test case is reachable from the requirement through derived_from and covers/verifies edges.
2. Gap classes: no-scenario (nothing derived), no-case (scenario without case), no-assertion (case without observable expectation).
3. Percentage is covered divided by in-scope requirements, rounded to one decimal; it is never inflated by counting scenarios.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `scenario`, `test_case` |
| 输出资产 | `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not estimate coverage from line or code coverage percentages; only relationship-derived QA coverage counts.
- Do not create missing scenarios or cases; report the gap instead.
