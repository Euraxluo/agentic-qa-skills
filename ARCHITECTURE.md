# Architecture

`agentic-qa-skills` is a zero-dependency Node.js 20+ toolkit. Everything is built from Node built-ins (`fs`, `path`, `crypto`, `http`, `url`, `node:test`). This document explains the layers, the determinism guarantees, and the tradeoffs behind them.

## 1. Goals and non-goals

**Goals**

- Be a **QA tool first**: the CLI, the dashboard and the JSON API are organised around QA objects — requirements & rules, scenarios, test cases, test sets, test plans, test runs, failures & defects, evidence, risk & coverage, release gate.
- Keep the internal implementation (skill bundles, sub-skills, contracts, harness, eval dataset) available for developers and governance, but out of the default user path and out of the release gate.
- Keep skills reviewable and *executable as contracts*: every bundle and sub-skill ships `skill.yaml` validated by a JSON Schema, not just Markdown.
- Give QA assets a contract with lifecycle, provenance, relationships, records and independent version triplet, so "promoted" and "proven" mean something checkable.
- Make decisions deterministic: same data + same selector + same params → same asset set, same digest, same snapshot; same repo → same contract, registry, workflow and eval verdicts.
- Report verification honestly: static validation, eval static checks and missing runtime evidence are separate verdicts.
- Ship a local bilingual (zh default, en toggle) dashboard that works offline with no build step.

**Non-goals**

- Executing tests (runs/evidence are recorded; execution belongs to your CI/test framework).
- Running models or LLM judges. `oracle_policy: static_only` is the only supported oracle here.
- Multi-user server, authentication, or persistent storage (the dashboard is read-only and local).
- Being a general-purpose rules engine: the selector DSL intentionally supports a small fixed set of fields.
- Copying other people's skills: `research/` is read-only reference material.

## 2. Layers

```
┌─────────────────────────────────────────────────────────────────────┐
│ Interfaces — QA surface                                             │
│  src/cli.js → src/commands/domain.js (overview, risk, gate,         │
│      requirements, scenarios, cases, sets, runs, failures, evidence) │
│            → commands/{init,validate,summary,assets,plans,          │
│                        snapshot,serve}.js                          │
│  dashboard/{index.html,styles.css,app.js} — 11 QA views + collapsed  │
│      "system / developer" area, zh/en catalogs                      │
│  dashboard-server.js /api/{overview,requirements,scenarios,cases,   │
│      sets,plans,runs,failures,evidence,risk,gate,…}                 │
├─────────────────────────────────────────────────────────────────────┤
│ Interfaces — internal / developer surface                           │
│  commands/{skills,workflow}.js   /api/internal/{skills,ecosystem,…} │
│  harness/*.mjs (deterministic CLI)  src/index.js (programmatic API) │
├─────────────────────────────────────────────────────────────────────┤
│ Application services                                                │
│  qa-domain.js (QA object projections, filters, risk + gate reports) │
│  validate.js (qa-data validator)   summary.js (pure metrics)        │
│  snapshot.js (digest/reproducibility)                               │
│  ecosystem-report.js (one ecosystem report for CLI/harness/dashboard)│
│  skill-bundles.js (tree + contract lint + registry build/compare)   │
│  workflows.js (stage/gate/return-path validation)                   │
│  asset-contracts.js (envelope corpus, lifecycle, traceability)      │
│  evals.js (eval case loader + static check runner)                  │
│  assets-query.js (shared filters)   params.js (param parsing)       │
├─────────────────────────────────────────────────────────────────────┤
│ Domain logic                                                        │
│  selector.js  — DSL normalization, {{param}} substitution, matching │
│  resolve.js   — test-set & plan resolution, parameter precedence,   │
│                 gates                                               │
│  yaml.js      — zero-dep YAML subset parser/writer                  │
│  json-schema.js — zero-dep JSON Schema (2020-12 subset) validator   │
│  skills.js    — SKILL.md frontmatter parser + legacy dir validator  │
├─────────────────────────────────────────────────────────────────────┤
│ Data access / model                                                 │
│  store.js (directory → collections, collects load errors)           │
│  ecosystem.js (contract loading, paths, asset contract checks)      │
│  schema.js (enums, allowed fields, patterns)                        │
│  starter-data.js / fixtures.js (deterministic sample data)          │
│  util.js (canonical JSON, hashing, table formatting, date checks)    │
└─────────────────────────────────────────────────────────────────────┘
```

