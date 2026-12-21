# Automation adapter contracts

> Test Automation → Test Automation · 适用于 `qa-test-automation` v1.0.0

## 适用场景

- Reviewed test cases need automation scripts
- An adapter (api, browser, mobile, integration) needs a new script or a repaired one

## 规则

1. Every adapter emits the same test_script envelope; only payload.framework, payload.entry_point and the assertion mechanics differ.
2. An adapter never weakens an assertion: if a step cannot be asserted by the adapter, the script is blocked rather than relaxed.
3. Browser and mobile adapters forbid fixed sleeps and index-based selectors; integration adapters must poll readiness instead of sleeping.
4. All four adapters must declare the evidence their run produces so execution can bind evidence to run_id, build_id, commit and target.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `test_case`, `test_data` |
| 输出资产 | `test_script` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not invent test cases or scenarios that were not reviewed upstream.
- Do not run against production; execution requires an explicitly named target.
