# Deduplication decision guide

> Asset Governance → Asset Deduplication · 适用于 `qa-asset-governance/asset-deduplication` v1.0.0

## 适用场景

- Multiple skills produced scenarios or cases for the same requirement
- A review spots two assets with near-identical text

## 规则

1. Similarity alone never decides a merge; confirm the asserted behaviour and the scope first.
2. On merge: union provenance, keep the surviving id, add supersedes to the losing asset, and carry over relationships.
3. Coverage guard: if the losing asset was the only cover for a requirement, keep both.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `scenario`, `test_case`, `requirement` |
| 输出资产 | `scenario`, `test_case` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not merge assets that assert different behaviour, even if the wording is close.
- Do not delete the losing asset id outright; supersede it so references keep resolving.