Dependency direction is strictly downward: commands and the HTTP server depend on services and domain; `selector.js` depends only on `errors.js`/`util.js`; `summary.js` depends on `validate.js` and `resolve.js` (never the reverse); `qa-domain.js` depends on `store.js`, `summary.js`, `validate.js` and `asset-contracts.js` (so a QA question never requires the skill ecosystem); `ecosystem-report.js` composes the internal services and is the only place the internal CLI commands, the harness and the `/api/internal/*` routes get their data from.

### 2.1 User layer vs internal layer

The split is enforced, not just documented:

| | User layer | Internal layer |
| --- | --- | --- |
| CLI | `qa overview`, `qa risk report`, `qa gate check`, `qa requirements|scenarios|cases list`, `qa sets|plans|runs|failures|evidence list`, `qa validate`, `qa serve` | `qa skills *`, `qa workflow *` (only in the "Developer / internal" help section) |
| HTTP | `/api/overview`, `/api/requirements`, `/api/scenarios`, `/api/cases`, `/api/sets`, `/api/plans`, `/api/runs`, `/api/failures`, `/api/evidence`, `/api/evidence-assets`, `/api/risk`, `/api/gate`, `/api/validate`, `/api/snapshots`, `/api/assets` | `/api/internal/skills`, `/api/internal/ecosystem`, `/api/internal/contracts`, `/api/internal/evals`, `/api/internal/workflows`, `/api/internal/traceability` (plus the legacy `/api/skills`, `/api/ecosystem`, … aliases) |
| Dashboard | 11 QA views, KPI cards, filters | collapsed `<details>` in the "system / developer" view, fetched only when expanded |
| Release gate | part of it | deliberately excluded — a green gate means "the QA assets, runs and evidence support a release", not "the tooling lints" |

`qa-domain.js` is the single place that turns `qa-data` into user-facing QA objects:

- `loadDomainCorpus(dataDir)` reads `qa-data/envelope` and builds a directed edge index over `relationships` **and** `relationship_refs`, so traceability never depends on which side declared the link.
- `listDomainRequirements/Scenarios/Cases/Defects/EvidenceAssets` project the corpus into flat, filterable rows (`kind`, `lifecycle`, `tag`, `component`, `q`, `gap`, `covered`). Requirements walk `requirement → business_rule → scenario → test_case`, mirroring `evaluateTraceability` in `asset-contracts.js`.
- `computeRiskReport` combines the pure `summary.js` metrics with requirement traceability into one risk & coverage document.
- `computeGateReport` produces seven independent checks (`qa-data-valid`, `qa-asset-contracts`, `snapshot-reproducible`, `no-open-failures`, `high-risk-covered`, `plan-gates-satisfied`, `requirement-traceability`), each `pass` / `fail` / `skipped`. `skipped` never blocks; any `fail` blocks; `--strict` turns "blocked" into exit code 1.
- `domainFiltersFromSearchParams` maps HTTP query parameters to the same filter shape the CLI flags produce, so `qa cases list --kind test_case` and `/api/cases?kind=test_case` cannot drift.

### Why bundles plus sub-skills

A single `SKILL.md` per role hides three different things: the role's intent, the capabilities it uses, and the checks that accept its output. Splitting them gives:

- **one contract per capability** — a sub-skill's inputs, outputs, permissions, dependencies, validation rules and eval cases are explicit and separately testable;
- **composition instead of duplication** — the same `test-case-generation` sub-skill serves the design workflow and the failure workflow;
- **permission boundaries** — propose vs write vs promote is declared per sub-skill and checked as a subset of the bundle grant (evidence writes are allowed for skills that produce evidence); only `qa-asset-governance` can promote;
- **registry and workflows that can be verified** — `registry/skills.json` is generated from disk and compared field by field, and a workflow stage that names a nonexistent skill or cannot produce its declared outputs fails validation.

### Skill contract vs asset contract

They are different documents about different things and deliberately do not overlap:

