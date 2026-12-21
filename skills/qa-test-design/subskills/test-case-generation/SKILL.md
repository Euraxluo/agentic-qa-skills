---
name: qa-test-design/test-case-generation
version: 1.0.0
license: MIT
description: "Writes executable-ready test cases from scenarios: preconditions, single-assertion steps, expected result, layer and priority."
kind: subskill
bundle: qa-test-design
triggers:
  - A scenario has been accepted and needs executable steps
  - An automation gap needs a concrete case to implement
inputs:
  - "asset:scenario"
  - scenario with given/when/then
  - available test data and environment
outputs:
  - "asset:test_case"
  - test-case-batch.md
contract: skill.yaml
---
# Test Case Generation（`qa-test-design/test-case-generation`）

> Sub-skill · Bundle [`qa-test-design`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Produce test cases whose steps a human or adapter can execute verbatim, with one observable expectation per step.

非目标：
- Do not reuse framework code, page objects or selectors; those belong to the automation adapter.
- Do not add scenarios of your own - if a scenario is missing, report it upstream.

## 触发条件

- A scenario has been accepted and needs executable steps
- An automation gap needs a concrete case to implement

## 工作流

  1. **fix-scenario** — Pick the scenario and restate its expected outcome as the case expected_result.
  2. **write-preconditions** — List the state and data the case needs before step one.
  3. **write-steps** — Write steps with one action and one observable expectation each.
  4. **choose-layer** — Choose the lowest layer that can observe the expected result.
  5. **link-scenario** — Declare covers/verifies from the test case to its scenario.
     - gate: every test case links to at least one scenario

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `step-splitting` | Should two actions share one step? | Split whenever the two actions could fail independently or need different data. |
| `layer-decision` | Can this assertion be made below the UI? | If an API or unit layer can observe the same outcome, use it; reserve ui/e2e for behaviour only visible there. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `scenario` | — |
| 输出 | `test_case` | `test-case-batch.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `test_case` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Every step expectation is observable without reading product source.
- Test data dependencies are named, never implicit.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- asset_id matches ^tc-[a-z0-9][a-z0-9._-]*$
- payload.steps is non-empty and every step has both action and expected
- the case links to at least one scenario with covers or verifies

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/test-case-generation-001-contract.yaml`](evals/test-case-generation-001-contract.yaml) — 契约与资源完整性
- [`evals/test-case-generation-002-output.yaml`](evals/test-case-generation-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Writing a step with several independent expectations
- Choosing the UI layer for an assertion an API call can observe

## 参考与示例

- [`references/test-case-format.md`](references/test-case-format.md) — Test case format and step granularity
- [`examples/test-case-generation-output.json`](examples/test-case-generation-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-test-design/test-case-generation --json
qa skills validate
qa skills eval --skill qa-test-design/test-case-generation
node skills/qa-test-design/subskills/test-case-generation/scripts/check.mjs
```
