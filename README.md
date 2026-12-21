# Agentic QA Skills Suite

A repository-level QA toolkit for coding agents and QA engineers: a **QA skill
ecosystem** (9 bundles, 28 sub-skills, unified skill contract, QA asset
contracts, registry, workflows, deterministic harness and eval dataset), a
zero-dependency **`qa` CLI**, a structured **`qa-data/`** model, deterministic
**dynamic test-set resolution**, snapshot reproducibility checks, and a local
**dashboard + JSON API**.

- **Zero runtime dependencies** — only Node.js 20+ built-in modules (`node:http`, `node:fs`, `node:crypto`, `node:test`).
- **Deterministic by design** — selector resolution, digests, contract validation, eval checks and snapshot verification are key-order independent and reproducible.
- **Offline dashboard** — static HTML/CSS/JS served by `qa serve`, no CDN, no fonts, no telemetry.
- **Bundle + sub-skill skills** — every bundle orchestrates sub-skills, and every sub-skill is a full package (`SKILL.md`, `skill.yaml`, I/O schemas, `validation.yaml`, eval cases, references, examples, deterministic check script).
- **Honest verification** — static validation, eval static checks and missing runtime evidence are reported as three separate verdicts. `NOT_RUN` / `BLOCKED` / `INSUFFICIENT_EVIDENCE` never count as `PASS`, and no live model evaluation is claimed.

## Quick start

```bash
# Node.js 20+ required. No npm install needed (no dependencies).
node bin/qa.js validate          # qa-data + contracts + skills + registry + workflows + evals
node bin/qa.js skills validate   # the skill ecosystem on its own
node bin/qa.js skills eval --all # run every eval case's deterministic static checks
node bin/qa.js workflow validate # workflow stages, gates and return paths
node bin/qa.js summary           # QA health summary in the terminal
node bin/qa.js assets list       # list QA assets
node bin/qa.js assets validate-contracts --json
node bin/qa.js plans resolve plan-auth-release --json
node bin/qa.js snapshot verify
node bin/qa.js serve             # dashboard at http://127.0.0.1:4317
node harness/run-all.mjs         # every deterministic harness check at once
npm test                         # full test suite (node:test)
```

Scaffold QA data in a new project:

```bash
node /path/to/agentic-qa-skills/bin/qa.js init --dir ./my-project
cd my-project
node /path/to/agentic-qa-skills/bin/qa.js validate
```

Or link the CLI once:

```bash
npm link            # from the repo root, then use `qa <command>` anywhere
qa serve --port 4317
```

## CLI reference

```
qa <command> [options]
```

| Command | Description |
| --- | --- |
| `qa init [--dir <path>] [--project <name>] [--force] [--json]` | Scaffold `qa-data/` with 16 assets, 5 dynamic test sets, 4 plans, 5 runs, 20 evidence records and a reproducible snapshot. Refuses non-empty target unless `--force`. |
| `qa validate [--data-dir <path>] [--skills-dir <path>] [--json]` | Validate qa-data **and** the skill ecosystem: contracts, bundles, registry, workflows, asset contracts, eval checks. Exit code `1` on errors. Reports static validation, eval static checks and missing runtime evidence separately. |
| `qa skills list [--bundle <id>] [--status <status>] [--json]` | List registered sub-skills with version, category, status, outputs and eval counts. |
| `qa skills show <skill-id> [--json]` | Show one bundle or sub-skill: contract summary, permissions, dependencies, eval verdicts and the runtime-evidence state. |
| `qa skills validate [--json]` | Validate contracts, bundles, sub-skills, registry, workflows, asset contracts and eval cases. Exit code `1` on errors. |
| `qa skills eval --skill <skill-id> \| --all [--json]` | Run every eval case's deterministic static checks. Reports PASS / FAIL / NOT_RUN / BLOCKED separately. |
| `qa workflow show <workflow-id> [--json]` / `qa workflow validate [--json]` | Print a workflow's stages, gates and return paths, or validate all workflows. |
| `qa summary [--json]` | Print asset counts, risk distribution, coverage, run status, recent failures, dynamic set results, plan gates, snapshots and validation status. |
| `qa assets list [--type <t>] [--tag <tag>] [--lifecycle <s>] [--risk <r>] [--maturity <m>] [--component <c>] [--q <text>] [--json]` | List/filter assets. Repeat flags or pass comma-separated values; multiple tags must all match. |
| `qa assets validate-contracts [--json]` | Validate asset envelopes and payloads against `contracts/asset-envelope.schema.json` and `contracts/payloads/*.schema.json`, and report lifecycle, evidence and traceability stats. |
| `qa plans list [--json]` | List plans with targets and gates. |
| `qa plans resolve <planId> [--param k=v]... [--strict] [--json]` | Resolve a plan into a deterministic asset set and evaluate gates. `--strict` exits `1` when gates fail; resolution errors always exit `1`. |
| `qa plans resolve --all [--param k=v]... [--json]` | Resolve every plan. |
| `qa snapshot [create] [--id <id>] [--json]` | Create a snapshot (idempotent: re-running on unchanged data writes nothing). |
| `qa snapshot verify [--all \| --id <id>] [--json]` | Verify snapshot reproducibility against current data (default: latest snapshot). |
| `qa snapshot list [--json]` / `qa snapshot show [--id <id>]` | List snapshots with `reproducible` flags, or print one snapshot JSON. |
| `qa serve [--port <port>] [--host <host>] [--data-dir <path>]` | Start the dashboard + JSON API (default `127.0.0.1:4317`). |
| `qa --help`, `qa --version` | Help text / semver version. |

