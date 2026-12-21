# Contracts

Machine-checkable contracts for the QA skill ecosystem. Everything here is
enforced by the deterministic harness (`node harness/run-all.mjs`) and by
`qa validate`, so a contract is never just documentation.

| File | What it defines |
| --- | --- |
| [`skill-contract.schema.json`](skill-contract.schema.json) | The single contract every `bundle.yaml` and `skill.yaml` must satisfy (JSON Schema). |
| [`skill-contract.yaml`](skill-contract.yaml) | Human-readable companion of the skill contract. `required_top_level` and `required_nested` are compared field by field against the schema; drift is an error. |
| [`asset-envelope.schema.json`](asset-envelope.schema.json) | Envelope of every QA asset: identity, lifecycle, provenance, relationships, validation records, version triplet, payload slot. |
| [`asset-relationship.schema.json`](asset-relationship.schema.json) | Typed, directed edge between two assets. The envelope embeds the identical shape in `$defs.relationship`. |
| [`payloads/*.schema.json`](payloads) | Domain payload for each asset type: `requirement`, `business_rule`, `scenario`, `test_case`, `test_script`, `defect`, `evidence`, `test_data`. |

## Envelope vs payload

An asset is an envelope plus a payload:

```
asset-envelope            identity, lifecycle, provenance, relationships, versions
  └── payload             requirement statement / scenario given-when-then / test steps / …
```

- The **envelope** answers *whose asset is this, where did it come from, how far
  may we trust it, what is it connected to*. It is identical for every asset
  type and is validated by `asset-envelope.schema.json`.
- The **payload** answers *what does this asset say*. It is validated by the
  schema registered in the envelope contract's `x-payload-schemas` map
  (`payloads/<asset_type>.schema.json`).

Keeping them separate is what lets governance work across types: promotion,
deduplication, versioning and provenance rules are written once against the
envelope, and a new asset type only adds a payload schema.

The envelope schema also declares `x-id-prefixes`
(`requirement → req`, `business_rule → rule`, `scenario → scn`,
`test_case → tc`, `test_script → script`, `defect → def`, `evidence → evd`,
`test_data → data`). The harness checks that an asset id uses the prefix of its
type, and that a skill's `traceability_policy.asset_id_prefixes` matches it.

## Lifecycle: Draft → Validated → Reviewed → Proven → Trusted

Promotion is not a label someone types; it is a chain of records.

| Level | Requires |
| --- | --- |
| `draft` | Nothing. A skill emits drafts. |
| `validated` | ≥ 1 `kind: static` validation record with `result: pass`, and no failing record. |
| `reviewed` | `validated` + ≥ 1 `kind: review` record with `result: pass` and `review.decision: approved`. |
| `proven` | `reviewed` + ≥ 1 `kind: runtime` record with `result: pass`, a full `runtime` binding (`run_id`, `build_id`, `commit`, `target`) and `evidence_refs` that resolve to evidence assets with the same binding. |
| `trusted` | `proven` + ≥ 2 independent provenance sources + `revalidation_required: false`. |

`deprecated` and `archived` are exit states; they skip the promotion chain.

### Non-pass results never promote

`validation_records[].result` and `validation_records[].checks[].status` allow
`pass`, `fail`, `not_run`, `blocked`, `insufficient_evidence`. **Only `pass`
counts.** A record with `not_run`, `blocked` or `insufficient_evidence` cannot
support any level above `draft`, and the harness reports the level as
unsupported rather than crediting it.

The same rule applies to eval cases: a case verdict is `PASS` only when every one
of its checks passed. `NOT_RUN` and `BLOCKED` are separate verdicts. Nothing in
this repository may fold them into a pass — including the dashboard, which
renders the eval distribution and the runtime-evidence state as distinct fields.

### `revalidation_required`

`revalidation_required: true` means "this asset must be re-checked before it can
be relied on again". It is set when:

