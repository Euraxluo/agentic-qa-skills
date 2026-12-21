# Test set curation policy

> Test Intelligence → Test Set Curation · 适用于 `qa-test-intelligence/test-set-curation` v1.0.0

## 适用场景

- An impact report exists and a run set must be chosen
- A curated set needs to be re-derived after assets changed

## 规则

1. Order of inclusion: critical impacted, high impacted, incident-linked, then remaining by risk.
2. Reproducibility check: running curation twice over identical inputs must produce byte-identical output.
3. An exclusion without an owner is invalid; the owner is the person who accepts the residual risk.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `test_case`, `scenario` |
| 输出资产 | `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not reorder execution or define environments; that is test-execution-planning.
- Do not drop an asset because the set is long - document the exclusion instead.