Global option: `--data-dir <path>` (default `./qa-data`). `--json` gives machine-readable output on every command that prints a report.

`--param` values are parsed as JSON-ish literals: numbers, booleans, `null`, arrays/objects (`--param 'requiredTags=["contract","smoke"]'`), otherwise strings. `-p` is accepted as an alias for `--port`.

## Skills: bundles and sub-skills

Skills are not loose `SKILL.md` files. `skills/` holds **bundles**; each bundle is
a QA role that orchestrates **sub-skills**, and each sub-skill is a complete
package that produces QA assets.

```
skills/<bundle>/
  SKILL.md              role, sub-skill index, workflow, gates, commands
  bundle.yaml           machine-readable bundle contract
  evals/                bundle-level eval case
  references/ examples/ one level deep, linked from SKILL.md
  subskills/<id>/
    SKILL.md skill.yaml input.schema.json output.schema.json
    validation.yaml evals/ references/ examples/ scripts/check.mjs
```

| Bundle | Role | Sub-skills |
| --- | --- | --- |
| [`qa-requirement-intelligence`](skills/qa-requirement-intelligence/SKILL.md) | Requirement Analyst | `requirement-decomposition`, `business-rule-extraction`, `requirement-ambiguity-analysis` |
| [`qa-scenario-engineering`](skills/qa-scenario-engineering/SKILL.md) | Scenario Designer | `scenario-generation`, `edge-case-discovery`, `state-transition-analysis` |
| [`qa-test-design`](skills/qa-test-design/SKILL.md) | Test Designer | `test-case-generation`, `test-case-review`, `coverage-validation` |
| [`qa-test-automation`](skills/qa-test-automation/SKILL.md) | Automation Engineer | `test-automation-generation` + api / browser / mobile / integration adapters |
| [`qa-test-intelligence`](skills/qa-test-intelligence/SKILL.md) | Impact Analyst, Test Set Curator | `impact-analysis`, `test-set-curation`, `test-execution-planning` |
| [`qa-failure-intelligence`](skills/qa-failure-intelligence/SKILL.md) | Failure Analyst | `failure-triage`, `bug-reproduction`, `root-cause-analysis`, `flaky-test-detection`, `regression-analysis` |
| [`qa-asset-governance`](skills/qa-asset-governance/SKILL.md) | QA Critic, Asset Governor | `asset-deduplication`, `asset-validation`, `asset-promotion`, `asset-versioning`, `provenance-management`, `relationship-discovery` |
| [`qa-exploratory-testing`](skills/qa-exploratory-testing/SKILL.md) | Exploratory Tester | `agentic-browser-testing`, `observability-driven-testing`, `exploratory-session` |
| [`qa-dashboard`](skills/qa-dashboard/SKILL.md) | QA Lead | `qa-console-review` |

9 bundles, 28 sub-skills, 65 eval cases — always check with
`qa skills list --json` and `registry/skills.json`.

### Why bundles plus sub-skills

- **A bundle is the role, a sub-skill is the capability.** "Requirement
  intelligence" is one thing a person does; decomposition, rule extraction and
  ambiguity analysis are three separately testable capabilities with different
  inputs, outputs and failure modes.
- **Uniform contracts beat prose.** Every package carries `skill.yaml`, which is
  validated against [`contracts/skill-contract.schema.json`](contracts/skill-contract.schema.json):
  identity, objective/non-goals, triggers, inputs, outputs, procedure with
  decision points, tools, constraints, validation, evaluation, permissions,
  dependencies, adapters and a traceability policy.
