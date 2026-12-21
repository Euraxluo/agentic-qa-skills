# Browser session protocol

> Exploratory Testing → Agentic Browser Testing · 适用于 `qa-exploratory-testing/agentic-browser-testing` v1.0.0

## 适用场景

- A UI surface needs exploration before scenarios exist
- A visual or interaction defect is suspected and needs evidence

## 规则

1. Locate elements by accessible role and name; index-based selectors make findings unrepeatable.
2. Wait on observable conditions (element present, response received); a fixed sleep invalidates the timing evidence.
3. Capture on deviation: screenshot plus console log plus trace, all bound to the same run_id and commit.
4. Stop conditions: charter coverage met, critical finding, or time box reached.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `scenario`, `test_case`, `test_data` |
| 输出资产 | `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not treat exploration as regression automation; repeatable checks belong in test_script assets.
- Do not interact with production accounts or real payment instruments.