- the generating skill's registered version differs from `generation.skill_version`
  (the harness raises `skill-version-drift` if the flag is left `false`);
- the asset contract's schema version changed and the record was migrated.

An asset with `revalidation_required: true` **must not** claim `proven` or
`trusted`; the harness rejects that with `revalidation-required-promoted`.

### Immutability

- **Version history is append-only.** `version_history` is dense from `1` to
  `version`; entries are never rewritten or renumbered. A correction is a new
  version.
- **Validation records are append-only.** Records are identified by `record_id`
  and never edited; a new verdict is a new record. A re-review does not erase
  the previous finding.
- **Relationships are never reused.** A `relationship_id` identifies one edge
  for all time; pointing it at a different pair of assets is a data error
  (`relationship-duplicate-id` / `relationship-owner-mismatch`).
- **Ids are stable.** Renaming an asset's title or content does not change its
  `asset_id`; replacing an id means superseding the old asset with a
  `supersedes` relationship.

## The three independent versions

| Version | Field | Changes when |
| --- | --- | --- |
| **Asset version** | `version` (integer) + `version_history` | Payload, scope, tags or relationships change. |
| **Schema version** | `schema_version` (semver, currently `1.0.0`) | The asset contract migrates. Never bumps the asset version; sets `revalidation_required`. |
| **Skill version** | `generation.skill_version`, `provenance[].skill_version`, `version_history[].skill_version`, `validation_records[].skill_version` | The producing skill's `identity.version` changes. |

The harness enforces the separation rather than trusting it:

- `version` is an integer and `schema_version` is a semver from the contract's
  accepted list (`version-schema-unknown` otherwise);
- the newest `version_history` entry must match the asset `version`,
  `schema_version` and `generation.skill_version` (`version-history-mismatch`,
  `version-schema-drift`, `version-skill-drift`);
- `generation.skill_id` must be registered in `registry/skills.json`
  (`generation-skill-unknown`), so a skill version is always resolvable to a
  shipped skill.

## Provenance

`provenance[]` is a list, not a single string, because an asset accumulates
sources. Each entry needs `source`, `reference`, `captured_at` and `captured_by`;
skill-generated assets additionally carry `skill_id` and `skill_version` and the
harness requires one entry that matches `generation`
(`provenance-skill-unbound`).

`trusted` requires at least two **independent** sources — different origin
systems (requirement tracker, CI run, human review), not two entries from the
same run.

## Relationship semantics

| Type | Direction | Meaning |
| --- | --- | --- |
| `derived_from` | asset → upstream | The scenario came from that requirement, the evidence came from that run. |
| `covers` / `verifies` | asset → proven artefact | The test case covers that scenario; the script verifies that test case. |
| `reproduces` | test_case → defect | The case reproduces that defect. |
| `evidenced_by` | asset → evidence | The claim is backed by that evidence asset. |
| `supersedes` | new → old | The newer asset replaces the older one. |
| `blocks`, `depends_on`, `produces`, `validated_by` | peer | Planning and governance links. |

Required edges per asset type are enforced (`traceability-relationship-missing`):

- `scenario` → `derived_from` a `requirement` or `business_rule`;
- `test_case` → `covers` a `scenario`;
- `test_script` → `verifies` a `test_case`;
- `evidence` → `derived_from` a `test_script`, `test_case`, `defect` or `scenario`;
- `defect` → `evidenced_by` an `evidence` asset.

Because an asset owns the edges it originates, an asset that only *receives*
edges lists them in `relationship_refs`; every ref must resolve to an edge
declared somewhere in the corpus (`relationship-ref-missing`).

## Where this is enforced

```bash
node harness/validate-contracts.mjs   # contract schemas + asset envelopes
node harness/check-traceability.mjs   # ids, relationships, coverage
node harness/check-evidence.mjs       # runtime binding, promotion chain
node harness/check-versions.mjs       # version and provenance independence
qa assets validate-contracts --json   # same checks through the CLI
```
