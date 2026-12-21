# Test case format and step granularity

> Test Design → Test Case Generation · 适用于 `qa-test-design/test-case-generation` v1.0.0

## 适用场景

- A scenario has been accepted and needs executable steps
- An automation gap needs a concrete case to implement

## 规则

1. A step is one action plus one observable expectation; if a step needs an "and" in the expectation, split it.
2. expected_result restates the outcome of the last step, not a summary of the scenario.
3. Mark automatable=false and add a reason when a human judgement, an unavailable environment or an unstable fixture is required.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `scenario` |
| 输出资产 | `test_case` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not reuse framework code, page objects or selectors; those belong to the automation adapter.
- Do not add scenarios of your own - if a scenario is missing, report it upstream.
