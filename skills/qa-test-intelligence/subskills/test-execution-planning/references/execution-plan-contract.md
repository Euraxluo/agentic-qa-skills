# Execution plan contract and gate semantics

> Test Intelligence → Test Execution Planning · 适用于 `qa-test-intelligence/test-execution-planning` v1.0.0

## 适用场景

- A curated test set is ready to run
- A plan needs gate thresholds before a release candidate is tested

## 规则

1. Gate outcomes: pass only when required evidence exists, is bound to run/build/commit/target, and every required result passed.
2. not_run, blocked and insufficient_evidence are distinct non-pass outcomes and must be reported separately.
3. Ordering rule: smoke first, then critical e2e, then high risk, then the remainder.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `test_script`, `test_case` |
| 输出资产 | `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not run the plan; planning never triggers execution.
- Do not redefine which assets are in scope - that is curation.
