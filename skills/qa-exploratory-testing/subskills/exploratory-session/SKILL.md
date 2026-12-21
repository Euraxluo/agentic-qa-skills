---
name: qa-exploratory-testing/exploratory-session
version: 1.0.0
license: MIT
description: Runs a time-boxed charter session and harvests it into scenarios, defects and a session record with its stop reason.
kind: subskill
bundle: qa-exploratory-testing
triggers:
  - A charter session is scheduled for a risky area
  - Exploration notes exist but were never turned into assets
inputs:
  - "asset:requirement"
  - "asset:scenario"
  - charter with target, risk focus and time box
  - prior findings for the area
outputs:
  - "asset:scenario"
  - "asset:defect"
  - session-notes.md
contract: skill.yaml
---
# Exploratory Session（`qa-exploratory-testing/exploratory-session`）

> Sub-skill · Bundle [`qa-exploratory-testing`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Keep exploration accountable: a charter, a time box, recorded observations and a harvest of assets at the end.

非目标：
- Do not run an open-ended session without a charter.
- Do not leave findings only in notes; harvest them into assets.

## 触发条件

- A charter session is scheduled for a risky area
- Exploration notes exist but were never turned into assets

## 工作流

  1. **write-charter** — State target, risk focus, time box and stop conditions.
  2. **run-session** — Explore within the charter, logging time-stamped observations.
  3. **harvest** — Convert each finding into a scenario, a defect or a documented no-finding note.
  4. **close** — Record the stop reason and the coverage the session reached.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `harvest-as` | Scenario or defect? | A defect when an expectation was violated; a scenario when a behaviour was confirmed but not yet covered by any asset. |
| `no-finding` | Nothing was found - is that a result? | Yes when the charter coverage was reached: record a no-finding note with the evidence that was checked. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement`, `scenario` | — |
| 输出 | `scenario`, `defect` | `session-notes.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `scenario`, `defect` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- The session record names the charter, the stop reason and the harvest list.
- A finding without evidence is recorded as an observation, not a defect.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- the session record states the charter, the time box and the stop reason
- every harvested defect cites evidence
- every harvested scenario links to a requirement

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/exploratory-session-001-contract.yaml`](evals/exploratory-session-001-contract.yaml) — 契约与资源完整性
- [`evals/exploratory-session-002-output.yaml`](evals/exploratory-session-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Leaving findings in notes without harvesting them into assets
- Filing a defect from an observation that has no evidence

## 参考与示例

- [`references/session-harvest-guide.md`](references/session-harvest-guide.md) — Session harvest guide
- [`examples/exploratory-session-output.json`](examples/exploratory-session-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-exploratory-testing/exploratory-session --json
qa skills validate
qa skills eval --skill qa-exploratory-testing/exploratory-session
node skills/qa-exploratory-testing/subskills/exploratory-session/scripts/check.mjs
```
