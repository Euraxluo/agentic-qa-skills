# Asset lifecycle governance (draft to trusted)

> Asset Governance → Asset Governance · 适用于 `qa-asset-governance` v1.0.0

## 适用场景

- Assets enter the store from several skills and need dedupe and validation
- An asset wants to leave draft and needs a promotion decision
- Traceability reports show orphan assets or missing relationships

## 规则

1. draft -> validated requires at least one passing static validation record.
2. validated -> reviewed requires a passing review record naming the reviewer.
3. reviewed -> proven requires a passing runtime record bound to run_id, build_id, commit and target plus resolvable evidence.
4. proven -> trusted requires at least two independent provenance sources and no open revalidation flag.
5. Any content change bumps the asset version and resets the chain: a promoted asset whose content changed must be re-validated.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `scenario`, `test_case`, `requirement`, `business_rule`, `test_script`, `defect`, `evidence`, `test_data` |
| 输出资产 | `scenario`, `test_case`, `evidence`, `requirement`, `business_rule`, `test_script`, `defect`, `test_data` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not create new QA content; governance promotes, merges or retires what other bundles produced.
- Do not promote an asset whose evidence or review records are missing.
