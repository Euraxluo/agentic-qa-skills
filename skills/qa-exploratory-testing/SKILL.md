---
name: qa-exploratory-testing
version: 1.0.0
license: MIT
description: Explores systems by acting through a browser, reading telemetry and running time-boxed sessions that end in scenarios and defects.
kind: bundle
triggers:
  - A new surface has no scenarios yet and needs exploration
  - Telemetry shows an anomaly that no test asserts
  - A time-boxed charter session is scheduled
inputs:
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_data"
  - "asset:test_script"
  - "asset:requirement"
outputs:
  - "asset:evidence"
  - "asset:scenario"
  - "asset:defect"
contract: bundle.yaml
---
# Exploratory Testing（`qa-exploratory-testing`）

> Skill Bundle · 角色：Exploratory Tester · 机器可读契约 [`bundle.yaml`](bundle.yaml) · 契约版本 1.0.0

## 定位

Explores systems by acting through a browser, reading telemetry and running time-boxed sessions that end in scenarios and defects.

Convert exploration into assets: every session ends with new scenarios, evidence-backed defects or a documented no-finding result.

非目标：
- Do not run unrestricted actions against production; exploration targets a named environment.
- Do not replace scripted regression; exploration supplements it with findings.

## 触发条件

- A new surface has no scenarios yet and needs exploration
- Telemetry shows an anomaly that no test asserts
- A time-boxed charter session is scheduled

## Sub-skills

| Sub-skill | 能力 | 输出资产 |
| --- | --- | --- |
| [`agentic-browser-testing`](subskills/agentic-browser-testing/SKILL.md) | Explore a user-visible surface through the browser and return observations with evidence that a reviewer can replay. | `evidence` |
| [`observability-driven-testing`](subskills/observability-driven-testing/SKILL.md) | Corroborate or refute observed behaviour with telemetry, producing evidence assets that a reviewer can verify from the trace id. | `evidence` |
| [`exploratory-session`](subskills/exploratory-session/SKILL.md) | Keep exploration accountable: a charter, a time box, recorded observations and a harvest of assets at the end. | `scenario`, `defect` |

## 工作流

  1. **set-charter** — Write the charter: target, risk focus, time box and stop conditions.
  2. **explore** — Act on the system through an adapter and record observations with evidence.
  3. **read-telemetry** — Corroborate observations with traces, metrics and logs.
  4. **harvest** — Turn findings into scenarios, defects or a documented no-finding note.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `finding-or-noise` | Is this observation a finding? | A finding needs an expectation it violates; if no expectation exists, record it as an ambiguity instead. |
| `stop-early` | When do we stop the session? | Stop at the time box, on a critical finding, or when the charter coverage is met, whichever comes first. |

## Adapters

- `browser` (browser) — Drives a real browser session with accessible locators and screenshot evidence.
- `telemetry` (runtime) — Reads traces, metrics and logs to corroborate observed behaviour.

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `scenario`, `defect` |
| write | `evidence` |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; bypassing sub-skill validation gates; fabricated validation or review records |

## 质量约束

- A bundle orchestrates its sub-skills; it never reimplements their logic inline.
- A bundle hands off only when the sub-skill invoked last passed its static gate.

## 校验与评测

- 契约：`bundle.yaml` + 每个 sub-skill 的 `skill.yaml` 由 `contracts/skill-contract.schema.json` 校验
- 注册：`registry/skills.json` 必须与磁盘目录、版本、权限、依赖一致
- 评测：`evals/qa-exploratory-testing-bundle.yaml`，`oracle_policy: static_only`
- 追溯：每个产出资产必须带 provenance 与 traceability_policy 声明的 relationship

## 参考与示例

- [`references/exploration-charter-template.md`](references/exploration-charter-template.md) — Exploration charter template
- [`examples/bundle-routing-example.json`](examples/bundle-routing-example.json) — 路由示例

## 命令速查

```bash
qa skills list --bundle qa-exploratory-testing
qa skills show qa-exploratory-testing --json
qa skills validate
qa skills eval --skill qa-exploratory-testing
```
