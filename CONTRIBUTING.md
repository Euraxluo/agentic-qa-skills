# Contributing

Thanks for improving this QA toolkit! This project is intentionally dependency-free and deterministic; contributions should keep it that way.

## Development setup

- **Node.js 20+** (CI runs Node 20, 22 and 24).
- No install step is required — there are no runtime or dev dependencies.
- Clone the repo and run:

```bash
node bin/qa.js overview      # QA quality overview (gate verdict, coverage, risk, runs, failures)
node bin/qa.js gate check    # release gate: one result per check
node bin/qa.js validate      # qa-data + contracts (+ the internal ecosystem when present)
npm test                     # node --test test/ (full suite)
node bin/qa.js serve         # dashboard on http://127.0.0.1:4317
node harness/run-all.mjs     # every deterministic internal harness check
```

Useful commands:

| Command | Purpose |
| --- | --- |
| `npm run overview` | `node bin/qa.js overview` |
| `npm run gate` | `node bin/qa.js gate check` |
| `npm run validate` | `node bin/qa.js validate` |
| `npm run contracts:validate` | QA asset envelope + payload contracts |
| `npm run snapshot` | rebuild snapshot after intentional data edits |
| `npm run snapshot:verify` | verify snapshot reproducibility |
| `npm run dashboard` | start dashboard |
| `npm run skills:validate` | internal: contracts, bundles, registry, workflows, evals |
| `npm run skills:eval` | internal: run every eval case's static checks |
| `npm run workflow:validate` | internal: workflow stages, gates and return paths |
| `npm run harness` | internal: all harness checks |
| `npm run registry:sync` | internal: regenerate `registry/skills.json` from disk |
| `npm run check` | validate + skills validate + workflow validate + tests (run before a PR) |

## Ground rules

1. **Zero dependencies** — use Node built-ins only (`node:fs`, `node:path`, `node:crypto`, `node:http`, `node:test`, …). Do not add `dependencies`/`devDependencies`. The YAML parser and the JSON Schema validator in `src/lib/` are hand-written for exactly this reason.
2. **Determinism** — resolution, digesting, contract validation and summary computation must not depend on object key order, filesystem order, current time or randomness. Add `generated_at` only at the API/CLI boundary when needed.
3. **No network / no telemetry** — the dashboard must stay fully offline (no CDN fonts, scripts or analytics).
4. **Data stays reviewable** — one JSON record per file in `qa-data/`, pretty-printed with trailing newline. Update snapshots with `node bin/qa.js snapshot create`.
5. **Errors are structured** — throw `QaError`/`SelectorError` with a stable `code`; validation accumulates `{ code, path, message }` items instead of throwing.
6. **Small, focused PRs** — one concern per PR (e.g. selector feature, dashboard panel, a sub-skill, docs).
7. **Never overstate verification** — static checks are static checks. Do not report `NOT_RUN`, `BLOCKED` or `INSUFFICIENT_EVIDENCE` as a pass, do not imply a live/model evaluation happened, and do not present another project's historical results as this repo's evidence.
8. **Respect the source boundary** — do not copy text, prompts, templates, scripts or eval cases from `research/sources/`. Those snapshots are read-only references; one of them is PolyForm Noncommercial and none of it may be reproduced here.

## Common contribution recipes

### Add or change a QA asset / test set / plan (sample data)

1. Edit or add JSON files under `qa-data/` (file name must be `<id>.json`).
2. Run `node bin/qa.js validate` and fix errors/warnings.
3. Rebuild the snapshot: `node bin/qa.js snapshot create`.
4. If metrics shown in `README.md` change, update those numbers and `test/summary.test.js` / `test/repo.test.js` expectations.
5. Run `npm test`.

> Note: `qa-data/` is the public demo dataset. If you change `src/lib/starter-data.js`, regenerate the repo dataset so `qa init` and the repo stay in sync (`node bin/qa.js init --force` in the project root, then `node bin/qa.js snapshot create`). Keep timestamps fixed/deterministic.

### Add or edit a sub-skill (the normal case)

