---
name: qa-failure-intelligence/flaky-test-detection
version: 1.0.0
license: MIT
description: Detects non-deterministic tests by comparing outcomes across identical builds and commits and separates flakiness from real breakage.
kind: subskill
bundle: qa-failure-intelligence
triggers:
  - A test passed on retry with the same build and commit
  - The same test result differs between two runs of one build
inputs:
  - "asset:evidence"
  - "asset:test_script"
  - run history for the script with statuses
  - build and commit identifiers for each result
outputs:
  - "asset:evidence"
  - flakiness-report.json
contract: skill.yaml
---
# Flaky Test Detection（`qa-failure-intelligence/flaky-test-detection`）

> Sub-skill · Bundle [`qa-failure-intelligence`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Decide whether a test is flaky, with the paired pass and fail evidence for the same build and commit, or prove that it is consistently broken.

非目标：
- Do not quarantine a test that fails consistently; that is a defect.
- Do not infer flakiness from a single retry that passed.

## 触发条件

- A test passed on retry with the same build and commit
- The same test result differs between two runs of one build

## 工作流

  1. **group-results** — Group results by script, build and commit.
  2. **find-disagreement** — Find groups where the same build and commit produced both pass and fail.
  3. **separate-breakage** — Separate consistently failing scripts from flaky ones.
  4. **name-suspected-cause** — Record the suspected nondeterminism source from evidence (timing, ordering, shared state).

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `flaky-threshold` | How many paired outcomes are needed? | At least one pass and one fail for the same build and commit, and at least min_samples results in total. |
| `quarantine-recommendation` | Should the test be quarantined? | Recommend quarantine only when the flakiness is proven and the case is not the only coverage for a critical behaviour; otherwise recommend a fix. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `evidence`, `test_script` | — |
| 输出 | `evidence` | `flakiness-report.json` |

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

- Flakiness verdicts are based on paired outcomes, never on a single retry.
- A quarantine recommendation states which coverage is at risk.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- each flaky verdict cites at least one pass and one fail record for the same build and commit
- consistently failing scripts are labelled broken, not flaky
- each recommendation states the coverage impact

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/flaky-test-detection-001-contract.yaml`](evals/flaky-test-detection-001-contract.yaml) — 契约与资源完整性
- [`evals/flaky-test-detection-002-output.yaml`](evals/flaky-test-detection-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Calling a test flaky from a single passing retry
- Comparing outcomes across different commits to claim flakiness

## 参考与示例

- [`references/flakiness-detection-protocol.md`](references/flakiness-detection-protocol.md) — Flakiness detection protocol
- [`examples/flaky-test-detection-output.json`](examples/flaky-test-detection-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-failure-intelligence/flaky-test-detection --json
qa skills validate
qa skills eval --skill qa-failure-intelligence/flaky-test-detection
node skills/qa-failure-intelligence/subskills/flaky-test-detection/scripts/check.mjs
```
