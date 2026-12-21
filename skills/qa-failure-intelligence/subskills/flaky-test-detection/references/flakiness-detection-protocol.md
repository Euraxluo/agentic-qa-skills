# Flakiness detection protocol

> Failure Intelligence → Flaky Test Detection · 适用于 `qa-failure-intelligence/flaky-test-detection` v1.0.0

## 适用场景

- A test passed on retry with the same build and commit
- The same test result differs between two runs of one build

## 规则

1. Valid comparison requires identical build_id and commit; results across different builds prove nothing about flakiness.
2. Outcome classes: flaky (pass and fail for one build), broken (only fail), healthy (only pass), insufficient_evidence (too few samples).
3. Typical nondeterminism sources to check: fixed sleeps, shared mutable fixtures, unordered collections, clock dependence, network retries.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `evidence`, `test_script` |
| 输出资产 | `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not quarantine a test that fails consistently; that is a defect.
- Do not infer flakiness from a single retry that passed.
