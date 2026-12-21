---
name: qa-test-automation/test-automation-generation
version: 1.0.0
license: MIT
description: Generates a deterministic test script for a reviewed test case through one of the api, browser, mobile or integration adapters.
kind: subskill
bundle: qa-test-automation
triggers:
  - A reviewed test case needs an automation script
  - A script drifted from its test case and needs to be regenerated
inputs:
  - "asset:test_case"
  - "asset:test_data"
  - reviewed test case with steps
  - target environment name and adapter choice
outputs:
  - "asset:test_script"
  - automation-report.md
contract: skill.yaml
---
# Test Automation Generation（`qa-test-automation/test-automation-generation`）

> Sub-skill · Bundle [`qa-test-automation`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Produce a test script whose assertions map one to one onto test case steps and whose run produces bound evidence.

非目标：
- Do not generate scripts for unreviewed or rejected test cases.
- Do not edit the test case to fit the script; report the mismatch instead.

## 触发条件

- A reviewed test case needs an automation script
- A script drifted from its test case and needs to be regenerated

## 工作流

  1. **select-adapter** — Select the adapter matching the case layer and record the reason.
  2. **map-steps** — Map every test case step to one action and one assertion id.
  3. **seed-data** — Reference deterministic test data or seed it inline with a fixed seed.
  4. **add-flake-controls** — Replace fixed sleeps with condition waits and add idempotent setup.
  5. **declare-binding** — Declare test_case_ids and the evidence the run must capture.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `unassertable-step` | What if the adapter cannot assert a step? | Emit a blocked script with the failing step id instead of weakening the assertion. |
| `deterministic-flag` | Is the script deterministic? | Set deterministic=true only when it uses no fixed sleeps, no wall-clock dependence and seeded data. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `test_case`, `test_data` | — |
| 输出 | `test_script` | `automation-report.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | — |
| write | `test_script` |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Assertion ids map one to one onto test case steps.
- Scripts never contain credentials; they reference environment variable names only.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- payload.adapter is one of api, browser, mobile, integration
- payload.assertions is non-empty and each assertion cites a test case step or expectation
- payload.deterministic=true requires flake_controls to list the wait and seed strategy

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/test-automation-generation-001-contract.yaml`](evals/test-automation-generation-001-contract.yaml) — 契约与资源完整性
- [`evals/test-automation-generation-002-output.yaml`](evals/test-automation-generation-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Weakening an assertion because the adapter cannot observe it
- Embedding credentials or production URLs in the generated script

## 参考与示例

- [`references/adapter-implementation-notes.md`](references/adapter-implementation-notes.md) — Adapter implementation notes
- [`examples/test-automation-generation-output.json`](examples/test-automation-generation-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-test-automation/test-automation-generation --json
qa skills validate
qa skills eval --skill qa-test-automation/test-automation-generation
node skills/qa-test-automation/subskills/test-automation-generation/scripts/check.mjs
```
