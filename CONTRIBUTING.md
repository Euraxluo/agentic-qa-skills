# Contributing

Thanks for improving Agentic QA Skills Suite! This project is intentionally dependency-free and deterministic; contributions should keep it that way.

## Development setup

- **Node.js 20+** (CI runs Node 20, 22 and 24).
- No install step is required — there are no runtime or dev dependencies.
- Clone the repo and run:

```bash
node bin/qa.js validate     # data + skills validation
npm test                    # node --test (full suite)
node bin/qa.js summary      # human-readable QA health
node bin/qa.js serve        # dashboard on http://127.0.0.1:4317
```

Useful commands:

| Command | Purpose |
| --- | --- |
| `npm run validate` | `node bin/qa.js validate` |
| `npm run summary` | terminal summary |
| `npm run snapshot` | rebuild snapshot after intentional data edits |
| `npm run snapshot:verify` | verify snapshot reproducibility |
| `npm run dashboard` | start dashboard |
| `npm run check` | validate + tests (run before opening a PR) |

## Ground rules

1. **Zero dependencies** — use Node built-ins only (`node:fs`, `node:path`, `node:crypto`, `node:http`, `node:test`, …). Do not add `dependencies`/`devDependencies`.
2. **Determinism** — resolution, digesting and summary computation must not depend on object key order, filesystem order, current time or randomness. Add `generated_at` only at the API/CLI boundary when needed.
3. **No network / no telemetry** — the dashboard must stay fully offline (no CDN fonts, scripts or analytics).
4. **Data stays reviewable** — one JSON record per file in `qa-data/`, pretty-printed with trailing newline. Update snapshots with `node bin/qa.js snapshot create`.
5. **Errors are structured** — throw `QaError`/`SelectorError` with a stable `code`; validation accumulates `{ code, path, message }` items instead of throwing.
6. **Small, focused PRs** — one concern per PR (e.g. selector feature, dashboard panel, a skill, docs).

## Common contribution recipes

### Add or change a QA asset / test set / plan (sample data)

1. Edit or add JSON files under `qa-data/` (file name must be `<id>.json`).
2. Run `node bin/qa.js validate` and fix errors/warnings.
3. Rebuild the snapshot: `node bin/qa.js snapshot create`.
4. If metrics shown in `README.md` or `skills/qa-dashboard/examples/dashboard-review.json` change, update those numbers and `test/summary.test.js` / `test/repo.test.js` expectations.
5. Run `npm test`.

> Note: `qa-data/` is the public demo dataset. If you change `src/lib/starter-data.js`, regenerate the repo dataset so `qa init` and the repo stay in sync (`node bin/qa.js init --force` in the project root, then `node bin/qa.js snapshot create`). Keep timestamps fixed/deterministic.

### Add or edit a skill

1. Create `skills/<name>/SKILL.md` with the frontmatter contract:

```yaml
---
name: qa-my-skill            # must match the directory name
version: 1.0.0               # semver
license: MIT
description: One or two sentences explaining what the skill does and when to use it.
triggers:
  - when to use this skill
inputs:
  - qa-data/assets/*.json
outputs:
  - what the skill produces
---
```

2. Recommended body sections (see existing skills): `触发条件`, `工作流`, `输入`, `输出`, `质量约束`, `参考与示例`, `命令速查`, `上下游衔接`.
3. Put supporting docs in `references/*.md` and samples in `examples/*.json` (or `.md`). **One level deep only** — no nested directories.
4. Link every resource from `SKILL.md` using its relative path (e.g. `[references/selector-dsl.md](references/selector-dsl.md)`); `qa validate` fails on unlinked or nested resources.
5. Add the skill to `skills/README.md` and `README.md` skill table if it is a new top-level skill.
6. Run `node bin/qa.js validate` and `npm test` (skills validator + repo tests cover the contract).

### Add a selector feature or gate

1. Update `src/lib/selector.js` (fields/matching) or `src/lib/resolve.js` + `src/lib/schema.js` (gates/enums).
2. Update validation (`src/lib/validate.js`) so bad data is rejected with a precise `path`/`code`.
3. Update docs: `skills/qa-test-planning/references/selector-dsl.md`, `skills/qa-test-planning/references/planning-playbook.md`, `README.md`.
4. Add tests in `test/selector.test.js` / `test/resolve.test.js` / `test/validate.test.js`.
5. If the feature changes sample data resolution, rebuild the snapshot and update expected values.

### Add or change a CLI command

- Commands live in `src/commands/<name>.js` and are wired in `src/cli.js` (`switch (command)` + help text).
- Keep exit codes meaningful: `0` success, `1` validation/verification/resolution failure, `2` reserved if needed.
- Support `--json` for any report output.
- Test via `spawnSync(process.execPath, [BIN, ...])` in `test/cli.test.js` (spawning the real binary catches arg-parsing issues).

### Change the dashboard or API

- The server is `src/lib/dashboard-server.js`; the UI is `dashboard/{index.html,styles.css,app.js}`. No build step — edit files directly.
- Use `textContent`/DOM APIs, never `innerHTML`, for data-driven content.
- Keep CSP intact: no inline script, no external URLs. Inline style properties are allowed by `style-src 'self' 'unsafe-inline'`.
- Add API fields thoughtfully: `README.md` and `skills/qa-dashboard/references/dashboard-api.md` are the contract. Extend `test/server.test.js` for new/changed endpoints and keep UI + API shapes aligned.
- Accessibility: keep semantic headings, labels for inputs, `aria-live` on toast/banner, visible focus styles, and don't encode status by color alone.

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
