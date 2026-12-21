---
name: qa-test-intelligence
version: 1.0.0
license: MIT
description: "Decides what to run: maps a change to impacted assets, curates a deterministic test set and turns it into an executable plan with gates."
kind: bundle
triggers:
  - A pull request, commit or incident needs a targeted regression scope
  - A full regression is too slow and the team needs a risk-based subset
inputs:
  - "asset:requirement"
  - "asset:scenario"
  - "asset:test_case"
  - "asset:test_script"
outputs:
  - "asset:evidence"
contract: bundle.yaml
---
# Test Intelligence（`qa-test-intelligence`）

> Skill Bundle · 角色：Impact Analyst and Test Set Curator · 机器可读契约 [`bundle.yaml`](bundle.yaml) · 契约版本 1.0.0

## 定位

Decides what to run: maps a change to impacted assets, curates a deterministic test set and turns it into an executable plan with gates.

Select the smallest test set that still protects the change, with a stated reason for every included and excluded asset.

非目标：
- Do not execute tests; planning stops at an executable plan with evidence requirements.
- Do not silently drop high-risk assets to shorten a run.

## 触发条件

- A pull request, commit or incident needs a targeted regression scope
- A full regression is too slow and the team needs a risk-based subset

## Sub-skills

| Sub-skill | 能力 | 输出资产 |
| --- | --- | --- |
| [`impact-analysis`](subskills/impact-analysis/SKILL.md) | Produce an impact report that lists impacted components, affected assets with reasons, and gaps where no asset covers the change. | `evidence` |
| [`test-set-curation`](subskills/test-set-curation/SKILL.md) | Produce a curated, reproducible set of assets that covers every critical impacted behaviour without unbounded scope growth. | `evidence` |
| [`test-execution-planning`](subskills/test-execution-planning/SKILL.md) | Produce an executable plan whose gates and evidence requirements make a pass/fail decision deterministic. | `evidence` |

## 工作流

  1. **map-impact** — Map the change to impacted components and assets.
  2. **curate-set** — Curate the run set with explicit include and exclude reasons.
  3. **plan-execution** — Turn the set into an ordered plan with environment and gates.
  4. **gate-risk** — Block the plan while a critical asset has no covering execution path.
     - gate: every critical impacted asset is either in the plan or has a documented exclusion

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `include-or-exclude` | Should this asset be included in the run set? | Include when the change can alter its expected result; exclude only with a written reason and a risk owner. |
| `run-size` | How large may the curated set grow? | Grow the set until every critical impacted asset is covered; stop adding medium and low risk assets once the time budget is met. |

## Adapters

- 本 bundle 不声明 adapter，直接以资产与 CLI 输出为边界。

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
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
- 评测：`evals/qa-test-intelligence-bundle.yaml`，`oracle_policy: static_only`
- 追溯：每个产出资产必须带 provenance 与 traceability_policy 声明的 relationship

## 参考与示例

- [`references/test-intelligence-map.md`](references/test-intelligence-map.md) — Test intelligence bundle map
- [`examples/bundle-routing-example.json`](examples/bundle-routing-example.json) — 路由示例

## 命令速查

```bash
qa skills list --bundle qa-test-intelligence
qa skills show qa-test-intelligence --json
qa skills validate
qa skills eval --skill qa-test-intelligence
```
