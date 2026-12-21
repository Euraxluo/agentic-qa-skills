---
name: qa-exploratory-testing/observability-driven-testing
version: 1.0.0
license: MIT
description: Asserts behaviour through traces, metrics and logs so that invisible failures become evidence-backed findings.
kind: subskill
bundle: qa-exploratory-testing
triggers:
  - A behaviour is only observable through telemetry
  - A trace shows an anomaly that no assertion covers
inputs:
  - "asset:test_case"
  - "asset:test_script"
  - trace ids or time window for the observation
  - the expectation the telemetry should satisfy
outputs:
  - "asset:evidence"
  - telemetry-assertions.md
contract: skill.yaml
---
# Observability Driven Testing（`qa-exploratory-testing/observability-driven-testing`）

> Sub-skill · Bundle [`qa-exploratory-testing`](../../SKILL.md) · 机器可读契约 [`skill.yaml`](skill.yaml) · 契约版本 1.0.0

## 目标

Corroborate or refute observed behaviour with telemetry, producing evidence assets that a reviewer can verify from the trace id.

非目标：
- Do not treat the absence of a log line as proof of correct behaviour.
- Do not query production telemetry without an approved read scope.

## 触发条件

- A behaviour is only observable through telemetry
- A trace shows an anomaly that no assertion covers

## 工作流

  1. **define-expectation** — State the telemetry expectation (span present, latency bound, error rate) before querying.
  2. **query-signal** — Query the signal for the run window and record the query.
  3. **assert** — Assert the expectation and mark the observation pass or fail.
  4. **capture** — Capture the excerpt as evidence bound to run, build, commit and target.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `signal-insufficient` | The telemetry is incomplete - what do we record? | Record insufficient_evidence and name the missing span or metric; never infer success from silence. |
| `flaky-vs-broken` | The metric breach appears once - flaky or real? | One occurrence is an observation, not a verdict; require a second matching window before classifying. |

## 输入与输出

| | 资产类型 | 产物 |
| --- | --- | --- |
| 输入 | `test_case`, `test_script` | — |
| 输出 | `evidence` | `telemetry-assertions.md` |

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

- Expectations are stated before the query so the assertion cannot be fitted to the data.
- Telemetry evidence names the query and the time window.

## 校验与评测

静态规则（`validation.yaml` 中的 `static_rules`）：

- each observation records the signal, the query window and the expectation it asserts
- missing telemetry is recorded as insufficient_evidence, not as pass
- captured evidence carries run_id, build_id, commit and target

评测数据集（`oracle_policy: static_only`，不声明任何 live/模型评测结果）：

- [`evals/observability-driven-testing-001-contract.yaml`](evals/observability-driven-testing-001-contract.yaml) — 契约与资源完整性
- [`evals/observability-driven-testing-002-output.yaml`](evals/observability-driven-testing-002-output.yaml) — 输出可追溯性

反面模式（anti-patterns）：

- Claiming success because no error appeared in the logs
- Fitting the expectation to the observed data after querying

## 参考与示例

- [`references/telemetry-assertion-patterns.md`](references/telemetry-assertion-patterns.md) — Telemetry assertion patterns
- [`examples/observability-driven-testing-output.json`](examples/observability-driven-testing-output.json) — 示例输出信封（内含 draft 阶段资产）
- [`scripts/check.mjs`](scripts/check.mjs) — 确定性校验脚本，等价于在仓库根目录运行 harness

## 命令速查

```bash
qa skills show qa-exploratory-testing/observability-driven-testing --json
qa skills validate
qa skills eval --skill qa-exploratory-testing/observability-driven-testing
node skills/qa-exploratory-testing/subskills/observability-driven-testing/scripts/check.mjs
```
