---
name: qa-test-automation
version: 1.0.0
license: MIT
description: Generates deterministic automation artefacts from reviewed test cases through explicit api, browser, mobile and integration adapters.
kind: bundle
triggers:
  - Reviewed test cases need automation scripts
  - An adapter (api, browser, mobile, integration) needs a new script or a repaired one
inputs:
  - "asset:test_case"
  - "asset:test_data"
outputs:
  - "asset:test_script"
contract: bundle.yaml
---
# Test Automation（`qa-test-automation`）

> Skill Bundle · 角色：Automation Engineer · 机器可读契约 [`bundle.yaml`](bundle.yaml) · 契约版本 1.0.0

## 定位

Generates deterministic automation artefacts from reviewed test cases through explicit api, browser, mobile and integration adapters.

Turn reviewed test cases into deterministic, reproducible test scripts whose assertions map one to one onto test case steps.

非目标：
- Do not invent test cases or scenarios that were not reviewed upstream.
- Do not run against production; execution requires an explicitly named target.

## 触发条件

- Reviewed test cases need automation scripts
- An adapter (api, browser, mobile, integration) needs a new script or a repaired one

## Sub-skills

| Sub-skill | 能力 | 输出资产 |
| --- | --- | --- |
| [`test-automation-generation`](subskills/test-automation-generation/SKILL.md) | Produce a test script whose assertions map one to one onto test case steps and whose run produces bound evidence. | `test_script` |

## 工作流

  1. **select-adapter** — Choose the adapter for the case layer and record why.
  2. **map-steps** — Map each test case step to one action and one assertion.
  3. **add-flake-controls** — Add waits, seeds and idempotent setup so reruns are deterministic.
  4. **declare-binding** — Declare the script to case link and the evidence it must produce.
  5. **gate-determinism** — Reject the script if any assertion has no matching test case step.
     - gate: assertion count equals mapped step count and every assertion cites a step

## 决策点

| id | 问题 | 规则 |
| --- | --- | --- |
| `adapter-choice` | Which adapter should generate the script? | api for HTTP/contract behaviour, browser for rendered UI, mobile for device builds, integration for cross-service flows. |
| `wait-strategy` | How should the script wait for asynchronous state? | Wait on an observable condition or telemetry signal; never on a fixed sleep longer than one second. |

## Adapters

- `api` (api) — Generates HTTP/contract scripts that assert status, schema and payload semantics per step.
- `browser` (browser) — Generates UI scripts with accessible role-based locators and condition-based waits.
- `mobile` (mobile) — Generates device-build scripts with app state resets and deterministic fixtures.
- `integration` (integration) — Generates cross-service scripts with service startup, readiness polling and teardown.

## 权限

| 权限 | 范围 |
| --- | --- |
| read | `qa-data/**`, `contracts/**`, `registry/skills.json` |
| propose | `test_script` |
| write | `test_script` |
| promote | — |
| forbidden_side_effects | network access without an approved target; production data writes; bypassing sub-skill validation gates; fabricated validation or review records |

## 质量约束

- A bundle orchestrates its sub-skills; it never reimplements their logic inline.
- A bundle hands off only when the sub-skill invoked last passed its static gate.

## 校验与评测

- 契约：`bundle.yaml` + 每个 sub-skill 的 `skill.yaml` 由 `contracts/skill-contract.schema.json` 校验
- 注册：`registry/skills.json` 必须与磁盘目录、版本、权限、依赖一致
- 评测：`evals/qa-test-automation-bundle.yaml`，`oracle_policy: static_only`
- 追溯：每个产出资产必须带 provenance 与 traceability_policy 声明的 relationship

## 参考与示例

- [`references/adapter-contracts.md`](references/adapter-contracts.md) — Automation adapter contracts
- [`examples/bundle-routing-example.json`](examples/bundle-routing-example.json) — 路由示例

## 命令速查

```bash
qa skills list --bundle qa-test-automation
qa skills show qa-test-automation --json
qa skills validate
qa skills eval --skill qa-test-automation
```
