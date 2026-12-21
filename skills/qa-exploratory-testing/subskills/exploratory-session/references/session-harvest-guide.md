# Session harvest guide

> Exploratory Testing → Exploratory Session · 适用于 `qa-exploratory-testing/exploratory-session` v1.0.0

## 适用场景

- A charter session is scheduled for a risky area
- Exploration notes exist but were never turned into assets

## 规则

1. Harvest within the session: findings decay quickly and unharvested notes are lost.
2. A defect needs an expectation, an actual observation and evidence; otherwise it stays an observation.
3. A no-finding note is a real result when the charter coverage was reached; record what was checked and how.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `scenario` |
| 输出资产 | `scenario`, `defect` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not run an open-ended session without a charter.
- Do not leave findings only in notes; harvest them into assets.