Skills are **bundles** with **sub-skills**, and a sub-skill is a full package. The
complete walkthrough lives in [`skills/README.md`](skills/README.md); the short
version:

1. `skills/<bundle>/subskills/<new-id>/` with `SKILL.md`, `skill.yaml`,
   `input.schema.json`, `output.schema.json`, `validation.yaml`, `evals/`,
   `references/`, `examples/`, `scripts/check.mjs`.
2. `skill.yaml` must satisfy [`contracts/skill-contract.schema.json`](contracts/skill-contract.schema.json).
   Every top-level field is required; `identity.skill_id` must equal
   `<bundle>/<new-id>` and `identity.source` must be `original` unless you record
   attribution.
3. Write at least two eval cases with the standard seven fields. Only
   `oracle: static_only` is accepted.
4. `node harness/sync-registry.mjs --write` to update `registry/skills.json`,
   then `node harness/run-all.mjs`.
5. If the sub-skill should appear in a workflow, add it to a stage in
   `workflows/*.yaml`; the stage's declared outputs must be producible by its
   skills.

Authoring rules that reviewers check:

- One concern per sub-skill; if a rule needs its own eval case, it is probably its own sub-skill.
- `propose` for producers; `write` only for types the skill reads or produces and only inside the bundle grant (evidence writes are allowed for skills that produce evidence); `promote` only in `qa-asset-governance`.
- Every claim in `SKILL.md` must be enforceable by a check in `validation.yaml`, the harness, or an eval case. If it cannot be checked, mark the rule `enforcement: declaration_only` instead of implying verification.
- Never write "verified" / "passed" for something a static harness cannot know.

### Add or edit a bundle

- `skills/<bundle>/{SKILL.md,bundle.yaml,references/,examples/,evals/,subskills/}`.
- A bundle with no sub-skills fails (`bundle-without-subskills`); its `SKILL.md`
  must link every `subskills/<id>/SKILL.md`.
- Bundle permissions are the ceiling: every sub-skill permission (`read`,
  `propose`, `write`, `promote`) must be a subset of its bundle grant, and only
  `qa-asset-governance` may declare `promote`.

### Add or change an asset contract

1. Edit `contracts/asset-envelope.schema.json` (envelope) or the matching
   `contracts/payloads/<type>.schema.json` (payload).
2. If the envelope's accepted contract version changes, update
   `schema_version.enum`, the `$defs.relationship` copy (it must stay identical
   to `contracts/asset-relationship.schema.json`), and note the migration in
   `contracts/README.md`.
3. Assets that were generated by an older skill version must set
   `revalidation_required: true` — the harness enforces it with
   `skill-version-drift`.
4. Run `node harness/validate-contracts.mjs` and `npm test`.

### Add a selector feature or gate

1. Update `src/lib/selector.js` (fields/matching) or `src/lib/resolve.js` + `src/lib/schema.js` (gates/enums).
2. Update validation (`src/lib/validate.js`) so bad data is rejected with a precise `path`/`code`.
3. Update docs: the selector section of `README.md`.
4. Add tests in `test/selector.test.js` / `test/resolve.test.js` / `test/validate.test.js`.
5. If the feature changes sample data resolution, rebuild the snapshot and update expected values.

### Add or change a CLI command

- Commands live in `src/commands/<name>.js` and are wired in `src/cli.js` (`switch (command)` + help text).
- **Keep the user surface QA-first.** New user-facing commands go in the QA sections of `HELP_TEXT` and must not require the skill ecosystem; internal commands (`skills`, `workflow`) stay in the "Developer / internal" section at the bottom.
- Subcommand groups (`qa sets <sub>`, `qa plans <sub>`, `qa assets <sub>`) dispatch on the first positional; unknown subcommands throw `QaError` with usage text and exit `1`.
- Keep exit codes meaningful: `0` success, `1` validation/verification/resolution failure, `2` reserved if needed. Reporting commands that return a verdict (`gate check`, `plans resolve`) report by default and only exit `1` with `--strict` (resolution errors still exit `1`).
- Support `--json` for any report output, and keep the JSON shape stable — the dashboard and tests read it.
- Boolean flags must be declared in `BOOLEAN_FLAGS` in `src/cli.js`, otherwise they swallow the next token.
- Test via `spawnSync(process.execPath, [BIN, ...])` in `test/cli.test.js` (spawning the real binary catches arg-parsing issues); QA domain commands are covered in `test/cli-domain.test.js`, internal commands in `test/cli-ecosystem.test.js`.

