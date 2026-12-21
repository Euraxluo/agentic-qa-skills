# Writing behaviour-level scenarios

> Scenario Engineering → Scenario Generation · 适用于 `qa-scenario-engineering/scenario-generation` v1.0.0

## 适用场景

- A requirement asset has no scenario yet
- A requirement changed and its scenarios need to be revisited

## 规则

1. Given clauses describe state, When clauses describe one trigger, Then clauses describe observable outcomes.
2. Prefer concrete numbers over "large" or "invalid"; a scenario with an unquantified adjective is rejected in review.
3. Scenarios never include credentials, endpoints or DOM selectors; those belong to test_case payloads.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement` |
| 输出资产 | `scenario` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not specify selectors, endpoints or fixture ids - that is test-case and automation work.
- Do not create scenarios for requirements that have no source reference.
