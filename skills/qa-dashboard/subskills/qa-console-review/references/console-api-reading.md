# Reading the console API

> QA Console → QA Console Review · 适用于 `qa-dashboard/qa-console-review` v1.0.0

## 适用场景

- A release or sprint review needs a QA status statement
- The console shows red panels and the team needs the follow-up list

## 规则

1. /api/summary carries QA data health; /api/validate carries static validation plus the ecosystem sections.
2. /api/skills carries the registry view (bundles, sub-skills, permissions, dependencies).
3. /api/contracts, /api/evals and /api/traceability carry contract health, eval distribution and coverage.
4. A dimension is only pass when it says pass; NOT_RUN, BLOCKED and INSUFFICIENT_EVIDENCE are reported as missing.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| 输出资产 | `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not merge not-run into pass to make a review look complete.
- Do not modify assets or registry entries from a review.
