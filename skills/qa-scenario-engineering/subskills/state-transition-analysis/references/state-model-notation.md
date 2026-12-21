# State model notation

> Scenario Engineering → State Transition Analysis · 适用于 `qa-scenario-engineering/state-transition-analysis` v1.0.0

## 适用场景

- An entity has lifecycle states (draft, pending, consumed, expired, refunded)
- A defect involved an operation being accepted in the wrong state

## 规则

1. Write the model as a list of states, a list of events and a state x event matrix using allowed / forbidden / undefined.
2. Each allowed transition becomes one scenario whose given-clause is the source state and whose when-clause is the event.
3. Undefined cells are reported as ambiguity findings; they are never silently treated as allowed.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `business_rule`, `requirement` |
| 输出资产 | `scenario` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not model implementation internals such as database columns or queue names.
- Do not enumerate transitions the source material never implies.
