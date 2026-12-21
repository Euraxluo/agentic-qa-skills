---
name: qa-dashboard
version: 1.0.0
license: MIT
description: Reads the local dashboard and its JSON API and turns contract health, eval coverage, traceability and gate status into a review.
kind: bundle
triggers:
  - A release review needs a QA status statement
  - The dashboard shows red panels and someone needs the follow-up list
inputs:
  - "asset:requirement"
  - "asset:business_rule"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
  - "asset:defect"
  - "asset:evidence"
  - "asset:test_data"
outputs:
  - "asset:evidence"
contract: bundle.yaml
---
# QA Console（`qa-dashboard`）

> Skill Bundle · 角色：QA Lead · 机器可读契约 [`bundle.yaml`](bundle.yaml) · 契约版本 1.0.0

## 定位

Reads the local dashboard and its JSON API and turns contract health, eval coverage, traceability and gate status into a review.

Give a human a defensible reading of the QA console: what is green, what is red, and what is simply not run.

非目标：
- Do not treat a NOT_RUN or BLOCKED panel as green.
- Do not change assets from the console; it is a read-only review surface.

## 触发条件

- A release review needs a QA status statement
- The dashboard shows red panels and someone needs the follow-up list

## Sub-skills

| Sub-skill | 能力 | 输出资产 |
| --- | --- | --- |
| [`qa-console-review`](subskills/qa-console-review/SKILL.md) | Produce a console review with one line per health dimension, each labelled pass, fail or not-run, plus owned follow-ups. | `evidence` |

## 工作流

  1. **read-console** — Read the summary, validation, registry, eval and traceability endpoints.
  2. **separate-states** — Separate static validation, eval static checks and missing runtime evidence.
  3. **list-actions** — Turn each non-pass state into a concrete follow-up with an owner bundle.

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `green-means` | What may be reported as green? | Only static validation and eval static checks can be green today; runtime evidence is NOT_RUN until a run is executed and bound. |
| `blocking` | What blocks a release review? | Any validation error, any failing eval static check, or a critical requirement without a covering test case. |

## Adapters

- 本 bundle 不声明 adapter，直接以资产与 CLI 输出为边界。

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json`, `dashboard/**` |
| propose | — |
| write | — |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; bypassing sub-skill validation gates; fabricated validation or review records |

## 质量约束

- A bundle orchestrates its sub-skills; it never reimplements their logic inline.
- A bundle hands off only when the sub-skill invoked last passed its static gate.

## 校验与评测

- 契约：`bundle.yaml` + 每个 sub-skill 的 `skill.yaml` 由 `contracts/skill-contract.schema.json` 校验
- 注册：`registry/skills.json` 必须与磁盘目录、版本、权限、依赖一致
- 评测：`evals/qa-dashboard-bundle.yaml`，`oracle_policy: static_only`
- 追溯：每个产出资产必须带 provenance 与 traceability_policy 声明的 relationship

## 参考与示例

- [`references/console-review-checklist.md`](references/console-review-checklist.md) — Console review checklist
- [`examples/bundle-routing-example.json`](examples/bundle-routing-example.json) — 路由示例

## 运行 console

```bash
qa serve --port 4317          # dashboard + JSON API at http://127.0.0.1:4317
qa validate --json            # static validation, eval static checks and runtime evidence, kept separate
qa summary --json             # qa-data health metrics
```

The console reads these endpoints: `/api/summary`, `/api/validate`, `/api/ecosystem`
(registry, contract health, eval distribution, workflows, traceability, license
boundary), plus the per-panel aliases `/api/skills`, `/api/contracts`,
`/api/evals`, `/api/workflows`, `/api/traceability`.

## 命令速查

```bash
qa skills list --bundle qa-dashboard
qa skills show qa-dashboard --json
qa skills validate
qa skills eval --skill qa-dashboard
node harness/run-all.mjs
```
