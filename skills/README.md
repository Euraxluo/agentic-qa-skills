# QA Skill Ecosystem

`skills/` holds **skill bundles**. A bundle is a role (Requirement Analyst,
Scenario Designer, Test Designer, …) that orchestrates a set of **sub-skills**.
A sub-skill is the unit that actually produces QA assets, and every sub-skill is
a complete package: contract, schemas, validation rules, eval cases, references,
examples and a deterministic check script.

```
skills/
  qa-requirement-intelligence/          bundle
    SKILL.md                            role, sub-skill index, workflow, gates
    bundle.yaml                         machine-readable bundle contract
    evals/qa-requirement-intelligence-bundle.yaml
    references/                         one level deep, linked from SKILL.md
    examples/                           one level deep, linked from SKILL.md
    subskills/
      requirement-decomposition/        sub-skill package
        SKILL.md                        how to run it
        skill.yaml                      the contract (validated by JSON Schema)
        input.schema.json               invocation contract
        output.schema.json              output contract
        validation.yaml                 static rules, runtime and evidence requirements
        evals/*.yaml                    deterministic eval cases
        references/*.md                 domain rules
        examples/*.json                 a sample output envelope
        scripts/check.mjs               deterministic package check
```

## Bundle index

| Bundle | Role | Sub-skills |
| --- | --- | --- |
| [`qa-requirement-intelligence`](qa-requirement-intelligence/SKILL.md) | Requirement Analyst | `requirement-decomposition`, `business-rule-extraction`, `requirement-ambiguity-analysis` |
| [`qa-scenario-engineering`](qa-scenario-engineering/SKILL.md) | Scenario Designer | `scenario-generation`, `edge-case-discovery`, `state-transition-analysis` |
| [`qa-test-design`](qa-test-design/SKILL.md) | Test Designer | `test-case-generation`, `test-case-review`, `coverage-validation` |
| [`qa-test-automation`](qa-test-automation/SKILL.md) | Automation Engineer | `test-automation-generation` + api/browser/mobile/integration adapters |
| [`qa-test-intelligence`](qa-test-intelligence/SKILL.md) | Impact Analyst / Test Set Curator | `impact-analysis`, `test-set-curation`, `test-execution-planning` |
| [`qa-failure-intelligence`](qa-failure-intelligence/SKILL.md) | Failure Analyst | `failure-triage`, `bug-reproduction`, `root-cause-analysis`, `flaky-test-detection`, `regression-analysis` |
| [`qa-asset-governance`](qa-asset-governance/SKILL.md) | QA Critic / Asset Governor | `asset-deduplication`, `asset-validation`, `asset-promotion`, `asset-versioning`, `provenance-management`, `relationship-discovery` |
| [`qa-exploratory-testing`](qa-exploratory-testing/SKILL.md) | Exploratory Tester | `agentic-browser-testing`, `observability-driven-testing`, `exploratory-session` |
| [`qa-dashboard`](qa-dashboard/SKILL.md) | QA Lead | `qa-console-review` |

9 bundles, 28 sub-skills, 65 eval cases. Counts are always available from
`qa skills list --json` and `registry/skills.json`.

## Adding a new sub-skill

1. Create the package directory:

   ```bash
   mkdir -p skills/<bundle>/subskills/<new-subskill>/{evals,references,examples,scripts}
   ```

2. Write `skill.yaml` and make it satisfy `contracts/skill-contract.schema.json`.
   Copy the shape from a neighbour; every top-level field is required:

   ```yaml
   identity:
     skill_id: <bundle>/<new-subskill>     # must match the path
     name: New Sub-skill
     version: 1.0.0
     kind: subskill                       # bundle.yaml uses kind: bundle
     category: design                     # requirement|scenario|design|automation|intelligence|failure|governance|exploration|console
     description: One sentence about what the sub-skill does and when it applies.
     bundle: <bundle>
     status: active
     license: MIT
     source: original                     # anything else needs recorded attribution
     owner: design-squad
   objective: One verifiable sentence.
   non_goals: [What it must not do]
   triggers: [When to invoke it]
   inputs:
     asset_types: [scenario]
     context: [what the caller must supply]
     parameters: [{name: layer, description: Preferred layer., default: api, enum: [api, ui]}]
   outputs:
     asset_types: [test_case]
     artifacts: [test-case-batch.md]
   procedure:
     steps: [{id: write-steps, description: Write one expectation per step.}]
     decision_points: [{id: split, question: One step or two?, rule: Split when the actions fail independently.}]
   tools:
     allowed: [Read, Write]
     required: [Read]
     forbidden: [production system writes]
   constraints: [Assertions are observable from outside the system.]
   validation:
     static_rules: [asset_id matches ^tc-…]
     runtime_requirements: [Static checks only; runtime needs bound evidence.]
     evidence_requirements: [Cite evidence by id.]
   evaluation:
     datasets: [evals/<new-subskill>-001-contract.yaml, evals/<new-subskill>-002-output.yaml]
     metrics: [static_check_pass_rate]
     minimums: {static_check_pass_rate: 1}
     oracle_policy: static_only
   permissions:
     read: [qa-data/**, contracts/**]
     propose: [test_case]
     write: []
     promote: []
     forbidden_side_effects: [production data writes]
   dependencies:
     skills: [qa-scenario-engineering/scenario-generation]
     assets: [scenario]
   adapters: []
   traceability_policy:
     asset_id_prefixes: {test_case: tc}
     require_provenance: true
     required_relationships: [{asset_type: test_case, type: covers, target_type: scenario}]
     evidence_required: false
   ```

