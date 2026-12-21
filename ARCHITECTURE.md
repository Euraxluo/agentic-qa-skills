# Architecture

`agentic-qa-skills` is a zero-dependency Node.js 20+ toolkit. Everything is built from Node built-ins (`fs`, `path`, `crypto`, `http`, `url`, `node:test`). This document explains the layers, the determinism guarantees, and the tradeoffs behind them.

## 1. Goals and non-goals

**Goals**

- Let coding agents run a repeatable QA loop: mine intent → curate assets → analyze impact → plan → diagnose failures → report on a dashboard.
- Keep QA data as reviewable, diff-friendly JSON files in the repository (no database, no service to run).
- Make test scope deterministic: same data + same selector + same params → same asset set, same digest, same snapshot.
- Validate the whole data model (schema, cross-entity references, resolution, snapshot reproducibility, skill docs).
- Ship a local dashboard that works offline with no build step.

**Non-goals**

- Executing tests (runs/evidence are recorded; execution belongs to your CI/test framework).
- Multi-user server, authentication, or persistent storage (the dashboard is read-only and local).
- Being a general-purpose rules engine: the selector DSL intentionally supports a small fixed set of fields.

## 2. Layers

```
┌─────────────────────────────────────────────────────────────────────┐
│ Interfaces                                                          │
│  bin/qa.js → src/cli.js → src/commands/{init,validate,summary,      │
│              assets,plans,snapshot,serve}.js                        │
│  src/index.js (programmatic API)                                    │
│  dashboard/{index.html,styles.css,app.js} (browser client)          │
├─────────────────────────────────────────────────────────────────────┤
│ Application services                                                │
│  validate.js (validator)   summary.js (pure metrics)                │
│  snapshot.js (digest/reproducibility)                               │
│  skills.js (SKILL.md parser + skills validator)                     │
│  dashboard-server.js (HTTP static + JSON API)                       │
│  assets-query.js (shared filters)   params.js (param parsing)       │
├─────────────────────────────────────────────────────────────────────┤
│ Domain logic                                                        │
│  selector.js  — DSL normalization, {{param}} substitution, matching │
│  resolve.js   — test-set & plan resolution, parameter precedence,   │
│                 gates                                               │
├─────────────────────────────────────────────────────────────────────┤
│ Data access / model                                                 │
│  store.js (directory → collections, collects load errors)           │
│  schema.js (enums, allowed fields, patterns)                        │
│  starter-data.js / fixtures.js (deterministic sample data)          │
│  util.js (canonical JSON, hashing, table formatting, date checks)   │
└─────────────────────────────────────────────────────────────────────┘
```

Dependency direction is strictly downward: commands and the HTTP server depend on services and domain; `selector.js` depends only on `errors.js`/`util.js`; `summary.js` depends on `validate.js` and `resolve.js` (never the reverse).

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

`summary.computeSummary` calls `validateStore(store)` (without skills) so the dashboard always reflects validation status without a second data pass.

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

- Fetches `/api/summary`, `/api/validate`, `/api/assets`, `/api/snapshots` in parallel. All rendering uses DOM APIs (`textContent`, `createElement`) — no `innerHTML`, so data is never interpreted as HTML.
- Rendering functions are pure-ish (`renderKpis`, `renderRisk`, `renderCoverage`, `renderRuns`, `renderTestSets`, `renderPlans`, `renderFailures`, `renderValidation`, `renderSnapshots`, `renderAssets`) and rebuild panel contents on each load.
- Charts are CSS-only: horizontal bars (width %) and a conic-gradient ring driven by a CSS variable; no chart library.
- Asset filtering is client-side over the loaded inventory (search, type, lifecycle, risk), keeping interactions instant; the server also supports the same filters for API consumers.
- Theme: `data-theme` on `<html>`, initialized from `localStorage` or `prefers-color-scheme`; `color-scheme` keeps native controls consistent. Auto-refresh runs every 20s only while the tab is visible and can be toggled off.

## 9. CLI design

`src/cli.js` implements a small deterministic parser:

- Flags in `BOOLEAN_FLAGS` never consume the next token; all other flags do (or throw `missing-flag-value`). Repeated flags become arrays (used by `--tag`, `--param`, etc.).
- `--param key=value` values are parsed as JSON-ish literals via `params.js`; the same parser handles API query strings so CLI and HTTP behave identically.
- Commands are thin: they load the store, call lib functions, format output (human tables or `--json`), and translate results to exit codes (`validate`/`snapshot verify`/`plans resolve` return `1` on failures).
- Color is applied only when stdout is a TTY and `NO_COLOR` is unset, so piped/CI output is stable text.
- Errors are `QaError` with `code` and optional `hint`; `bin/qa.js` prints a one-line message and sets exit code `1` (stack only with `QA_DEBUG`).

## 10. Testing strategy

Tests use `node:test` and `node:assert/strict` with no helpers directory (every file is a test file) and temp directories under `os.tmpdir()`:

- `selector.test.js` — DSL semantics, param typing, determinism, invalid input.
- `resolve.test.js` — test-set/plan resolution, precedence, target error isolation, all gate types.
- `validate.test.js` — clean starter data, schema/relationship errors with paths, snapshot drift + recovery, deferred params, gate warnings.
- `summary.test.js` — all metrics against the fixture dataset, plus determinism.
- `cli.test.js` — spawns `bin/qa.js` for init/validate/summary/assets/plans/snapshot, exit codes and error messages.
- `server.test.js` — real HTTP server on port 0; static UI, every API resource, filters, param overrides, 404/405, missing data dir, traversal attempt.
- `skills.test.js` — repo skills clean; frontmatter parser; broken fixtures produce the expected error codes.
- `repo.test.js` — repository `qa-data` + skills validate with zero warnings, snapshot is reproducible, required repo files exist.

Fixture data comes from `materializeStarterData` (`src/lib/fixtures.js`) so tests and the sample project share one deterministic dataset. Expected values (16 assets, coverage 50%, 2 uncovered, etc.) double as regression tests for the metric definitions.

## 11. Extension points and tradeoffs

- **New criterion field** — add to `CRITERION_FIELDS`, `validateCriterion`, `matchesCriterion`, schema docs and tests. Keep semantics "any-of array" for consistency.
- **New gate type** — add to `GATE_TYPES` (schema), `validateGate` (validator) and `evaluateGates` (resolve). Gate detail strings are user-facing.
- **New entity collection** — add directory to `store.COLLECTION_DIRS`, fields/enums to `schema.js`, load/digest handling in `snapshot.js`, validation section, summary/API surface as needed.
- **YAML frontmatter** — the parser intentionally supports only the subset used by skills (scalars, inline arrays, block lists). If richer YAML is needed, either extend the parser with tests or add a dependency (deliberately avoided here).
- **Timestamps** — `summary` is pure (no `generated_at`), while API responses add it. This keeps `qa summary --json` byte-stable for diffs/tests.
- **Snapshot history vs validation** — newest snapshot gates validation; older snapshots are allowed to drift with a warning. Deleting old snapshot files is always safe.
- **Scale** — loading the entire store per request/summary is fine for thousands of JSON files. If the dataset grows to tens of thousands, add an mtime-keyed cache in `store.js` without changing call sites.
