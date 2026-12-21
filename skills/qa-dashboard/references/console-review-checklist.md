# Console review checklist

> QA Console → QA Console · 适用于 `qa-dashboard` v1.0.0

## 适用场景

- A release review needs a QA status statement
- The dashboard shows red panels and someone needs the follow-up list

## 规则

1. Read the three states separately: static validation, eval static checks, runtime evidence.
2. A NOT_RUN or BLOCKED state is reported as missing, never folded into a pass.
3. Each follow-up names the bundle that owns the fix, so the review ends with assignable work.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data` |
| 输出资产 | `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not treat a NOT_RUN or BLOCKED panel as green.
- Do not change assets from the console; it is a read-only review surface.