3. Write `SKILL.md` with the same frontmatter contract as a skill
   (`name`, `version`, `description`, `triggers`, `inputs`, `outputs`) and link
   every file you add under `references/` and `examples/` by relative path.

4. Write `input.schema.json` and `output.schema.json` (both need `$schema` and
   `type`), `validation.yaml` (its `static_rules` statements must match the
   contract statement by statement, at least one rule must bind to a real script
   or eval check, and non-executable rules must say
   `enforcement: declaration_only`), at least two eval cases (`evals/*.yaml`),
   one reference, one example and `scripts/check.mjs`:

   ```js
   #!/usr/bin/env node
   import { runSubskillChecks } from '../../../../../harness/index.mjs';
   process.exit(runSubskillChecks('<bundle>/<new-subskill>').findings.some((f) => f.level === 'error') ? 1 : 0);
   ```

5. Register it and verify:

   ```bash
   node harness/sync-registry.mjs --write   # update registry/skills.json
   node skills/<bundle>/subskills/<new-subskill>/scripts/check.mjs
   node harness/run-all.mjs
   npm test
   ```

`qa skills validate` fails with a precise message for every missing piece: no
`skill.yaml`, a schema that is not a JSON Schema document, an unlinked example,
an eval case without checks, an unresolvable dependency, a dependency cycle in
the permission model, or a registry that drifted from disk.

## Eval case format

Every eval case carries the same seven fields:

```yaml
id: qa-test-design__test-case-generation__001
skill_id: qa-test-design/test-case-generation
title: Contract and resource integrity
status: static          # static | runtime | manual
oracle: static_only     # anything mentioning live/model/llm is rejected
input:
  kind: skill_package
  target: skills/qa-test-design/subskills/test-case-generation
expected: [the contract validates, resources are linked]
anti_patterns: [a contract field present only in Markdown]
checks:
  - {id: contract-valid, type: contract}
  - {id: resources-linked, type: resource_links}
notes: Static checks only.
```

Supported check types live in `src/lib/eval-check-types.js` and are implemented
in `src/lib/evals.js`: `contract`, `bundle_contract`, `frontmatter`,
`json_schema_document`, `yaml_field_non_empty`, `resource_links`,
`json_schema`, `asset_envelope`, `asset_id_prefix`, `provenance_binding`,
`version_independence`, `forbidden_regex`, `bundle_subskills`, `dependencies`,
`eval_input_schema`, `asset_traceability`, plus the domain capability profiles
`ambiguity_profile`, `edge_case_profile`, `state_transition_profile`,
`duplicate_resolution_profile`, `historical_defect_profile` and
`coverage_profile`. An unknown type is rejected at lint time and reported
`BLOCKED` at run time — never `PASS`.

## Static validation rules

| Rule | Error code |
| --- | --- |
| Bundle/sub-skill directories match the registry | `registry-missing-skill`, `registry-unknown-skill` |
| `skill.yaml` / `bundle.yaml` satisfies the contract schema | `skill-contract-invalid` |
| `identity.skill_id`, `kind`, `bundle` match the path | `skill-id-mismatch`, `skill-kind-mismatch`, `skill-bundle-mismatch` |
| Frontmatter `version` matches the contract | `skill-version-mismatch` |
| Package has schemas, validation.yaml, evals, references, examples, script | `subskill-package-incomplete` |
| Every reference/example is linked from `SKILL.md` | `skill-resource-unlinked` |
| Eval cases declare id/input/expected/anti_patterns/checks/oracle/status | `eval-case-invalid` |
| Permissions stay inside what the skill reads and produces | `permission-write-unbounded`, `permission-propose-unbounded`, `permission-promote-unbounded` |
| Sub-skill permissions are a subset of the bundle grant; only governance promotes | `permission-subskill-exceeds-bundle`, `permission-promote-forbidden` |
| Id prefixes match the asset type | `traceability-prefix-mismatch` |
| Dependencies resolve to a real skill | `dependency-unresolved` |
| `validation.yaml` matches `skill.yaml` statements, binds enforceable rules to real scripts/eval checks, and marks non-executable rules `declaration_only` | `validation-rules-drift`, `validation-rule-reference-missing`, `validation-rule-unenforced-claim`, `validation-rule-binding-missing` |
| `evaluation.datasets` exists and matches the eval files on disk | `evaluation-dataset-missing`, `evaluation-dataset-drift` |
| Every sub-skill validates an input sample against `input.schema.json` | `subskill-input-schema-unused` |
| Adapter `entry` exists or is explicitly `metadata_only` | `adapter-entry-missing`, `adapter-metadata-claimed` |

## Source and license boundary

Every bundle and sub-skill here is original work written for this repository
(`source: original`, `license: MIT`). The `research/` directory holds read-only
snapshots of other people's repositories that were studied for structural ideas.
No text, prompt, template, script or eval case from them was copied, and nothing
from a PolyForm Noncommercial repository was reproduced. `registry/skills.json`
records this boundary in its `license_boundary` block, which the harness and the
dashboard both display.
