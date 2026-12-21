# Agentic QA Skills

Repository-level skills that let coding agents run a complete QA loop on top of `qa-data/` and the `qa` CLI. Each skill is a self-contained directory with a `SKILL.md` and optional one-level-deep `references/` and `examples/`.

## Skill index

| Skill | Purpose | Primary CLI |
| --- | --- | --- |
| [`qa-intent-mining`](./qa-intent-mining/SKILL.md) | Turn requirements, PRs, issues and incidents into traceable QA asset candidates. | `qa assets list`, `qa validate` |
| [`qa-asset-curation`](./qa-asset-curation/SKILL.md) | Normalize, dedupe, review lifecycle/maturity/risk/tags and keep snapshots reproducible. | `qa assets list`, `qa validate`, `qa snapshot create` |
| [`qa-impact-analysis`](./qa-impact-analysis/SKILL.md) | Map changes to impacted assets, dynamic test sets and plans. | `qa plans resolve`, `qa assets list` |
| [`qa-test-planning`](./qa-test-planning/SKILL.md) | Design deterministic dynamic test sets (selector DSL) and risk-based plans with gates. | `qa plans resolve`, `qa snapshot` |
| [`qa-failure-diagnosis`](./qa-failure-diagnosis/SKILL.md) | Triage failures/flaky results with evidence, classify root cause, choose next actions. | `qa summary`, `qa plans resolve` |
| [`qa-dashboard`](./qa-dashboard/SKILL.md) | Run and interpret the local dashboard + JSON API. | `qa serve` |

## SKILL.md contract

`qa validate` checks the skills directory (`skills/`) and reports errors if a skill breaks the contract:

- `SKILL.md` starts with YAML frontmatter delimited by `---` and includes:
  - `name` (must match the directory name)
  - `description` (at least one sentence, ≥ 20 characters)
  - `version` (semver, e.g. `1.0.0`)
  - `triggers`, `inputs`, `outputs` (non-empty lists)
- Optional frontmatter fields such as `license` and `quality_gates` are allowed.
- `references/` and `examples/` are **one level deep**: files only, no nested directories.
- Every file under `references/` or `examples/` must be linked from the skill's `SKILL.md` (mention the relative path, e.g. `references/selector-dsl.md`).
- Missing `references/` or `examples/` is a warning, not an error.

The parser is a dependency-free YAML subset supporting `key: value`, inline arrays `[a, b]` and block lists:

```yaml
---
name: qa-my-skill
version: 1.0.0
license: MIT
description: One or two sentences describing what the skill does and when to use it.
triggers:
  - first trigger
  - second trigger
inputs:
  - qa-data/assets/*.json
outputs:
  - updated qa-data/test-sets/*.json
---
```

## Authoring checklist

1. Create `skills/<name>/SKILL.md` with the frontmatter above and body sections: 触发条件 / 工作流 / 输入 / 输出 / 质量约束 / 参考与示例 / 命令速查.
2. Add at least one `references/*.md` and one `examples/*.json|md`, then link them from `SKILL.md` using `references/<file>` and `examples/<file>`.
3. Use only `qa` CLI commands and `qa-data` fields that actually exist in this repository; keep guidance deterministic.
4. Run `node bin/qa.js validate` and `npm test` before committing.

## Shared data layout

```
qa-data/
  config.json          project metadata + dashboard title
  assets/*.json        QA assets (type, tags, lifecycle, maturity, risk, provenance)
  test-sets/*.json     dynamic selectors (all/any/none, params)
  test-plans/*.json    targets + gates
  test-runs/*.json     execution results
  evidence/*.json      logs, screenshots, traces, reports
  snapshots/*.json     reproducible digests + resolved sets/plans
```

See the repository `README.md` and `ARCHITECTURE.md` for the CLI reference, data model and design decisions.
