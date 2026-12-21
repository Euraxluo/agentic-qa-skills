# Promotion gate matrix

> Asset Governance → Asset Promotion · 适用于 `qa-asset-governance/asset-promotion` v1.0.0

## 适用场景

- An asset is validated and its producer asks for promotion
- A release gate requires proven assets for critical coverage

## 规则

1. validated: one passing static record; no open fail record.
2. reviewed: validated plus one passing review record with a named reviewer.
3. proven: reviewed plus one passing runtime record bound to run_id/build_id/commit/target and resolvable evidence.
4. trusted: proven plus at least two independent provenance sources and revalidation_required=false.
5. Held assets report the missing artefact so the producer knows exactly what to add.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| 输出资产 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not promote an asset to proven without a bound runtime record and resolvable evidence.
- Do not promote on the strength of a verbal approval; reviews must be recorded.
