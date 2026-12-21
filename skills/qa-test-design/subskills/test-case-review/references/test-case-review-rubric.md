# Test case review rubric (tc-rubric-v1)

> Test Design → Test Case Review · 适用于 `qa-test-design/test-case-review` v1.0.0

## 适用场景

- A batch of drafted test cases is ready for a quality gate
- A test case failed in review and needs a re-review after rework

## 规则

1. Blocker rules: non-observable expectation, multiple independent expectations in one step, missing scenario link, unnamed test data.
2. Warning rules: verbose step wording, duplicate step, priority inconsistent with scenario risk level.
3. The reviewer records the rubric version it applied so a later rubric change can trigger revalidation.

## 与契约的对应关系

| 契约字段 | 取值 |
| --- | --- |
| 输入资产 | `test_case` |
| 输出资产 | `evidence` |
| 静态规则 | 3 条（见 `validation.yaml`） |
| oracle | `static_only` |

## 常见错误

- Do not rewrite the test case inside the review; return findings and let generation rework them.
- Do not approve a case whose expected result is not observable.
