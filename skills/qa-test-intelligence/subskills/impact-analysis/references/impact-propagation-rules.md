# Impact propagation rules

> Test Intelligence → Impact Analysis · 适用于 `qa-test-intelligence/impact-analysis` v1.0.0

## 适用场景

- A pull request or commit lands and needs a regression scope
- An incident points at a component and the team needs to know what else could break

## 规则

1. relationship strategy: follow derived_from, covers and verifies edges outward from the changed requirements.
2. component strategy: include every non-archived asset whose scope.components intersect the changed components.
3. incident strategy: seed from the defect assets of the incident, then widen one hop along evidenced_by edges.
4. A reported impact without a path is rejected in review; write the path in rationale.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `scenario`, `test_case`, `test_script` |
| 输出资产 | `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not modify assets or write test cases; the report is read-only output.
- Do not claim impact without a stated path from the change to the asset.
