# Relationship types and direction rules

> Asset Governance → Relationship Discovery · 适用于 `qa-asset-governance/relationship-discovery` v1.0.0

## 适用场景

- A coverage report shows requirements with no downstream assets
- New assets arrived without relationships

## 规则

1. derived_from: from -> upstream source (scenario -> requirement, test_case -> defect).
2. covers / verifies: from -> the artefact whose behaviour is proven (test_case -> scenario, test_script -> test_case).
3. reproduces: test_case -> defect it reproduces; evidenced_by: asset -> evidence asset.
4. supersedes: newer asset -> the asset it replaced; depends_on: peer dependency between assets.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| 输出资产 | `scenario`, `test_case`, `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not create relationship types outside the relationship contract.
- Do not link assets by guessing when the evidence points at two equally likely targets; report the ambiguity.
