# Research snapshots and license boundary

This directory records the study that informed the repository design. It is
**not** part of the shipped package, and the third-party source snapshots are
**not committed to Git**.

## What is kept locally

- `REFERENCE_ANALYSIS.md` and `reports/*.md` — original analysis written for
  this project; safe to commit and share.
- `manifest.json` — provenance metadata for the studied repositories (URLs,
  commit SHAs, retrieval timestamps, license notes).
- `raw/commits/*.json` and `raw/github-api/*.json` — public API metadata
  captured at retrieval time (non-source metadata).

## What stays out of Git and npm

- `sources/*` — full extracted snapshots of third-party repositories, kept only
  for local read-only analysis.
- `raw/tarballs/*` — the original downloaded archives those snapshots came from.

Both paths are listed in `.gitignore` and excluded from `package.json#files`.
They remain on disk for the person who downloaded them; deleting them is a local
choice, not a repository requirement.

## Rules

1. Treat everything under `sources/` and `raw/tarballs/` as read-only reference
   material. Never copy text, prompts, templates, scripts or eval cases from
   these snapshots into `skills/`, `contracts/`, `harness/` or `qa-data/`.
2. One studied repository is PolyForm Noncommercial; none of its content may be
   reproduced here in any form.
3. `npm test` is scoped to `test/` so third-party test files under `sources/`
   are never executed.
4. Third-party tools named in the research are not bundled; they keep their own
   licenses and trademarks.
