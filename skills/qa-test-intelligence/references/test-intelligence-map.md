# Test intelligence bundle map

> Test Intelligence → Test Intelligence · 适用于 `qa-test-intelligence` v1.0.0

## 适用场景

- A pull request, commit or incident needs a targeted regression scope
- A full regression is too slow and the team needs a risk-based subset

## 规则

1. Impact is derived from declared relationships plus component scope, never from file-name heuristics alone.
2. Curated sets are reproducible: given the same impact report and assets, the curated set must be identical.
3. Plans declare the evidence each execution must produce, so a missing evidence artefact blocks the gate instead of passing silently.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `scenario`, `test_case`, `test_script` |
| 输出资产 | `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not execute tests; planning stops at an executable plan with evidence requirements.
- Do not silently drop high-risk assets to shorten a run.
