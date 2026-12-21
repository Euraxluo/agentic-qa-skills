# Telemetry assertion patterns

> Exploratory Testing → Observability Driven Testing · 适用于 `qa-exploratory-testing/observability-driven-testing` v1.0.0

## 适用场景

- A behaviour is only observable through telemetry
- A trace shows an anomaly that no assertion covers

## 规则

1. Span presence: assert a named span exists for the request with the expected status attributes.
2. Latency bound: assert p95 within a threshold over the run window, not a single sample.
3. Error budget: assert the error ratio stayed under the threshold for the whole window.
4. Absence of telemetry is insufficient_evidence, never a pass.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `test_case`, `test_script` |
| 输出资产 | `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not treat the absence of a log line as proof of correct behaviour.
- Do not query production telemetry without an approved read scope.
