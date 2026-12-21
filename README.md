# Agentic QA Skills Suite

A repository-level QA toolkit for coding agents and QA engineers: six composable QA **skills**, a zero-dependency **`qa` CLI**, a structured **`qa-data/`** model, deterministic **dynamic test-set resolution**, snapshot reproducibility checks, and a local **dashboard + JSON API**.

- **Zero runtime dependencies** — only Node.js 20+ built-in modules (`node:http`, `node:fs`, `node:crypto`, `node:test`).
- **Deterministic by design** — selector resolution, digests and snapshot verification are key-order independent and reproducible.
- **Offline dashboard** — static HTML/CSS/JS served by `qa serve`, no CDN, no fonts, no telemetry.
- **Agent-ready skills** — each skill is a self-contained directory with `SKILL.md` (YAML frontmatter, triggers, workflow, inputs/outputs, quality constraints) plus one-level-deep `references/` and `examples/`.

## Quick start

```bash
# Node.js 20+ required. No npm install needed (no dependencies).
node bin/qa.js validate          # validate schema, relations, selectors, snapshots, skills
node bin/qa.js summary           # QA health summary in the terminal
node bin/qa.js assets list       # list QA assets
node bin/qa.js plans resolve plan-auth-release --json
node bin/qa.js snapshot verify
node bin/qa.js serve             # dashboard at http://127.0.0.1:4317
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
| `qa validate [--data-dir <path>] [--skills-dir <path>] [--json]` | Validate schema, relationships, selector resolvability, snapshot reproducibility and skills. Exit code `1` on errors. |
| `qa summary [--json]` | Print asset counts, risk distribution, coverage, run status, recent failures, dynamic set results, plan gates, snapshots and validation status. |
| `qa assets list [--type <t>] [--tag <tag>] [--lifecycle <s>] [--risk <r>] [--maturity <m>] [--component <c>] [--q <text>] [--json]` | List/filter assets. Repeat flags or pass comma-separated values; multiple tags must all match. |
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

## Skills

Each skill lives in `skills/<name>/` and is validated by `qa validate`:

| Skill | What it does |
| --- | --- |
| [`qa-intent-mining`](skills/qa-intent-mining/SKILL.md) | Mine test intent from requirements, PRs, issues and incidents into traceable `proposed` asset candidates. |
| [`qa-asset-curation`](skills/qa-asset-curation/SKILL.md) | Normalize fields, dedupe/merge, review lifecycle/maturity/risk/tags and keep snapshots reproducible. |
| [`qa-impact-analysis`](skills/qa-impact-analysis/SKILL.md) | Map changes (PR/commit/incident/component) to impacted assets, dynamic sets and plans. |
| [`qa-test-planning`](skills/qa-test-planning/SKILL.md) | Design deterministic dynamic test sets with the selector DSL and risk-based plans with gates. |
| [`qa-failure-diagnosis`](skills/qa-failure-diagnosis/SKILL.md) | Triage failed/flaky/blocked results with evidence, classify root cause, decide next actions. |
| [`qa-dashboard`](skills/qa-dashboard/SKILL.md) | Run the local dashboard + API and interpret asset, risk, coverage, run and gate metrics. |

Skill contract (enforced as errors by `qa validate`):

- `SKILL.md` starts with YAML frontmatter containing `name` (must match directory), `description` (≥ 20 chars), `version` (semver), and non-empty lists `triggers`, `inputs`, `outputs`.
- `references/` and `examples/` are **one level deep** (files only, no nested directories).
- Every file under `references/` or `examples/` must be linked from `SKILL.md` (relative path mentioned). Missing directories are warnings only.

See [`skills/README.md`](skills/README.md) for the authoring guide and [`skills/qa-test-planning/references/selector-dsl.md`](skills/qa-test-planning/references/selector-dsl.md) for the selector specification.

## Data model (`qa-data/`)

```
qa-data/
  config.json            project metadata + dashboard title/subtitle
  assets/<id>.json       QA assets
  test-sets/<id>.json    dynamic selectors + parameter defaults
  test-plans/<id>.json   targets + gates
  test-runs/<id>.json    execution results
  evidence/<id>.json     logs, screenshots, traces, reports
  snapshots/<id>.json    data digest + resolved sets/plans
```

One JSON file per record, named `<id>.json`. Enums and required fields live in `src/lib/schema.js`.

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

Exit code is `0` when there are no errors. JSON output (`--json`) includes `errors[]`, `warnings[]`, `checked` counts, snapshot summary and (when included) skills details.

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
| `GET /api/validate` | full validation report (includes skills when `skills/` exists) |

Unknown API routes return `404` JSON; unsupported methods return `405`; missing data dir returns `503` (`/api/health` still returns `200`). Details: [`skills/qa-dashboard/references/dashboard-api.md`](skills/qa-dashboard/references/dashboard-api.md).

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
    commands/               init, validate, summary, assets, plans, snapshot, serve
    lib/
      store.js              load qa-data collections + load errors
      schema.js             enums, allowed fields, ID/digest patterns
      selector.js           selector DSL: normalize, params, match, resolve, describe
      resolve.js            test-set / plan resolution, parameter precedence, gates
      snapshot.js           data digest, snapshot build/verify/create
      validate.js           schema + relationship + selector + snapshot + skills checks
      summary.js            pure summary computation (no timestamps)
      skills.js             SKILL.md frontmatter parser + skills validator
      dashboard-server.js   http server: static dashboard + JSON API
      assets-query.js       shared asset filtering for CLI and API
      params.js             CLI/query parameter parsing
      starter-data.js       deterministic starter dataset
      fixtures.js           materialize starter data (tests/demos)
      format.js, util.js, errors.js, package-info.js
  skills/                   6 skills, each with SKILL.md + references/ + examples/
  dashboard/                index.html, styles.css, app.js (no dependencies)
  qa-data/                  sample dataset (generated via `qa init`)
  test/                     node:test suites (selector, resolve, validate, summary, CLI, server, skills, repo)
  .github/workflows/ci.yml  GitHub Actions CI (Node 20/22/24)
```

More design details and tradeoffs: [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Development

```bash
npm test                  # node --test (no dependencies to install)
npm run validate          # node bin/qa.js validate
npm run snapshot          # node bin/qa.js snapshot create
npm run dashboard         # node bin/qa.js serve
npm run check             # validate + test
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for contribution guidelines and [`ARCHITECTURE.md`](ARCHITECTURE.md) for internals.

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
