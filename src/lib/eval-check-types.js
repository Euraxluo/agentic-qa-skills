/**
 * Shared constants for the deterministic eval runner and the contract lint.
 *
 * Kept in a tiny module so `skill-bundles.js` can reject unknown check types
 * without a circular import back into `evals.js`.
 */

export const CHECK_STATUS = {
  PASS: 'PASS',
  FAIL: 'FAIL',
  NOT_RUN: 'NOT_RUN',
  BLOCKED: 'BLOCKED',
  INSUFFICIENT_EVIDENCE: 'INSUFFICIENT_EVIDENCE',
};

export const SUPPORTED_CHECKS = new Set([
  // package / contract checks
  'contract',
  'bundle_contract',
  'frontmatter',
  'json_schema_document',
  'yaml_field_non_empty',
  'resource_links',
  'json_schema',
  'asset_envelope',
  'asset_id_prefix',
  'provenance_binding',
  'version_independence',
  'forbidden_regex',
  'bundle_subskills',
  'dependencies',
  // eval input / traceability / capability checks
  'eval_input_schema',
  'asset_traceability',
  'ambiguity_profile',
  'edge_case_profile',
  'state_transition_profile',
  'duplicate_resolution_profile',
  'historical_defect_profile',
  'coverage_profile',
]);
