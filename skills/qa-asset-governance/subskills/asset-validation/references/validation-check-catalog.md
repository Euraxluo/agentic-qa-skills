# Validation check catalog

> Asset Governance → Asset Validation · 适用于 `qa-asset-governance/asset-validation` v1.0.0

## 适用场景

- An asset is proposed and needs a contract verdict
- A contract version changed and assets need revalidation

## 规则

1. Checks run in order: envelope-structure, payload-structure, id-prefix, provenance-binding, required-relationships, evidence-binding.
2. Verdict rule: any required check that is fail, not_run, blocked or insufficient_evidence means the overall result is not pass.
3. The record carries validator, validator_version and validated_at so a later contract change is auditable.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| 输出资产 | `scenario`, `test_case`, `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not repair the asset inside validation; return findings and let the producing skill fix them.
- Do not treat not_run or blocked checks as passing checks.
