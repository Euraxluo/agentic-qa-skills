# Deterministic edge case techniques

> Scenario Engineering → Edge Case Discovery · 适用于 `qa-scenario-engineering/edge-case-discovery` v1.0.0

## 适用场景

- A business rule has numeric limits, enumerations or ordering constraints
- A defect escaped that the existing scenarios did not cover

## 规则

1. Boundary: for each numeric or time limit test limit-1, limit and limit+1 with concrete values.
2. Equivalence: partition an input domain and take one representative per partition plus one outside every partition.
3. Negative and concurrency: enumerate forbidden transitions and simultaneous conflicting requests.
4. An edge scenario cites the exact condition expression from the business rule so reviewers can check derivation.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `business_rule`, `requirement` |
| 输出资产 | `scenario` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not enumerate every possible input combination; derive from rule boundaries only.
- Do not duplicate scenario-generation happy paths under a new name.
