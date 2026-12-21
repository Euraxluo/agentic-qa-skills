---
name: qa-failure-intelligence/root-cause-analysis
version: 1.0.0
license: MIT
description: Locates the root cause in code or configuration from evidence, and records it on the defect with the suspected files and the reasoning.
kind: subskill
bundle: qa-failure-intelligence
triggers:
  - A defect has a deterministic reproduction and needs a cause
  - A fix is proposed and someone asks whether it addresses the cause or the symptom
inputs:
  - "asset:defect"
  - "asset:evidence"
  - reproduced defect with evidence
  - candidate code or configuration paths
outputs:
  - "asset:defect"
  - "asset:evidence"
  - rca-report.md
contract: skill.yaml
---
# Root Cause Analysis（`qa-failure-intelligence/root-cause-analysis`）

> Sub-skill · Bundle [`qa-failure-intelligence`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Answer "why" with a falsifiable claim backed by evidence and a pointer to the code or configuration responsible.

非目标：
- Do not ship the fix; this sub-skill records the cause and the change needed.
- Do not stop at the symptom (the failing assertion) as the cause.

## 触发条件

- A defect has a deterministic reproduction and needs a cause
- A fix is proposed and someone asks whether it addresses the cause or the symptom

## 工作流

  1. **restate-failure** — Restate the observed deviation in one falsifiable sentence.
  2. **rank-hypotheses** — List candidate causes and rank them by evidence support.
  3. **test-hypothesis** — For each candidate, state the observation that would falsify it.
  4. **record-cause** — Record the surviving cause with suspected files and evidence refs.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `cause-vs-symptom` | Is this the cause or the symptom? | A cause explains why the symptom occurs at that boundary; if the claim only restates the failure, keep digging. |
| `insufficient` | No hypothesis survives - what do we record? | Record insufficient_evidence with the hypotheses eliminated and the evidence needed to continue. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `defect`, `evidence` | — |
| 输出 | `defect`, `evidence` | `rca-report.md` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `defect` |
| write | `evidence` |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- The cause statement is falsifiable: it names the condition that would disprove it.
- Each suspected file is a real path, not a guess.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- payload.root_cause is a single falsifiable sentence
- payload.suspected_files lists concrete paths or symbols
- the analysis cites at least one bound evidence asset

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/root-cause-analysis-001-contract.yaml`](evals/root-cause-analysis-001-contract.yaml) — 契约与资源完整性
- [`evals/root-cause-analysis-002-output.yaml`](evals/root-cause-analysis-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Recording the failing assertion as the root cause
- Naming suspected files without citing evidence that points at them

## 参考与示例

- [`references/root-cause-rubric.md`](references/root-cause-rubric.md) — Root cause rubric
- [`examples/root-cause-analysis-output.json`](examples/root-cause-analysis-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-failure-intelligence/root-cause-analysis --json
qa skills validate
qa skills eval --skill qa-failure-intelligence/root-cause-analysis
node skills/qa-failure-intelligence/subskills/root-cause-analysis/scripts/check.mjs
```