| | Skill contract | Asset contract |
| --- | --- | --- |
| File | `contracts/skill-contract.schema.json` + `skill-contract.yaml` | `contracts/asset-envelope.schema.json` + `contracts/payloads/*` |
| Describes | what a capability may read, write, promote, and how it is validated | what a piece of QA knowledge *is* and how far it may be trusted |
| Lives in | `skills/**/skill.yaml`, `bundle.yaml` | `qa-data/envelope/*.json` |
| Version | `identity.version` (skill version) | `schema_version` (contract) + `version` (content) + `generation.skill_version` |
| Enforced by | `harness/lint-skills.mjs`, `qa skills validate` | `harness/validate-contracts.mjs`, `qa assets validate-contracts` |

A skill *produces* assets; it never *is* an asset. Traceability is the bridge: an asset records the `generation.skill_id` / `skill_version` that produced it, and its relationships point at the requirement, scenario, test case or evidence it came from.

## 3. Data store

`loadStore(dataDir)` reads:

- `config.json` (optional; parse errors are captured in `loadErrors`)
- `assets/*.json`, `test-sets/*.json`, `test-plans/*.json`, `test-runs/*.json`, `evidence/*.json`, `snapshots/*.json`

Behavior:

- Files are read in sorted order; records are sorted by `id` with `localeCompare`.
- Malformed JSON or non-object roots do **not** throw: they are recorded in `store.loadErrors` so `qa validate` can report every problem in one run.
- `store.files[collection]` keeps `{ file, record }` pairs, which validators use for precise error paths (`assets/x.json.risk_level`) and file-name checks.

One record per file makes diffs small and reviewable and avoids merge conflicts on a shared array. The tradeoff is more files; directory listing cost is negligible for thousands of records.

## 4. Selector DSL and determinism

`selector.js` is the heart of dynamic test sets.

- **Normalization** — `normalizeSelector` turns any accepted shape into `{ all: [], any: [], none: [] }`; top-level criterion fields become `all` entries. Unknown keys/fields and empty criteria throw `SelectorError` with a stable `code` (`unknown-field`, `invalid-criterion`, …).
- **Parameter substitution** — `substituteParams` replaces `{{name}}` / `{{name|default}}`. If the whole string is one placeholder, the parameter's native type is kept (so arrays work for `tags`). Inline placeholders only accept scalars. Missing parameters throw `missing-param`.
- **Matching** — each criterion is matched independently; `all` requires every criterion, `any` at least one, `none` rejects on any match. `tags` is "all listed tags", `tags_any` is "at least one", other list fields are any-of, and `provenance` supports source strings or a field-by-field object.
- **Determinism** — matched assets are sorted by `id`; the selector digest is `sha256` of `canonicalStringify(normalizedSelector)` where object keys are recursively sorted. Key order and asset input order never affect output.

`resolve.js` layers resolution on top:

- `resolveTestSet(testSet, assets, overrides)` merges `testSet.params` with overrides and resolves.
- `resolvePlan(plan, store, { params })` resolves each target with precedence `test_set.params < plan.params < target.params < CLI params`, catches target errors into `errors[]` (so partial results remain inspectable), unions asset ids (`sortedUnique`), and evaluates gates.
- Gates are pure functions of the resolved assets + store: `min_asset_count`, `max_asset_count`, `require_asset`, `require_risk_coverage`, `require_evidence`. Unknown types fail with a descriptive detail.
- `ok = errors.length === 0 && gates.every(passed)`.

Design tradeoff: target errors do not abort plan resolution. A broken target yields `count: 0` and an entry in `errors`, which makes `plans resolve` and the dashboard useful for debugging. `qa plans resolve` exits `1` when any target error occurred; `--strict` also fails on unsatisfied gates.

## 5. Snapshot reproducibility

- `computeDataDigest(store)` canonicalizes and hashes the five dataset collections (`assets`, `testSets`, `testPlans`, `testRuns`, `evidence`). `config.json` is project metadata and excluded.
- `buildSnapshot` stores the digest, counts, a compact asset index (classification fields + sorted tags), `resolved_test_sets` (ids/count/selector digest/error) and `resolved_plans` (ids/count/ok/gate pass flags/errors).
- Snapshot id defaults to `snap-<12 hex of digest>`. `createSnapshot` is idempotent: if the file exists with the same digest it is returned untouched (`written: false`); otherwise it writes a new snapshot with a timestamp that is monotonic relative to existing snapshots (so ordering stays correct even if the machine clock lags behind sample timestamps).
- `verifySnapshot` recomputes digest, resolved sets and plans, and the asset index, reporting issue codes: `snapshot-digest-mismatch`, `snapshot-test-set-drift`, `snapshot-plan-drift`, `snapshot-asset-drift`.

