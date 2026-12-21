# Test design bundle map

> Test Design → Test Design · 适用于 `qa-test-design` v1.0.0

## 适用场景

- Scenarios exist and someone needs executable steps with expected results
- A reviewer asks whether the test set actually covers every requirement

## 规则

1. A test case owns steps and expected results; it never owns scenario wording. Link with covers so scenario edits are traceable.
2. One assertion per step keeps failure messages actionable and lets automation map step ids to assertions one to one.
3. Coverage is computed, not asserted: coverage-validation derives it from relationships, not from a checklist someone ticked.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `scenario`, `test_case`, `requirement` |
| 输出资产 | `test_case`, `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not write framework code or selectors; automation belongs to qa-test-automation.
- Do not accept a test case whose expected result is not observable from outside the system.
