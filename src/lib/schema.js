export const SCHEMA_VERSION = 1;

export const ID_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;
export const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;

export const ASSET_TYPES = [
  'unit',
  'api',
  'ui-flow',
  'e2e',
  'contract',
  'security',
  'data',
  'performance',
  'accessibility',
];

export const LIFECYCLE_STATUSES = ['proposed', 'active', 'deprecated', 'archived'];
export const MATURITY_LEVELS = ['experimental', 'developing', 'stable', 'hardened'];
export const RISK_LEVELS = ['low', 'medium', 'high', 'critical'];

export const PROVENANCE_SOURCES = [
  'manual',
  'intent-mining',
  'impact-analysis',
  'incident',
  'migration',
  'automation',
];

export const PROVENANCE_FIELDS = ['source', 'reference', 'created_at', 'created_by'];

export const RUN_STATUSES = ['passed', 'failed', 'running', 'blocked', 'cancelled'];
export const RESULT_STATUSES = ['passed', 'failed', 'skipped', 'flaky', 'blocked'];
export const EVIDENCE_KINDS = ['log', 'screenshot', 'trace', 'report', 'metric', 'video', 'artifact'];

export const GATE_TYPES = [
  'min_asset_count',
  'max_asset_count',
  'require_asset',
  'require_risk_coverage',
  'require_evidence',
];

export const CONFIG_FIELDS = ['schema_version', 'project', 'description', 'dashboard'];
export const DASHBOARD_CONFIG_FIELDS = ['title', 'subtitle'];

export const ASSET_FIELDS = [
  'id',
  'name',
  'description',
  'asset_type',
  'tags',
  'lifecycle_status',
  'maturity_level',
  'related_component',
  'provenance',
  'risk_level',
  'owner',
  'requirements',
  'links',
  'notes',
  'created_at',
  'updated_at',
  'last_reviewed_at',
];

export const ASSET_LINK_FIELDS = ['issues', 'pull_requests', 'docs'];

export const TEST_SET_FIELDS = [
  'id',
  'name',
  'description',
  'selector',
  'params',
  'tags',
  'owner',
  'created_at',
  'updated_at',
];

export const TEST_PLAN_FIELDS = [
  'id',
  'name',
  'objective',
  'risk_level',
  'owner',
  'params',
  'targets',
  'gates',
  'created_at',
  'updated_at',
];

export const TARGET_FIELDS = ['test_set', 'selector', 'params'];
export const GATE_FIELDS = ['type', 'value', 'description'];

export const TEST_RUN_FIELDS = [
  'id',
  'name',
  'plan_id',
  'test_set_id',
  'status',
  'environment',
  'commit',
  'triggered_by',
  'started_at',
  'finished_at',
  'results',
  'notes',
];

export const RESULT_FIELDS = [
  'asset_id',
  'status',
  'duration_ms',
  'evidence',
  'notes',
  'started_at',
  'finished_at',
];

export const EVIDENCE_FIELDS = [
  'id',
  'run_id',
  'asset_id',
  'kind',
  'uri',
  'captured_at',
  'digest',
  'summary',
  'size_bytes',
];

export const SNAPSHOT_FIELDS = [
  'id',
  'schema_version',
  'created_at',
  'data_digest',
  'counts',
  'assets',
  'resolved_test_sets',
  'resolved_plans',
];
