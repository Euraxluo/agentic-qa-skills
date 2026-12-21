# Scenario engineering bundle map

> Scenario Engineering → Scenario Engineering · 适用于 `qa-scenario-engineering` v1.0.0

## 适用场景

- Requirement assets are validated and someone asks "what should we actually test?"
- A coverage gap is reported for a requirement that has no scenario

## 规则

1. Scenario ids are scn- prefixed and stable: renaming a scenario changes nothing downstream, reusing an id for different behaviour is forbidden.
2. A scenario is behaviour-level: given/when/then only, no selectors, endpoints or fixture names.
3. Every scenario must point at exactly one requirement it primarily verifies; secondary requirements use relationship_refs.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `business_rule` |
| 输出资产 | `scenario` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not write executable steps or selectors; scenario design stops at observable behaviour.
- Do not add requirements that the requirement bundle never produced.
