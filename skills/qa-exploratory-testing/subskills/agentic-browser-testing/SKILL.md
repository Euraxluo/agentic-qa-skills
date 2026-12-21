---
name: qa-exploratory-testing/agentic-browser-testing
version: 1.0.0
license: MIT
description: Drives a real browser session to explore a target, capturing screenshots, console output and traces as bound evidence.
kind: subskill
bundle: qa-exploratory-testing
triggers:
  - A UI surface needs exploration before scenarios exist
  - A visual or interaction defect is suspected and needs evidence
inputs:
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_data"
  - target environment URL or app build and login route
  - exploration charter with stop conditions
outputs:
  - "asset:evidence"
  - browser-session-notes.md
contract: skill.yaml
---
# Agentic Browser Testing（`qa-exploratory-testing/agentic-browser-testing`）

> Sub-skill · Bundle [`qa-exploratory-testing`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Explore a user-visible surface through the browser and return observations with evidence that a reviewer can replay.

非目标：
- Do not treat exploration as regression automation; repeatable checks belong in test_script assets.
- Do not interact with production accounts or real payment instruments.

## 触发条件

- A UI surface needs exploration before scenarios exist
- A visual or interaction defect is suspected and needs evidence

## 工作流

  1. **open-target** — Open the target, confirm the build identity and record the session start.
  2. **explore-by-charter** — Follow the charter paths, recording each action and observation.
  3. **capture** — Capture screenshot, console log and trace when behaviour deviates.
  4. **note-deviation** — Describe the deviation against the expectation it violates.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `capture-or-continue` | When to stop and capture evidence? | Capture on any deviation from the expected behaviour, on console errors, and before navigating away from an unexplained state. |
| `element-not-found` | The element is missing - bug or wrong timing? | Wait on an observable condition once; if it still does not appear, record it as a finding with the waiting evidence. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `scenario`, `test_case`, `test_data` | — |
| 输出 | `evidence` | `browser-session-notes.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | — |
| write | `evidence` |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Evidence captured in a session is bound to run_id, build_id, commit and target.
- Sessions never mutate production data.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- every captured evidence asset carries run_id, build_id, commit and target
- session notes name the charter and the stop reason
- each finding states the expectation it violates

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/agentic-browser-testing-001-contract.yaml`](evals/agentic-browser-testing-001-contract.yaml) — 契约与资源完整性
- [`evals/agentic-browser-testing-002-output.yaml`](evals/agentic-browser-testing-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Filing a finding with no evidence bound to the run
- Using fixed sleeps that make the timing observation unrepeatable

## 参考与示例

- [`references/browser-session-protocol.md`](references/browser-session-protocol.md) — Browser session protocol
- [`examples/agentic-browser-testing-output.json`](examples/agentic-browser-testing-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-exploratory-testing/agentic-browser-testing --json
qa skills validate
qa skills eval --skill qa-exploratory-testing/agentic-browser-testing
node skills/qa-exploratory-testing/subskills/agentic-browser-testing/scripts/check.mjs
```
