# Provenance audit checklist

> Asset Governance → Provenance Management · 适用于 `qa-asset-governance/provenance-management` v1.0.0

## 适用场景

- An asset has empty or single-source provenance
- A governance audit asks where an asset came from

## 规则

1. Required per entry: source, reference, captured_at (ISO date-time), captured_by.
2. Required per asset: at least one entry that names the producing skill_id and skill_version.
3. Independent sources for trusted: distinct origin systems, not two entries from the same run.
4. Unverifiable provenance is reported, never patched with an invented reference.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| 输出资产 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not invent a source reference to satisfy the contract.
- Do not overwrite existing provenance entries; append missing ones.