- **Every capability is checkable alone.** Each sub-skill ships I/O schemas,
  `validation.yaml`, at least two eval cases, one reference, one example and a
  deterministic `scripts/check.mjs`, so `node skills/<bundle>/subskills/<id>/scripts/check.mjs`
  verifies that package and nothing else.
- **Permissions are structural.** Producers propose drafts; a skill's `write`
  scope is limited to asset types it reads or produces and must stay inside its
  bundle grant. Skills that produce evidence may write evidence (for example
  exploratory testing and test-automation record it); the automation bundle
  writes test scripts. Only `qa-asset-governance` may promote assets. The
  harness rejects sub-skill permissions that exceed the bundle grant, any
  promote grant outside `qa-asset-governance`, and any write scope that leaves
  what the skill reads or produces.

See [`skills/README.md`](skills/README.md) for the authoring guide, including a
complete "add a new sub-skill" walkthrough.

### Upgrading from the six flat skills (0.1.x)

The six v0.1 skills were replaced by the bundles above. Their guidance now lives
in each bundle's `references/` and in this README (the selector DSL is documented
in [Dynamic test-set selector](#dynamic-test-set-selector) below).

| 0.1 skill | Replaced by |
| --- | --- |
| `qa-intent-mining` | `qa-requirement-intelligence` (+ `qa-scenario-engineering`) |
| `qa-asset-curation` | `qa-asset-governance` |
| `qa-impact-analysis` | `qa-test-intelligence` |
| `qa-test-planning` | `qa-test-design`, `qa-scenario-engineering`, `qa-test-intelligence` |
| `qa-failure-diagnosis` | `qa-failure-intelligence` |
| `qa-dashboard` | `qa-dashboard/qa-console-review` |

Nothing in the data model changed: the selector DSL, plans, runs, evidence,
snapshots and `qa-data/assets/*.json` validate and resolve exactly as before, and
every pre-existing CLI command keeps its flags and output shape.

## Skill contract

Two layers, both enforced:

1. **`SKILL.md`** (human) — YAML frontmatter with `name`, `version`,
   `description`, `triggers`, `inputs`, `outputs`; `references/` and `examples/`
   one level deep; every file linked from the document.
2. **`skill.yaml` / `bundle.yaml`** (machine) — the whole contract, validated by
   `contracts/skill-contract.schema.json`. Markdown is documentation; the YAML
   is the contract. `contracts/skill-contract.yaml` documents the same fields
   for humans and is diffed against the schema, so the two cannot drift.

## QA asset contract

Skills produce **assets**, and assets have a contract too:

- [`contracts/asset-envelope.schema.json`](contracts/asset-envelope.schema.json) —
  id, type, `schema_version`, `version`, lifecycle, maturity, scope, tags,
  multi-source provenance, relationships, validation records, the version
  triplet and the payload slot.
- [`contracts/payloads/*.schema.json`](contracts/payloads) — one payload schema
  per asset type: `requirement`, `business_rule`, `scenario`, `test_case`,
  `test_script`, `defect`, `evidence`, `test_data`.
- [`contracts/asset-relationship.schema.json`](contracts/asset-relationship.schema.json) —
  typed, directed edges (`derived_from`, `covers`, `verifies`, `reproduces`,
  `evidenced_by`, `supersedes`, …).

Promotion runs `draft → validated → reviewed → proven → trusted` and each level
needs records: a passing static record, a passing review record, a runtime
record bound to `run_id`/`build_id`/`commit`/`target` with resolvable evidence,
and finally two independent provenance sources. `not_run`, `blocked` and
`insufficient_evidence` never promote anything.
[`contracts/README.md`](contracts/README.md) explains the envelope/payload
split, the lifecycle, `revalidation_required` and the immutability rules.

A worked corpus of 12 envelope assets lives in `qa-data/envelope/` and is what
`qa assets validate-contracts` and the dashboard coverage panel read.

## Registry, workflows and harness

| Artifact | Purpose |
| --- | --- |
| [`registry/skills.json`](registry/skills.json) | Every bundle and sub-skill with version, category, status, license/source, permissions, dependencies, adapters and eval case ids. Checked against disk; regenerate with `node harness/sync-registry.mjs --write`. |
| [`workflows/requirement-to-qa-assets.yaml`](workflows/requirement-to-qa-assets.yaml) | Requirement Analyst → Scenario Designer → Test Designer → QA Critic → Governance. |
| [`workflows/change-to-test-execution.yaml`](workflows/change-to-test-execution.yaml) | Impact Analyst → Test Set Curator → Planner → Execution → Failure Analyst → Asset Evolution. |
| `harness/*.mjs` | Zero-dependency deterministic checks: contract lint, schema validation, registry/disk consistency, dependency resolution, traceability coverage, evidence binding, version independence, eval static checks. |

Every workflow stage declares its inputs, outputs, skills, a **deterministic
gate** and an explicit `on_fail.return_to` path (or `null` for the first stage).
The harness rejects a stage whose skills cannot produce its declared outputs, a
return path that points forward, and a workflow with no deterministic gate.

```bash
node harness/run-all.mjs              # all harness checks
node harness/lint-skills.mjs          # bundle/sub-skill contract lint
node harness/check-registry.mjs       # registry vs disk
node harness/check-traceability.mjs   # requirement → scenario → test case coverage
node harness/check-evidence.mjs       # evidence binding + promotion evidence
node harness/check-versions.mjs       # asset / schema / skill version independence
node harness/run-evals.mjs            # eval static checks
```

## Eval dataset and honest reporting

Every eval case has the same seven fields — `id`, `input`, `expected`,
`anti_patterns`, `checks`, `oracle`, `status` — and its `checks` are executable
static checks (`contract`, `frontmatter`, `json_schema`, `asset_envelope`,
`asset_id_prefix`, `provenance_binding`, `version_independence`,
`resource_links`, `forbidden_regex`, …).

There are 65 eval cases. What they do **not** do:

- no model or LLM judge is invoked, and `oracle_policy` is `static_only` everywhere;
- a check that cannot run reports `NOT_RUN`, an unknown check type reports `BLOCKED`, and a case is `PASS` only when every check passed;
- no external project's historical test results are presented as ours.

`qa validate`, `qa skills validate` and `qa skills eval` print three separate
lines — **static validation**, **eval static checks**, **runtime evidence
(NOT_RUN)** — precisely so a reader cannot mistake a green static run for a
verified runtime.

## Where the agent/skill/runtime/asset responsibilities sit

| Layer | Owns | Does not own |
| --- | --- | --- |
| **Agent** | Deciding which bundle to run, calling tools, asking the human, asking another agent | The skill contract, asset schemas, gate semantics |
| **Skill bundle / sub-skill** | Procedure, decision rules, input/output contract, validation rules, permissions, traceability policy | Executing tests, storing state, inventing evidence |
| **Tool / runtime** | Running test scripts, capturing evidence, evaluating gates | Deciding what to test, promoting assets |
| **QA asset** | What is known and how far it may be trusted (lifecycle, records, provenance, relationships) | Being the source of its own metadata |

Agents read the contract; the harness enforces it; the runtime produces evidence;
governance promotes assets. No layer is allowed to assert a state it cannot
show.

## Data model (`qa-data/`)

```
qa-data/
  config.json            project metadata + dashboard title/subtitle
  assets/<id>.json       QA assets (the flat record the CLI, plans and dashboard read)
  envelope/<id>.json     asset-contract envelopes (requirement → … → evidence corpus)
  test-sets/<id>.json    dynamic selectors + parameter defaults
  test-plans/<id>.json   targets + gates
  test-runs/<id>.json    execution results
  evidence/<id>.json     logs, screenshots, traces, reports
  snapshots/<id>.json    data digest + resolved sets/plans
```

One JSON file per record, named `<id>.json`. Enums and required fields live in `src/lib/schema.js`.

Two asset representations coexist on purpose: `assets/*.json` is the flat
record the existing CLI, selector DSL, plans and snapshots operate on (unchanged,
so nothing regressed), while `envelope/*.json` is the QA asset contract v1 record
with lifecycle, provenance, relationships and validation history. Envelopes are
validated by `qa assets validate-contracts` and the harness; the snapshot digest
continues to cover the five legacy collections.

### QA asset

```json
{
  "id": "asset-auth-mfa-challenge",
  "name": "MFA challenge flow",
  "description": "End-to-end MFA challenge UI flow with timeout regression coverage.",
  "asset_type": "ui-flow",
  "tags": ["auth", "mfa", "smoke", "security"],
  "lifecycle_status": "active",
  "maturity_level": "stable",
  "related_component": "auth-service",
  "risk_level": "critical",
  "owner": "identity-team",
  "provenance": {
    "source": "intent-mining",
    "reference": "JIRA-AUTH-221",
    "created_at": "2026-11-18T08:30:00.000Z",
    "created_by": "qa-intent-miner"
  },
  "requirements": ["AUTH-221", "SEC-032"],
  "created_at": "2026-11-18T08:30:00.000Z",
  "updated_at": "2026-12-18T15:00:00.000Z"
}
```

- `asset_type`: `unit`, `api`, `ui-flow`, `e2e`, `contract`, `security`, `data`, `performance`, `accessibility`
- `lifecycle_status`: `proposed`, `active`, `deprecated`, `archived`
- `maturity_level`: `experimental`, `developing`, `stable`, `hardened`
- `risk_level`: `low`, `medium`, `high`, `critical`
- `provenance.source`: `manual`, `intent-mining`, `impact-analysis`, `incident`, `migration`, `automation`
- `tags` is required and needs at least one entry.

### Dynamic test set

```json
{
  "id": "ts-component-regression",
  "name": "Component regression ({{component}})",
  "selector": {
    "all": [{ "related_component": "{{component}}" }, { "tags": ["regression"] }],
    "none": [{ "lifecycle_status": "archived" }]
  },
  "params": { "component": "checkout-web" },
  "tags": ["regression", "parameterized"]
}
```

### Test plan

```json
{
  "id": "plan-auth-release",
  "name": "Auth release gate",
  "risk_level": "high",
  "params": { "component": "auth-service" },
  "targets": [
    "ts-smoke",
    { "test_set": "ts-component-regression" },
    { "selector": { "all": [{ "provenance": { "source": "incident" } }] } }
  ],
  "gates": [
    { "type": "min_asset_count", "value": 6 },
    { "type": "require_risk_coverage", "value": ["critical", "high"] },
    { "type": "require_evidence", "value": true }
  ]
}
```

Targets accept a test-set id string, `{ "test_set": "<id>", "params": {...} }`, or `{ "selector": {...}, "params": {...} }`. Supported gates: `min_asset_count`, `max_asset_count`, `require_asset`, `require_risk_coverage`, `require_evidence`.

### Test run and evidence

```json
{
  "id": "run-2026-12-17-01",
  "plan_id": "plan-payments-canary",
  "status": "failed",
  "environment": "production-canary",
  "commit": "c9e0f10",
  "started_at": "2026-12-17T22:05:00.000Z",
  "finished_at": "2026-12-17T22:19:00.000Z",
  "results": [
    {
      "asset_id": "asset-payments-refund-ledger",
      "status": "failed",
      "duration_ms": 7400,
      "evidence": ["ev-2026-12-17-01-payments-refund-ledger-log"]
    }
  ]
}
```

```json
{
  "id": "ev-2026-12-17-01-payments-refund-ledger-log",
  "run_id": "run-2026-12-17-01",
  "asset_id": "asset-payments-refund-ledger",
  "kind": "log",
  "uri": "artifacts/run-2026-12-17-01/payments-refund-ledger/log.txt",
  "captured_at": "2026-12-17T22:06:00.000Z",
  "digest": "sha256:…",
  "summary": "Ledger mismatch: refund amount duplicated for partial refunds."
}
```

Run statuses: `passed`, `failed`, `running`, `blocked`, `cancelled`. Result statuses: `passed`, `failed`, `skipped`, `flaky`, `blocked`. Evidence kinds: `log`, `screenshot`, `trace`, `report`, `metric`, `video`, `artifact`.

## Dynamic test-set selector

A selector is an object with optional combinators `all`, `any`, `none` and criteria fields. Top-level criterion fields are shorthand for `all`.

| Field | Semantics |
| --- | --- |
| `tags` | Asset must contain **all** listed tags |
| `tags_any` | Asset must contain **at least one** listed tag |
| `asset_type`, `lifecycle_status`, `maturity_level`, `related_component`, `risk_level`, `owner`, `id` | Any-of match (string or array) |
| `provenance` | String/array matches `provenance.source`; object matches fields (`source`, `reference`, `created_at`, `created_by`) |

- `all`: every criterion must match. `any`: at least one must match. `none`: no criterion may match.
- Parameters: `{{name}}` or `{{name|default}}`. A string that is exactly one placeholder preserves the parameter's type (arrays allowed, e.g. `"tags": "{{requiredTags}}"`); inline placeholders require scalars.
- Precedence: `test_set.params < plan.params < target.params < CLI --param`.
- Results are always sorted by asset id; the selector digest is `sha256` over a canonicalized (key-sorted) normalized selector.

```bash
node bin/qa.js plans resolve plan-checkout-hotfix --param component=checkout-web --json
node bin/qa.js plans resolve plan-auth-release --json
node bin/qa.js plans resolve --all --strict --json
```

## Validation

`qa validate` checks:

1. **Schema** — required fields, enums, patterns, ISO date-times, duplicate ids, file-name consistency, unknown fields (warnings).
2. **Relationships** — runs → plans/test sets/assets, results → evidence (including run/asset ownership), evidence → runs/assets, plan targets → test sets, selector placeholders → params or supplying plans, run status vs result consistency.
3. **Dynamic resolution** — every test set and plan resolves (or is explicitly parameterized by a plan); unsatisfied gates are warnings.
4. **Snapshot reproducibility** — recomputes the dataset digest and resolved sets/plans; drift on the **latest** snapshot is an error, drift on historical snapshots is a warning.
5. **Skills** — frontmatter contract, directory-name match, one-level-deep resources, links from `SKILL.md`.
6. **Skill ecosystem** — `contracts/` schemas load and agree with `skill-contract.yaml`; every `bundle.yaml` / `skill.yaml` satisfies the contract schema; sub-skill packages are complete; eval cases declare the standard fields; `registry/skills.json` matches disk; workflows declare inputs, outputs, skills, deterministic gates and return paths; asset envelopes and payloads validate; the eval static checks run.

Exit code is `0` when there are no errors. JSON output (`--json`) includes `errors[]`, `warnings[]`, `checked` counts, snapshot summary, skills details, an `ecosystem` block and a `sections` block that keeps the verdicts apart:

```jsonc
"sections": {
  "qa_data":            { "status": "pass", "errors": 0, "warnings": 0 },
  "static_validation":  { "status": "pass", "detail": { "contracts": {...}, "skills": {...}, "registry": {...}, "workflows": {...}, "asset_contracts": {...}, "harness": { "status": "pass", "checks": [...] } } },
  "eval_static_checks": { "status": "pass", "cases": 65, "pass": 65, "fail": 0, "not_run": 0, "blocked": 0 },
  "runtime_evidence":   { "status": "NOT_RUN", "reason": "No runtime execution happens during static validation…" }
}
```

## Snapshots & reproducibility

- `computeDataDigest` hashes canonical JSON of `assets`, `testSets`, `testPlans`, `testRuns`, `evidence` (sorted by id, object keys sorted).
- A snapshot stores `data_digest`, `counts`, a compact asset index, `resolved_test_sets` and `resolved_plans`.
- Snapshot ids default to `snap-<first 12 hex of digest>`; `snapshot create` is idempotent for unchanged data and reuses existing snapshots.
- `qa snapshot verify` exits `1` on drift; `qa summary` and the dashboard report whether the latest snapshot is reproducible.
- Any data edit invalidates the latest snapshot until you run `qa snapshot create`.

## Dashboard & JSON API

```bash
node bin/qa.js serve                 # http://127.0.0.1:4317
node bin/qa.js serve --port 4400
node bin/qa.js serve --data-dir ./other/qa-data
```

The dashboard is plain static HTML/CSS/JS (no build step, no external assets) served with a strict CSP and `X-Content-Type-Options: nosniff`. It shows:

- KPI cards: assets, overall coverage, high-risk uncovered, latest run, open failures, dynamic sets/plans.
- **Skill registry**: bundle/sub-skill counts, versions, statuses, categories, outputs, permissions, dependencies and eval counts.
- **Contract health**: asset contract version, payload schema count, envelope lifecycle distribution, validation-record result distribution, contract errors.
- **Eval coverage**: PASS / FAIL / NOT_RUN / BLOCKED distribution, non-passing cases and the runtime-evidence state (`NOT_RUN` until a real run binds evidence).
- **Workflow stages and gates**: each stage's actor, skills, outputs, gate type and return path.
- **Traceability coverage**: requirements covered, scenarios, test cases, scripts, evidence, per-requirement coverage and orphan assets.
- **License & source boundary**: project license, skill source, upstream copy count and the note recorded in the registry.
- **Risk & exposure**: risk distribution bars and uncovered critical/high assets with latest status and run.
- **Coverage**: coverage ring (passing latest result / non-archived assets), executed %, pass rate of executed, per-component bars, lifecycle chips.
- **Run status**: latest run breakdown, status distribution, recent runs.
- **Dynamic test sets**: selector description (after parameter substitution), params, resolved asset chips, errors.
- **Test plans**: targets, resolved union, per-gate pass/fail, errors.
- **Recent failures**: failure table with risk, component, run, evidence count and open vs resolved-since state.
- **Validation** and **Snapshots** panels, plus a filterable **QA assets** table (search, type, lifecycle, risk).
- Auto-refresh every 20 seconds when visible; light/dark theme toggle persisted in `localStorage`.

JSON API (read-only, `GET`/`HEAD` only, data reloaded per request):

| Endpoint | Returns |
| --- | --- |
| `GET /api/health` | service version, data dir existence |
| `GET /api/summary` | full summary (same shape as `qa summary --json`) + `generated_at` |
| `GET /api/assets` | filtered asset list (`type`, `asset_type`, `tag`, `tags`, `lifecycle`, `status`, `risk`, `maturity`, `component`, `q`), each with `latest_result` |
| `GET /api/assets/:id` | one asset + `latest_result` |
| `GET /api/test-sets` / `:id` | test sets with `selector_description` + `resolution` |
| `GET /api/test-sets/:id/resolve?param=value` | resolve with query params (JSON-ish values) |
| `GET /api/plans` / `:id` | plans with `resolution` (targets, gates, errors) |
| `GET /api/plans/:id/resolve?param=value` | resolve plan with query params |
| `GET /api/runs` / `:id`, `/api/evidence` / `:id` | run and evidence records |
| `GET /api/snapshots` | snapshots with `reproducible` and issue codes |
| `GET /api/validate` | full validation report including the ecosystem sections (static validation, eval static checks, runtime evidence) |
| `GET /api/ecosystem` | everything the ecosystem panels need: registry view, contract health, eval distribution, workflows, traceability, license boundary, health sections |
| `GET /api/skills` | registry view: counts, bundles with sub-skills, permissions, dependencies, adapters, eval ids, license boundary |
| `GET /api/contracts` | contract version, payload schemas, envelope counts by lifecycle, validation-record results, contract errors, traceability |
| `GET /api/evals` | eval summary, per-case verdicts with checks, unsupported check types, runtime-evidence state |
| `GET /api/workflows` | workflow stages with inputs, outputs, skills, gates and return paths |
| `GET /api/traceability` | requirement coverage rows, totals and orphan assets |

Unknown API routes return `404` JSON; unsupported methods return `405`; missing data dir returns `503` (`/api/health` still returns `200`).

## Starter dataset (what the dashboard shows)

| Metric | Value |
| --- | --- |
| Assets | 16 (13 active, 2 proposed, 1 deprecated) — risk: 3 critical, 5 high, 5 medium, 3 low |
| Dynamic test sets | 5 (`ts-smoke` 4, `ts-component-regression` 2, `ts-high-risk-production` 6, `ts-incident-regressions` 3, `ts-dynamic-tagged` 2) |
| Plans | 4, all gates satisfied (`plan-auth-release` 8, `plan-checkout-hotfix` 4, `plan-payments-canary` 3, `plan-full-regression` 10) |
| Runs | 5 (2 passed, 2 failed, 1 running) |
| Evidence | 20 records across 17 results |
| Coverage | 50% overall (8/16), 62.5% executed, 80% pass rate of executed |
| High-risk uncovered | 2 (`asset-payments-refund-ledger` failed, `asset-payments-webhook-retry` flaky) |
| Failures | 3 total, 2 open (1 resolved since) |
| Snapshot | 1 reproducible snapshot |

## Project layout

```
agentic-qa-skills/
  bin/qa.js                 CLI entrypoint
  src/
    cli.js                  argument parsing, command dispatch, help
    index.js                programmatic API exports
    commands/               init, validate, summary, assets, plans, snapshot, serve, skills, workflow
    lib/
      store.js              load qa-data collections + load errors
      schema.js             enums, allowed fields, ID/digest patterns
      selector.js           selector DSL: normalize, params, match, resolve, describe
      resolve.js            test-set / plan resolution, parameter precedence, gates
      snapshot.js           data digest, snapshot build/verify/create
      validate.js           schema + relationship + selector + snapshot + skills checks
      summary.js            pure summary computation (no timestamps)
      skills.js             SKILL.md frontmatter parser + legacy per-directory validator
      yaml.js               zero-dependency YAML subset parser + writer
      json-schema.js        zero-dependency JSON Schema (2020-12 subset) validator
      ecosystem.js          contract loading, asset contract checks, path resolution
      skill-bundles.js      bundle/sub-skill tree, contract lint, registry build/compare
      workflows.js          workflow stage/gate/return-path validation
      asset-contracts.js    envelope corpus, lifecycle/evidence chain, traceability, coverage
      evals.js              eval case loader + deterministic check runner
      ecosystem-report.js   one report feeding the CLI, harness and dashboard
      dashboard-server.js   http server: static dashboard + JSON API
      assets-query.js       shared asset filtering for CLI and API
      params.js             CLI/query parameter parsing
      starter-data.js       deterministic starter dataset
      fixtures.js           materialize starter data (tests/demos)
      format.js, util.js, errors.js, package-info.js
  contracts/                skill contract, asset envelope, relationships, payload schemas
  registry/skills.json      bundle/sub-skill registry (version, category, permissions, deps, adapters)
  workflows/                requirement-to-qa-assets, change-to-test-execution
  harness/                  deterministic checks (lint, contracts, registry, deps, traceability, evidence, versions, evals)
  skills/                   9 bundles / 28 sub-skills, each a full package
  dashboard/                index.html, styles.css, app.js (no dependencies)
  qa-data/                  sample dataset (generated via `qa init`) + envelope/ asset-contract corpus
  test/                     node:test suites (qa-data, ecosystem contracts, registry, workflows, evals, traceability, permissions, dashboard render, CLI)
  research/                 read-only reference snapshots + the analysis report (not shipped code)
  .github/workflows/ci.yml  GitHub Actions CI (Node 20/22/24)
```

More design details and tradeoffs: [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Development

```bash
npm test                  # node --test test/ (no dependencies to install)
npm run validate          # node bin/qa.js validate
npm run skills:validate   # node bin/qa.js skills validate
npm run skills:eval       # node bin/qa.js skills eval --all
npm run workflow:validate # node bin/qa.js workflow validate
npm run contracts:validate# node bin/qa.js assets validate-contracts
npm run harness           # node harness/run-all.mjs
npm run registry:sync     # node harness/sync-registry.mjs --write
npm run snapshot          # node bin/qa.js snapshot create
npm run dashboard         # node bin/qa.js serve
npm run check             # validate + skills validate + workflow validate + test
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for contribution guidelines and [`ARCHITECTURE.md`](ARCHITECTURE.md) for internals.

## Research, sources and license boundary

`research/` contains the study that informed this design: `REFERENCE_ANALYSIS.md`,
per-repository reports and read-only snapshots of six public QA skill
repositories (kept locally for traceability, not shipped or executed — note that
`npm test` is scoped to `test/` so those snapshots are never run). The full
source snapshots under `research/sources/` and tarballs under
`research/raw/tarballs/` are ignored by Git and excluded from `package.json#files`;
reports, `manifest.json` and API metadata stay trackable. See
[`research/README.md`](research/README.md).

- Every bundle, sub-skill, contract, harness check and eval case here is
  **original work** (`source: original`, `license: MIT`). The reference
  repositories were read for structural ideas (stage gates, oracle gates,
  layered eval reporting, traceability), not copied.
- No content from a **PolyForm Noncommercial** repository was reproduced, in any
  form — no prompts, `SKILL.md` text, templates, scripts or eval cases.
- No external project's historical test results, eval scores or CI evidence are
  presented as this project's verification. The only numbers claimed here come
  from commands you can re-run (`qa validate`, `qa skills eval --all`,
  `node harness/run-all.mjs`, `npm test`).
- Third-party tools named in reference material (Playwright, Cypress, Jira,
  Grafana, …) carry their own licenses and trademarks and are not bundled here.

`registry/skills.json` records this boundary in its `license_boundary` block, the
harness fails if the block is missing, and the dashboard renders it.

## Publishing to GitHub (maintainer checklist)

The repository is ready to publish; only account-level steps remain:

1. **Create the GitHub repository** (empty, no README/license) named e.g. `agentic-qa-skills`.
2. **Initialize git and push**:
   ```bash
   git init -b main
   git add .
   git commit -m "feat: agentic QA skills suite (CLI, skills, data model, dashboard)"
   git remote add origin git@github.com:<your-org>/agentic-qa-skills.git
   git push -u origin main
   ```
3. **Enable GitHub Actions** (CI runs `qa validate`, `npm test`, and a dashboard API smoke test on Node 20/22/24).
4. **Optional**: set repository description/topics (`qa`, `testing`, `agent-skills`, `dashboard`), add branch protection requiring the `test` check, and create a `v0.1.0` tag/release.
5. **Optional npm publish**: the package is dependency-free and exposes the `qa` bin; add `repository`/`homepage` fields to `package.json`, then `npm publish --access public` (verify the name is available first).
6. Add a `SECURITY.md` / `CODE_OF_CONDUCT.md` if required by your organization.

## License

MIT — see [`LICENSE`](LICENSE).
