# Exploration charter template

> Exploratory Testing → Exploratory Testing · 适用于 `qa-exploratory-testing` v1.0.0

## 适用场景

- A new surface has no scenarios yet and needs exploration
- Telemetry shows an anomaly that no test asserts
- A time-boxed charter session is scheduled

## 规则

1. A charter states target, risk focus, time box, stop conditions and the evidence to capture.
2. Exploration never edits production data; it acts on a named non-production environment.
3. Every session ends with an artefact: scenarios, defects or an explicit no-finding note with evidence.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `scenario`, `test_case`, `test_data`, `test_script`, `requirement` |
| 输出资产 | `evidence`, `scenario`, `defect` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not run unrestricted actions against production; exploration targets a named environment.
- Do not replace scripted regression; exploration supplements it with findings.
