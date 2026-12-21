---
name: qa-test-intelligence/impact-analysis
version: 1.0.0
license: MIT
description: Maps a change (pull request, commit, incident or component) to impacted components and QA assets using declared relationships and scope.
kind: subskill
bundle: qa-test-intelligence
triggers:
  - A pull request or commit lands and needs a regression scope
  - An incident points at a component and the team needs to know what else could break
inputs:
  - "asset:requirement"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
  - changed component or file list
  - change description or incident summary
outputs:
  - "asset:evidence"
  - impact-report.json
contract: skill.yaml
---
# Impact Analysis（`qa-test-intelligence/impact-analysis`）

> Sub-skill · Bundle [`qa-test-intelligence`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Produce an impact report that lists impacted components, affected assets with reasons, and gaps where no asset covers the change.

非目标：
- Do not modify assets or write test cases; the report is read-only output.
- Do not claim impact without a stated path from the change to the asset.

## 触发条件

- A pull request or commit lands and needs a regression scope
- An incident points at a component and the team needs to know what else could break

## 工作流

  1. **normalise-change** — Reduce the change to components, modules and behaviour keywords.
  2. **walk-relationships** — Walk declared relationships from impacted requirements and scenarios to assets.
  3. **widen-by-scope** — Add assets sharing the component scope and the same risk class.
  4. **report-gaps** — Report changed behaviour that no asset covers.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `indirect-impact` | Does a shared component make this asset impacted? | Count indirect impact only when a declared relationship or the same component scope creates the path; otherwise list it as a review candidate. |
| `gap-vs-impact` | Is this an impacted asset or a coverage gap? | If no asset exists for the changed behaviour, report a gap instead of stretching an unrelated asset. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `requirement`, `scenario`, `test_case`, `test_script` | — |
| 输出 | `evidence` | `impact-report.json` |

- 输入契约: [`input.schema.json`](input.schema.json) — `request_id`、`goal`、`asset_refs`、`context`、`parameters`
- 输出契约: [`output.schema.json`](output.schema.json) — `skill_id`、`skill_version`、`generated_at`、`assets`、`artifacts`、`notes`
- 资产本身还要满足 `contracts/asset-envelope.schema.json` 与对应的 `contracts/payloads/<asset_type>.schema.json`

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `evidence` |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; fabricated evidence or validation records; silent promotion of assets |

## 质量约束

- Every impacted asset entry names the path that produced it.
- Gaps are reported separately from impacts.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- every impacted entry cites at least one requirement or relationship id as its reason
- the report lists changed components and the strategy used
- gaps are listed with the affected component and behaviour

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/impact-analysis-001-contract.yaml`](evals/impact-analysis-001-contract.yaml) — 契约与资源完整性
- [`evals/impact-analysis-002-output.yaml`](evals/impact-analysis-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Claiming an asset is impacted without naming the path that connects it to the change
- Stretching an unrelated test case to cover a behaviour that has no asset

## 参考与示例

- [`references/impact-propagation-rules.md`](references/impact-propagation-rules.md) — Impact propagation rules
- [`examples/impact-analysis-output.json`](examples/impact-analysis-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-test-intelligence/impact-analysis --json
qa skills validate
qa skills eval --skill qa-test-intelligence/impact-analysis
node skills/qa-test-intelligence/subskills/impact-analysis/scripts/check.mjs
```