Validation semantics: drift on the **latest** snapshot is an error (the current dataset is not covered by a reproducible snapshot); drift on older snapshots is a warning (`snapshot-historical-drift`) because keeping history is useful. `qa snapshot verify --all` intentionally fails if any snapshot drifts.

## 6. Validation

`validateStore(store, options)` accumulates `{ code, path, message }` errors/warnings rather than throwing. Sections:

1. **Config** — `schema_version`, required `project`, optional `dashboard` fields.
2. **Schema per entity** — required fields, enums, patterns (`ID_PATTERN`, `DIGEST_PATTERN`), ISO date-times with timezone, non-empty arrays, duplicate ids, file-name consistency. Unknown fields and duplicates are warnings; structural problems are errors.
3. **Relationships** — runs → plans/test sets/assets; results → evidence (must exist and belong to the same run/asset); evidence → runs/assets (warns if the run has no such result); plan target test sets; selector placeholders declared in params or supplied by a plan.
4. **Resolution** — every test set resolves on its own params, or is flagged as a deferred parameterized set (`test-set-deferred-param`) if a plan supplies the missing param; plans are resolved and target errors are errors while unsatisfied gates are warnings (`plan-gate-unsatisfied`).
5. **Run consistency** — `passed` runs cannot contain failed/flaky/blocked results (error); `failed` runs without any failing result warn; `finished_at` must not precede `started_at`.
6. **Snapshots** — schema + `verifySnapshot` (see above).
7. **Skills (optional)** — `validateSkillsDirectory` parses frontmatter with a dependency-free YAML subset (`key: value`, inline arrays, block lists), checks required fields, name/dir equality, semver version, one-level resource dirs and that every resource file is linked from `SKILL.md`.
8. **Skill ecosystem (optional, added by the `qa validate` command)** — `buildEcosystemReport()` validates contracts, bundles/sub-skills, registry, workflows, asset envelopes and eval static checks, and returns them as separate `sections` (static validation / eval static checks / runtime evidence). `qa validate` merges the findings with the qa-data findings (deduplicated by code+path+message) so one command is the whole gate.

`summary.computeSummary` calls `validateStore(store)` (without skills) so the dashboard always reflects validation status without a second data pass.

### Lifecycle and evidence rules

`asset-contracts.js` evaluates the promotion chain per asset (`evaluateLifecycle`), returning which levels the records actually support. It then reports `lifecycle-unsupported` for any asset claiming more than that, `runtime-record-unbound` for a runtime record without `run_id`/`build_id`/`commit`/`target`, `evidence-binding-mismatch` when an evidence asset's binding contradicts the record citing it, and `revalidation-required-promoted` when a stale asset claims `proven`/`trusted`. Only `result: pass` counts; `not_run`, `blocked` and `insufficient_evidence` never promote anything.

Coverage is derived, not declared (`evaluateTraceability`): a requirement is covered only when a test case is reachable through `derived_from` (directly, or via the business rule the requirement produced) and a `covers`/`verifies` edge. Gaps are classified `no-scenario` or `no-case`, and assets with no upstream edge are reported as orphans.

## 7. Summary computation

`summary.js` is a pure function of the store (no timestamps or randomness — `generated_at` is added only by the HTTP API). Definitions:

- **Latest result per asset**: runs sorted by `started_at` then `id`; last result wins per `asset_id`. A `running` run can therefore provide the latest partial result.
- **Tracked assets**: `lifecycle_status !== 'archived'`.
- **Coverage**: `overall = passing / tracked`, `executed = executed / tracked`, `pass_rate = passing / executed`. An asset counts as passing only if its latest result status is `passed`; `flaky`, `failed`, `blocked`, `skipped` are not.
- **High-risk uncovered**: tracked assets with `risk_level` in `critical`/`high` whose latest result is not `passed`, sorted by severity then id.
- **Failures**: every `failed`/`flaky`/`blocked` result, newest run first. `open` counts results that are still the asset's latest; others are "resolved since".
- **Runs**: status distribution; pass rate over completed runs (`passed / (passed+failed+blocked+cancelled)`); latest and recent runs include per-status result counts.
- **Test sets / plans**: per-item resolution captures either results or `error` strings, so one broken definition never breaks the dashboard.

## 8. HTTP server and dashboard