### Change the dashboard or API

- The server is `src/lib/dashboard-server.js`; the UI is `dashboard/{index.html,styles.css,app.js}`. No build step — edit files directly.
- Use `textContent`/DOM APIs, never `innerHTML`, for data-driven content.
- Keep CSP intact: no inline script, no external URLs. Inline style properties are allowed by `style-src 'self' 'unsafe-inline'`.
- Add API fields thoughtfully: the API table in `README.md` is the contract. Extend `test/server.test.js` for new/changed endpoints and keep UI + API shapes aligned.
- The dashboard home reads the QA domain endpoints (`/api/overview`, `/api/requirements`, …). Internal data belongs behind `/api/internal/*` inside the collapsed "system / developer" `<details>` and must never be fetched on first load.
- **Every visible string must exist in both `MESSAGES.zh` and `MESSAGES.en`** (same keys, same `{placeholders}`) and go through `t()` or `valueLabel()`. `test/dashboard-i18n.test.js` fails on a missing key or an untranslated panel.
- If you add a panel, add its container in `index.html` (plus `title-<key>` / `sub-<key>` ids for the heading pair), a `render*` function in `app.js`, its keys in both catalogs, and an assertion in `test/dashboard-render.test.js` (which renders the real `app.js` against a live server using `test/support/fake-dom.js`).
- Never render a `NOT_RUN` / `BLOCKED` state as a green count.
- Accessibility: keep semantic headings, labels for inputs, `aria-live` on toast/banner, visible focus styles, and don't encode status by color alone.

### Change the harness or the eval runner

- Add the check to `src/lib/ecosystem-report.js` (or the relevant lib), then route its error codes to a named check in `harness/index.mjs` so `node harness/<name>.mjs` stays precise.
- New eval check types go in `CHECK_HANDLERS` in `src/lib/evals.js` and in the `SUPPORTED_CHECKS` set; anything unknown must keep falling through to `BLOCKED`.
- Every new rule needs a test that mutates the real corpus in a temp directory and asserts the error code.

## Testing requirements

- All changes must pass `node bin/qa.js validate` and `npm test`.
- Add or update tests for new behavior (happy path + error path + determinism where relevant).
- Do not weaken tests to make them pass; if a metric definition changed intentionally, update docs and tests together and explain why in the PR.
- Tests must be hermetic: use `fs.mkdtempSync(path.join(os.tmpdir(), 'qa-...'))`, ephemeral ports (`port: 0`), and avoid mutating the repository's `qa-data/`.

## Code style

- ES modules (`"type": "module"`), Node 20 syntax, no TypeScript/transpilation.
- Match the existing style: 2-space indent, single quotes, semicolons, trailing commas in multiline literals, named exports, small focused functions.
- Explicit imports from specific lib files; avoid circular imports (see dependency direction in `ARCHITECTURE.md`).
- Comments explain *why* (determinism rules, edge cases), not *what*.
- CLI human output is plain text with optional ANSI color only on TTY; machine output goes through `--json`.

## Commit & PR conventions

- Commit messages: imperative, scoped when helpful — e.g. `feat(selector): support {{param|default}}`, `fix(validate): treat historical snapshot drift as warning`, `docs: document dashboard API`.
- PR description should include:
  - what changed and why,
  - which commands/tests you ran,
  - any data/snapshot rebuild (`qa validate`, `qa snapshot create`, `npm test`),
  - screenshots/GIFs for dashboard UI changes if possible.
- Keep the CI green on Node 20, 22 and 24.

## Reporting issues

Include the `qa --version` output, Node version, the command you ran, and the relevant `qa validate --json` / error output. For data bugs, include a minimal JSON snippet (redact anything private).

## License

By contributing, you agree that your contributions are licensed under the MIT License (see `LICENSE`).
