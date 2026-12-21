# Adapter implementation notes

> Test Automation → Test Automation Generation · 适用于 `qa-test-automation/test-automation-generation` v1.0.0

## 适用场景

- A reviewed test case needs an automation script
- A script drifted from its test case and needs to be regenerated

## 规则

1. api adapter: assert status, content type, schema shape and payload semantics; never assert raw payload equality on volatile fields.
2. browser adapter: locate by accessible role and name; assert visible state or emitted telemetry, never index-based selectors.
3. mobile adapter: reset app state per test, pin OS and app build ids, and record the device profile in evidence.
4. integration adapter: start dependencies, poll readiness, exercise the flow, and always tear down in a finally block.
5. Every adapter declares the evidence kinds its run produces so execution can bind them to run_id/build_id/commit/target.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `test_case`, `test_data` |
| 输出资产 | `test_script` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not generate scripts for unreviewed or rejected test cases.
- Do not edit the test case to fit the script; report the mismatch instead.