`dashboard-server.js` uses `node:http` directly:

- Routing is manual: `/api/*` JSON handlers; everything else is a static file from `dashboard/`.
- Each API request calls `loadStore(dataDir)` fresh, so editing `qa-data` and refreshing shows changes without restarting. State is tiny, so this is cheaper than cache invalidation.
- Static files: percent-decode, reject null bytes, normalize with `path.posix`, resolve against the dashboard root and verify containment (`..` returns 403, missing returns 404). No directory listing.
- Headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`; HTML gets a CSP (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`). `'unsafe-inline'` for styles is needed because chart widths and the coverage ring are set through inline style properties.
- Only `GET`/`HEAD` are allowed (`405` otherwise). Unknown API routes return JSON `404`. Missing data dir returns `503` for data endpoints while `/api/health` reports `data_dir_exists: false`.
- `startServer` supports port `0` (tests), resolves the actual port, and `close()` also calls `closeAllConnections()` so Node's fetch keep-alive sockets do not stall shutdown.

The browser client (`dashboard/app.js`) is a dependency-free ES module:

- One `loadAll()` fetches the QA domain payloads in parallel: `/api/overview`, `/api/requirements`, `/api/scenarios`, `/api/cases`, `/api/sets`, `/api/plans`, `/api/runs`, `/api/failures`, `/api/evidence`, `/api/evidence-assets`, `/api/risk`, `/api/gate`, `/api/validate`, `/api/snapshots`, `/api/assets`. Nothing from `/api/internal/*` or `/api/skills` is requested until the developer area is opened, so the default home genuinely carries no skill data.
- Rendering functions are pure-ish (`renderKpis`, `renderValidation`, `renderSnapshots`, `renderAssets`, `renderRequirements`, `renderScenarios`, `renderCases`, `renderSets`, `renderPlans`, `renderRuns`, `renderFailures`, `renderDefects`, `renderEvidence`, `renderRisk`, `renderCoverage`, `renderGate`, `renderRegistry`, `renderContracts`, `renderEvals`, `renderWorkflows`, `renderTraceability`, `renderLicense`) and rebuild panel contents on each load. All rendering uses DOM APIs (`textContent`, `createElement`) — no `innerHTML`, so data is never interpreted as HTML.
- **Navigation** is eleven `<div class="view">` panels in one page, switched with `hidden` and a hash link (`#overview`, `#requirements`, …). Views render once per load instead of per navigation, so switching tabs never refetches.
- **Internal area** is a `<details id="internal-panel">` inside the last view. It is collapsed by default and only loads its five `/api/internal/*` payloads on the `toggle` event.
- **i18n** is a flat message catalog (`MESSAGES.zh` default, `MESSAGES.en`) plus a `VALUE_LABELS` dictionary for enum-ish values (statuses, lifecycles, kinds, risks). `t(key, vars)` interpolates `{name}`; `valueLabel(value)` localizes an enum and falls back to a prettified label. Static text in `index.html` carries `data-i18n*` keys and is re-applied from the element map, so no DOM query is needed. `applyLanguage()` persists the choice in `localStorage` (`qa-dashboard-lang`), updates `document.documentElement.lang`, then re-renders from the data already in memory — no refetch, no reload. A test compares the zh and en key sets (and their placeholders) so a missing translation cannot ship.
- Charts are CSS-only: horizontal bars (width %) and a conic-gradient ring driven by a CSS variable; no chart library.
- Asset filtering is client-side over the loaded inventory (search, type, lifecycle, risk), keeping interactions instant; the server also supports the same filters for API consumers.
- Theme: `data-theme` on `<html>`, initialized from `localStorage` or `prefers-color-scheme`; `color-scheme` keeps native controls consistent. Auto-refresh runs every 20s only while the tab is visible and can be toggled off.
- `window.qaDashboard` exposes `{ state, messages, applyLanguage, showSection, loadAll, loadInternal }` as a diagnostics hook for the console and the tests.

## 9. CLI design

`src/cli.js` implements a small deterministic parser:

