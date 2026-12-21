# Root cause rubric

> Failure Intelligence → Root Cause Analysis · 适用于 `qa-failure-intelligence/root-cause-analysis` v1.0.0

## 适用场景

- A defect has a deterministic reproduction and needs a cause
- A fix is proposed and someone asks whether it addresses the cause or the symptom

## 规则

1. Falsifiability: "the TTL check uses > instead of >=, so age == TTL passes" is falsifiable; "the system mishandles expiry" is not.
2. Proximate depth stops at the offending comparison; systemic depth continues to why the boundary was untested.
3. When no hypothesis survives, record insufficient_evidence plus the next evidence to capture.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `defect`, `evidence` |
| 输出资产 | `defect`, `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not ship the fix; this sub-skill records the cause and the change needed.
- Do not stop at the symptom (the failing assertion) as the cause.
