# Triage decision table

> Failure Intelligence → Failure Triage · 适用于 `qa-failure-intelligence/failure-triage` v1.0.0

## 适用场景

- A run ends with failed, flaky or blocked results
- A result has been retried and needs a category before anyone acts on it

## 规则

1. product: expected result is correct per requirement and the system did not meet it.
2. test: expected result or assertion is wrong, or the step cannot observe the claimed behaviour.
3. environment: infrastructure, data or configuration caused the deviation; evidence shows a non-product cause.
4. flaky: the same build and commit produced both pass and fail; cite both records.
5. insufficient_evidence: the evidence cannot support any category; the next action is to capture more evidence.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `evidence`, `test_case` |
| 输出资产 | `defect` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not fix the product or rewrite the test inside triage.
- Do not guess a root cause from the error message alone.