- Flags in `BOOLEAN_FLAGS` never consume the next token; all other flags do (or throw `missing-flag-value`). Repeated flags become arrays (used by `--tag`, `--param`, etc.). Boolean flags include `--json`, `--all`, `--strict`, `--force`, `--quiet`, `--gap` and `--open`.
- `--param key=value` values are parsed as JSON-ish literals via `params.js`; the same parser handles API query strings so CLI and HTTP behave identically.
- Commands are thin: they load the store, call lib functions, format output (human tables or `--json`), and translate results to exit codes (`validate`/`snapshot verify`/`plans resolve` return `1` on failures).
- **Command grouping is user-facing**: `HELP_TEXT` lists the QA domain commands first (overview, risk, gate, requirements, scenarios, cases, sets, plans, runs, failures, evidence, then init/validate/assets/snapshot/serve) and puts `skills *` / `workflow *` behind a "Developer / internal (not required for QA work)" heading. `qa summary` and `qa dashboard` remain aliases of `qa overview` for compatibility.
- `qa gate check` reports without failing the shell by default (`plans resolve` follows the same convention): the verdict is data, and `--strict` is what turns a blocked gate into exit code 1 for CI.
- Color is applied only when stdout is a TTY and `NO_COLOR` is unset, so piped/CI output is stable text.
- Errors are `QaError` with `code` and optional `hint`; `bin/qa.js` prints a one-line message and sets exit code `1` (stack only with `QA_DEBUG`).

## 10. Testing strategy

Tests use `node:test` and `node:assert/strict`, with temp directories under `os.tmpdir()`. Shared test scaffolding lives in `test/support/fake-dom.js` (`node --test test/` only picks up `*.test.js`, so the helper is never run as a test):

- `selector.test.js` — DSL semantics, param typing, determinism, invalid input.
- `resolve.test.js` — test-set/plan resolution, precedence, target error isolation, all gate types.
- `validate.test.js` — clean starter data, schema/relationship errors with paths, snapshot drift + recovery, deferred params, gate warnings.
- `summary.test.js` — all metrics against the fixture dataset, plus determinism.
- `cli.test.js` — spawns `bin/qa.js` for init/validate/summary/assets/plans/snapshot, exit codes and error messages.
- `cli-domain.test.js` — the QA command surface: help ordering (no skill command before the developer section), `overview`/`dashboard`, requirements/scenarios/cases with filters, sets (list + resolve), runs, failures (with defects), evidence, `risk report`, `gate check` (+ `--strict`), graceful degradation without an envelope corpus, and clean failures without `qa-data`.
- `server.test.js` — real HTTP server on port 0; static UI, every API resource (domain + internal), filters, param overrides, 404/405, missing data dir, traversal attempt.
- `skills.test.js` — repo bundle packages pass the legacy directory validator; frontmatter parser; broken fixtures produce the expected error codes.
- `repo.test.js` — repository `qa-data` + skills validate with zero warnings, snapshot is reproducible, required repo files exist.
- `ecosystem-contracts.test.js` — contract schemas load, the YAML contract reference agrees with the JSON Schema, payload schemas reject bad values, the envelope corpus validates, unsupported lifecycle claims and unbound evidence are rejected.
- `skill-registry.test.js` — skill tree validates, registry matches disk, drift is detected in both directions, incomplete packages and unlinked resources are errors.
- `workflows.test.js` — shipped workflows validate; forward return paths, unresolved skills, unproduced outputs and missing deterministic gates are errors.
- `evals.test.js` — eval case fields, static-only oracle, `summariseCase` never rounds NOT_RUN/BLOCKED up to PASS, bad examples fail their case, live-eval claims are caught.
- `traceability.test.js` — requirement → scenario → test case coverage, gap classes, orphan detection, relationship integrity, lifecycle evidence chain.
- `permissions.test.js` — permission scope invariants, only governance promotes, scope violations are rejected by the contract lint.
- `cli-ecosystem.test.js` — `qa skills *`, `qa workflow *`, `qa assets validate-contracts` and `qa validate` end to end, including exit codes.
- `dashboard-render.test.js` — renders `dashboard/app.js` against the live server with the fake DOM: every QA panel shows its data, the KPI grid has no skill card, no `/api/internal/*` request happens on the default home, and the collapsed developer area only renders after it is expanded.
- `dashboard-i18n.test.js` — zh is the default (`<html lang="zh-CN">`, Chinese title/nav/KPI/panels), the language button swaps every visible text to English without refetching, the choice is persisted and restored, and the zh/en catalogs declare identical keys and placeholders.

