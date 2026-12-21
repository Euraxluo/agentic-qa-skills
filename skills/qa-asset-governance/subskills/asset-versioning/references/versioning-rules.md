# Versioning rules and the version triplet

> Asset Governance → Asset Versioning · 适用于 `qa-asset-governance/asset-versioning` v1.0.0

## 适用场景

- An asset payload or relationship set changes
- The asset contract gains a new schema version and assets migrate

## 规则

1. Asset version: integer content version, bumped when payload, scope, tags or relationships change.
2. Schema version: the contract version the record conforms to; a migration changes this without touching the asset version.
3. Skill version: who produced or last changed the content; recorded per history entry and per validation record.
4. Revalidation is triggered by a skill version change or a schema version change, and blocks proven/trusted until a new record passes.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| 输出资产 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not rewrite history entries; a correction is a new version.
- Do not treat a schema migration as an asset content change.
