# Reproduction protocol

> Failure Intelligence → Bug Reproduction · 适用于 `qa-failure-intelligence/bug-reproduction` v1.0.0

## 适用场景

- A triaged failure needs a minimal deterministic reproduction
- A defect is reported as intermittent and nobody can reproduce it

## 规则

1. Minimality test: removing any single step must make the failure disappear, otherwise the step is not needed.
2. Determinism test: two consecutive runs of the minimal sequence must both fail before claiming deterministic.
3. Record the attempt table (attempt, outcome, evidence id) so an intermittent defect keeps its real reproduction rate.
4. Red-to-green: after a fix, the same sequence must pass; that record is what promotes the regression case.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `defect`, `test_case` |
| 输出资产 | `defect`, `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not propose a fix; reproduction stops at a reliable red.
- Do not claim a reproduction rate that the evidence does not show.