Fixture data comes from `materializeStarterData` (`src/lib/fixtures.js`) so tests and the sample project share one deterministic dataset. Expected values (16 assets, coverage 50%, 2 uncovered, etc.) double as regression tests for the metric definitions. Ecosystem tests copy `skills/`, `contracts/`, `registry/`, `workflows/` and `qa-data/` into a temp directory and mutate a single field, so every rule is tested on the real corpus rather than a synthetic stub. Domain tests copy `qa-data/envelope` next to the starter dataset, because the starter scaffold only covers the execution collections.

`npm test` runs `node --test test/` — deliberately scoped, because `research/sources/` contains third-party snapshots whose own test files must not run here.

## 11. Deterministic harness and eval runner

`harness/*.mjs` are thin, zero-dependency entrypoints over `src/lib/ecosystem-report.js`; each one owns one concern and prints a report, exiting `1` on errors:

| Script | Concern |
| --- | --- |
| `lint-skills.mjs` | bundle/sub-skill contract, package layout, resource links, eval fields |
| `validate-contracts.mjs` | contract schemas, contract-reference drift, envelope + payload validation |
| `check-registry.mjs` | registry ↔ disk consistency (version, category, permissions, deps, adapters, eval ids, counts) |
| `check-dependencies.mjs` | dependency and workflow-skill resolution |
| `check-traceability.mjs` | id prefixes, relationship targets/refs, coverage gaps and orphans |
| `check-evidence.mjs` | runtime binding, promotion chain, non-pass semantics, `revalidation_required` |
| `check-versions.mjs` | asset/schema/skill version independence and history density |
| `run-evals.mjs` | every eval case's static checks |

Findings are routed to a check by error code, so a single `buildEcosystemReport()` pass feeds the CLI, the harness and the dashboard with identical verdicts.

The eval runner (`src/lib/evals.js`) executes a small check DSL (`contract`, `frontmatter`, `json_schema`, `asset_envelope`, `asset_id_prefix`, `provenance_binding`, `version_independence`, `resource_links`, `yaml_field_non_empty`, `json_schema_document`, `forbidden_regex`, `bundle_subskills`, `dependencies`). An unknown check type is `BLOCKED`; a missing target file is `NOT_RUN`; `summariseCase` returns `PASS` only when every check passed. `oracle: static_only` is enforced by the contract lint, so an eval case cannot claim a live or model oracle.

## 12. Extension points and tradeoffs

- **New criterion field** — add to `CRITERION_FIELDS`, `validateCriterion`, `matchesCriterion`, schema docs and tests. Keep semantics "any-of array" for consistency.
- **New gate type** — add to `GATE_TYPES` (schema), `validateGate` (validator) and `evaluateGates` (resolve). Gate detail strings are user-facing.
- **New entity collection** — add directory to `store.COLLECTION_DIRS`, fields/enums to `schema.js`, load/digest handling in `snapshot.js`, validation section, summary/API surface as needed. The envelope corpus shows the lighter-weight option: a new directory (`qa-data/envelope/`) validated by its own contract without touching the legacy digest.
- **New sub-skill** — see [`skills/README.md`](skills/README.md); then `node harness/sync-registry.mjs --write` and `node harness/run-all.mjs`.
- **New asset type** — add a `contracts/payloads/<type>.schema.json`, an entry in the envelope schema's `x-payload-schemas` and `x-id-prefixes`, a prefix in `src/lib/ecosystem.js`, and a traceability rule in `src/lib/asset-contracts.js`. The harness then demands the prefix and the payload contract everywhere.
- **YAML** — `src/lib/yaml.js` implements the subset these contracts need (nested mappings/sequences, inline collections, quoted scalars, block scalars, comments) plus a writer used by tests. Extending it needs tests; adding a dependency was deliberately avoided.
- **Timestamps** — `summary` is pure (no `generated_at`), while API responses add it. This keeps `qa summary --json` byte-stable for diffs/tests.
- **Snapshot history vs validation** — newest snapshot gates validation; older snapshots are allowed to drift with a warning. Deleting old snapshot files is always safe.
- **Runtime evidence** — nothing in this repository executes tests. `runtime_evidence.status` is hard-coded to `NOT_RUN` with a reason, so adding real execution later means adding a runner that writes bound evidence, not loosening the report.
- **Scale** — loading the entire store per request/summary is fine for thousands of JSON files. If the dataset grows to tens of thousands, add an mtime-keyed cache in `store.js` without changing call sites.
