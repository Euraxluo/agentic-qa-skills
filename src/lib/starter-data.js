import { createHash } from 'node:crypto';

export const STARTER_SNAPSHOT_CREATED_AT = '2026-12-19T08:30:00.000Z';

function digestOf(text) {
  return `sha256:${createHash('sha256').update(String(text)).digest('hex')}`;
}

const prov = (source, reference, createdAt, createdBy) => ({
  source,
  reference,
  created_at: createdAt,
  created_by: createdBy,
});

function makeAssets() {
  return [
    {
      id: 'asset-auth-login-api',
      name: 'Login API contract',
      description:
        'Request/response contract and negative-path coverage for POST /auth/login, including lockout and error envelopes.',
      asset_type: 'api',
      tags: ['auth', 'smoke', 'contract', 'regression'],
      lifecycle_status: 'active',
      maturity_level: 'stable',
      related_component: 'auth-service',
      risk_level: 'high',
      owner: 'identity-team',
      provenance: prov('manual', 'REQ-AUTH-001', '2026-11-04T10:00:00.000Z', 'qa-lead'),
      requirements: ['AUTH-001', 'AUTH-014'],
      links: { issues: ['AUTH-221'], pull_requests: ['1198'] },
      created_at: '2026-11-04T10:00:00.000Z',
      updated_at: '2026-12-12T09:20:00.000Z',
      last_reviewed_at: '2026-12-12T09:20:00.000Z',
    },
    {
      id: 'asset-auth-mfa-challenge',
      name: 'MFA challenge flow',
      description:
        'End-to-end MFA challenge UI flow: code dispatch, verification, retry limits and timeout regression coverage.',
      asset_type: 'ui-flow',
      tags: ['auth', 'mfa', 'smoke', 'security'],
      lifecycle_status: 'active',
      maturity_level: 'stable',
      related_component: 'auth-service',
      risk_level: 'critical',
      owner: 'identity-team',
      provenance: prov('intent-mining', 'JIRA-AUTH-221', '2026-11-18T08:30:00.000Z', 'qa-intent-miner'),
      requirements: ['AUTH-221', 'SEC-032'],
      created_at: '2026-11-18T08:30:00.000Z',
      updated_at: '2026-12-18T15:00:00.000Z',
      last_reviewed_at: '2026-12-18T15:00:00.000Z',
    },
    {
      id: 'asset-auth-session-refresh',
      name: 'Session refresh token rotation',
      description:
        'Refresh-token rotation, replay rejection and concurrent-refresh safety for authenticated sessions.',
      asset_type: 'api',
      tags: ['auth', 'regression', 'security'],
      lifecycle_status: 'active',
      maturity_level: 'developing',
      related_component: 'auth-service',
      risk_level: 'high',
      owner: 'identity-team',
      provenance: prov('incident', 'INC-1042', '2026-11-29T16:45:00.000Z', 'incident-bot'),
      requirements: ['AUTH-230'],
      created_at: '2026-11-29T16:45:00.000Z',
      updated_at: '2026-12-15T09:30:00.000Z',
    },
    {
      id: 'asset-auth-password-reset',
      name: 'Password reset email link',
      description:
        'Password reset request, single-use link, expiry window and notification delivery assertions.',
      asset_type: 'e2e',
      tags: ['auth', 'regression'],
      lifecycle_status: 'active',
      maturity_level: 'stable',
      related_component: 'auth-service',
      risk_level: 'medium',
      owner: 'identity-team',
      provenance: prov('manual', 'REQ-AUTH-008', '2026-10-21T12:15:00.000Z', 'qa-lead'),
      requirements: ['AUTH-008'],
      created_at: '2026-10-21T12:15:00.000Z',
      updated_at: '2026-12-05T10:00:00.000Z',
    },
    {
      id: 'asset-checkout-cart-totals',
      name: 'Cart totals calculation',
      description:
        'Unit-level pricing matrix for cart totals: taxes, discounts, currency rounding and free-shipping thresholds.',
      asset_type: 'unit',
      tags: ['checkout', 'pricing', 'regression'],
      lifecycle_status: 'active',
      maturity_level: 'hardened',
      related_component: 'checkout-web',
      risk_level: 'high',
      owner: 'checkout-team',
      provenance: prov('automation', 'PR-142', '2026-09-12T14:00:00.000Z', 'qa-automation'),
      requirements: ['CHK-010', 'CHK-021'],
      created_at: '2026-09-12T14:00:00.000Z',
      updated_at: '2026-12-16T11:20:00.000Z',
      last_reviewed_at: '2026-12-16T11:20:00.000Z',
    },
    {
      id: 'asset-checkout-payment-sheet',
      name: 'Payment sheet UI states',
      description:
        'Payment sheet states for card, wallet and failure paths, including accessibility annotations and render stability.',
      asset_type: 'ui-flow',
      tags: ['checkout', 'ui', 'smoke'],
      lifecycle_status: 'active',
      maturity_level: 'stable',
      related_component: 'checkout-web',
      risk_level: 'critical',
      owner: 'checkout-team',
      provenance: prov('intent-mining', 'REQ-CHK-009', '2026-11-06T09:10:00.000Z', 'qa-intent-miner'),
      requirements: ['CHK-009', 'CHK-018'],
      links: { issues: ['CHK-312'] },
      created_at: '2026-11-06T09:10:00.000Z',
      updated_at: '2026-12-16T11:25:00.000Z',
    },
    {
      id: 'asset-checkout-order-api',
      name: 'Order creation API contract',
      description:
        'Contract coverage for POST /orders: idempotency keys, validation errors and downstream reservation calls.',
      asset_type: 'contract',
      tags: ['checkout', 'contract', 'smoke', 'regression'],
      lifecycle_status: 'active',
      maturity_level: 'stable',
      related_component: 'checkout-web',
      risk_level: 'high',
      owner: 'checkout-team',
      provenance: prov('manual', 'REQ-CHK-004', '2026-10-02T08:45:00.000Z', 'qa-lead'),
      requirements: ['CHK-004', 'CHK-017'],
      created_at: '2026-10-02T08:45:00.000Z',
      updated_at: '2026-12-16T11:18:00.000Z',
    },
    {
      id: 'asset-checkout-promo-codes',
      name: 'Promo code validation',
      description:
        'Promo-code stacking rules, expiry handling and rejection reasons. Newly proposed from a PR description.',
      asset_type: 'api',
      tags: ['checkout', 'pricing'],
      lifecycle_status: 'proposed',
      maturity_level: 'experimental',
      related_component: 'checkout-web',
      risk_level: 'medium',
      owner: 'checkout-team',
      provenance: prov('intent-mining', 'PR-204', '2026-12-14T17:20:00.000Z', 'qa-intent-miner'),
      requirements: ['CHK-030'],
      created_at: '2026-12-14T17:20:00.000Z',
      updated_at: '2026-12-14T17:20:00.000Z',
    },
    {
      id: 'asset-payments-refund-ledger',
      name: 'Refund ledger consistency',
      description:
        'Reconciliation checks that refunds post exactly once to the ledger for full, partial and duplicate refund attempts.',
      asset_type: 'data',
      tags: ['payments', 'regression', 'finance'],
      lifecycle_status: 'active',
      maturity_level: 'stable',
      related_component: 'payments-api',
      risk_level: 'critical',
      owner: 'payments-team',
      provenance: prov('incident', 'INC-2087', '2026-12-03T19:05:00.000Z', 'incident-bot'),
      requirements: ['PAY-118'],
      links: { issues: ['PAY-412'] },
      created_at: '2026-12-03T19:05:00.000Z',
      updated_at: '2026-12-17T22:20:00.000Z',
    },
    {
      id: 'asset-payments-webhook-retry',
      name: 'Webhook retry idempotency',
      description:
        'Idempotent webhook delivery under retries, manual replays and out-of-order provider callbacks.',
      asset_type: 'api',
      tags: ['payments', 'contract', 'regression'],
      lifecycle_status: 'active',
      maturity_level: 'developing',
      related_component: 'payments-api',
      risk_level: 'high',
      owner: 'payments-team',
      provenance: prov('incident', 'INC-2091', '2026-12-08T07:40:00.000Z', 'incident-bot'),
      requirements: ['PAY-121'],
      created_at: '2026-12-08T07:40:00.000Z',
      updated_at: '2026-12-17T22:20:00.000Z',
    },
    {
      id: 'asset-search-ranking',
      name: 'Search ranking relevance',
      description:
        'Ranking evaluation against curated query fixtures with relevance thresholds and tie-breaking rules.',
      asset_type: 'e2e',
      tags: ['search', 'regression', 'quality'],
      lifecycle_status: 'active',
      maturity_level: 'stable',
      related_component: 'search-service',
      risk_level: 'medium',
      owner: 'discovery-team',
      provenance: prov('manual', 'REQ-SRCH-003', '2026-10-15T13:30:00.000Z', 'qa-lead'),
      requirements: ['SRCH-003'],
      created_at: '2026-10-15T13:30:00.000Z',
      updated_at: '2026-12-10T09:00:00.000Z',
    },
    {
      id: 'asset-search-autocomplete',
      name: 'Autocomplete latency budget',
      description:
        'Performance budget check for autocomplete: p95 latency, payload size and cache-hit ratio.',
      asset_type: 'performance',
      tags: ['search', 'performance'],
      lifecycle_status: 'active',
      maturity_level: 'experimental',
      related_component: 'search-service',
      risk_level: 'medium',
      owner: 'discovery-team',
      provenance: prov('automation', 'PERF-12', '2026-12-01T10:15:00.000Z', 'qa-automation'),
      requirements: ['SRCH-019'],
      created_at: '2026-12-01T10:15:00.000Z',
      updated_at: '2026-12-11T10:15:00.000Z',
    },
    {
      id: 'asset-notify-email-templates',
      name: 'Transactional email templates',
      description:
        'Contract snapshot for transactional email templates: subject, required fields and localisation keys.',
      asset_type: 'contract',
      tags: ['notifications', 'contract'],
      lifecycle_status: 'active',
      maturity_level: 'stable',
      related_component: 'notification-service',
      risk_level: 'low',
      owner: 'messaging-team',
      provenance: prov('migration', 'MIG-77', '2026-08-19T11:00:00.000Z', 'migration-bot'),
      requirements: ['NTF-011'],
      created_at: '2026-08-19T11:00:00.000Z',
      updated_at: '2026-11-28T11:00:00.000Z',
    },
    {
      id: 'asset-notify-push-optout',
      name: 'Push opt-out preferences',
      description:
        'Legacy opt-out API coverage kept for compatibility; scheduled for removal once the v2 preference service ships.',
      asset_type: 'api',
      tags: ['notifications', 'regression'],
      lifecycle_status: 'deprecated',
      maturity_level: 'stable',
      related_component: 'notification-service',
      risk_level: 'low',
      owner: 'messaging-team',
      provenance: prov('manual', 'REQ-NTF-002', '2026-06-24T09:30:00.000Z', 'qa-lead'),
      requirements: ['NTF-002'],
      notes: 'Deprecated by preference-service v2; do not extend.',
      created_at: '2026-06-24T09:30:00.000Z',
      updated_at: '2026-12-02T09:30:00.000Z',
    },
    {
      id: 'asset-web-design-tokens',
      name: 'Design token snapshot',
      description:
        'Snapshot test guarding color, spacing and typography tokens shared between design and checkout surfaces.',
      asset_type: 'unit',
      tags: ['ui', 'visual'],
      lifecycle_status: 'active',
      maturity_level: 'stable',
      related_component: 'design-system',
      risk_level: 'low',
      owner: 'design-systems-team',
      provenance: prov('automation', 'PR-188', '2026-09-30T15:45:00.000Z', 'qa-automation'),
      requirements: ['DS-007'],
      created_at: '2026-09-30T15:45:00.000Z',
      updated_at: '2026-12-19T08:05:00.000Z',
    },
    {
      id: 'asset-accessibility-checkout',
      name: 'Checkout accessibility audit',
      description:
        'Keyboard trap, focus order and contrast audit for the checkout flow, proposed from the accessibility initiative.',
      asset_type: 'accessibility',
      tags: ['checkout', 'accessibility', 'ui'],
      lifecycle_status: 'proposed',
      maturity_level: 'experimental',
      related_component: 'checkout-web',
      risk_level: 'medium',
      owner: 'checkout-team',
      provenance: prov('intent-mining', 'REQ-A11Y-002', '2026-12-13T16:00:00.000Z', 'qa-intent-miner'),
      requirements: ['A11Y-002'],
      created_at: '2026-12-13T16:00:00.000Z',
      updated_at: '2026-12-13T16:00:00.000Z',
    },
  ];
}

function makeTestSets() {
  return [
    {
      id: 'ts-smoke',
      name: 'Smoke set',
      description: 'Fast, active smoke coverage executed for every release candidate.',
      selector: { all: [{ tags: ['smoke'] }, { lifecycle_status: 'active' }] },
      tags: ['smoke', 'release'],
      owner: 'qa-platform',
      created_at: '2026-10-01T09:00:00.000Z',
      updated_at: '2026-12-12T09:00:00.000Z',
    },
    {
      id: 'ts-component-regression',
      name: 'Component regression ({{component}})',
      description:
        'Parameterized regression set scoped to one component. Provide `component` from a plan or CLI to retarget it.',
      selector: {
        all: [{ related_component: '{{component}}' }, { tags: ['regression'] }],
        none: [{ lifecycle_status: 'archived' }],
      },
      params: { component: 'checkout-web' },
      tags: ['regression', 'parameterized'],
      owner: 'qa-platform',
      created_at: '2026-10-03T09:00:00.000Z',
      updated_at: '2026-12-12T09:00:00.000Z',
    },
    {
      id: 'ts-high-risk-production',
      name: 'High-risk production assets',
      description:
        'Critical and high risk assets that were not hand-authored and are not deprecated. Used for risk burndown views.',
      selector: {
        any: [{ risk_level: 'critical' }, { risk_level: 'high' }],
        none: [{ provenance: { source: 'manual' } }, { lifecycle_status: 'deprecated' }],
      },
      tags: ['risk', 'production'],
      owner: 'qa-platform',
      created_at: '2026-11-10T09:00:00.000Z',
      updated_at: '2026-12-17T22:30:00.000Z',
    },
    {
      id: 'ts-incident-regressions',
      name: 'Incident regression set',
      description:
        'Assets created from production incidents that are active regression guards.',
      selector: {
        all: [{ provenance: { source: 'incident' } }, { lifecycle_status: 'active' }],
      },
      tags: ['incident', 'regression'],
      owner: 'qa-platform',
      created_at: '2026-12-04T09:00:00.000Z',
      updated_at: '2026-12-17T22:30:00.000Z',
    },
    {
      id: 'ts-dynamic-tagged',
      name: 'Tag intersection set ({{requiredTags}})',
      description:
        'Dynamic tag intersection driven by the `requiredTags` array parameter; defaults to contract + smoke.',
      selector: { all: [{ tags: '{{requiredTags}}' }, { lifecycle_status: 'active' }] },
      params: { requiredTags: ['contract', 'smoke'] },
      tags: ['dynamic', 'tags'],
      owner: 'qa-platform',
      created_at: '2026-12-06T09:00:00.000Z',
      updated_at: '2026-12-16T09:00:00.000Z',
    },
  ];
}

function makeTestPlans() {
  return [
    {
      id: 'plan-auth-release',
      name: 'Auth release gate',
      objective:
        'Block the auth release unless smoke, auth component regression and incident regressions resolve with evidence.',
      risk_level: 'high',
      owner: 'identity-team',
      params: { component: 'auth-service' },
      targets: [
        'ts-smoke',
        { test_set: 'ts-component-regression' },
        { test_set: 'ts-incident-regressions' },
      ],
      gates: [
        {
          type: 'min_asset_count',
          value: 6,
          description: 'Release gate must exercise at least 6 distinct assets.',
        },
        {
          type: 'require_risk_coverage',
          value: ['critical', 'high'],
          description: 'Both critical and high risk assets must be covered.',
        },
        {
          type: 'require_evidence',
          value: true,
          description: 'Every resolved asset needs at least one evidence record.',
        },
      ],
      created_at: '2026-11-05T09:00:00.000Z',
      updated_at: '2026-12-15T09:00:00.000Z',
    },
    {
      id: 'plan-checkout-hotfix',
      name: 'Checkout hotfix verification',
      objective:
        'Verify checkout hotfix scope with component regression, tag-intersection contracts and critical-path selectors.',
      risk_level: 'high',
      owner: 'checkout-team',
      params: { component: 'checkout-web' },
      targets: [
        { test_set: 'ts-component-regression' },
        { test_set: 'ts-dynamic-tagged' },
        {
          selector: {
            all: [{ related_component: '{{component}}' }],
            any: [{ tags: ['smoke'] }, { risk_level: 'critical' }],
          },
        },
      ],
      gates: [
        { type: 'min_asset_count', value: 3, description: 'Hotfix scope must cover at least 3 assets.' },
        {
          type: 'require_asset',
          value: 'asset-checkout-payment-sheet',
          description: 'Payment sheet states are mandatory for checkout hotfixes.',
        },
        { type: 'require_evidence', value: true, description: 'Resolved assets must have evidence.' },
      ],
      created_at: '2026-11-12T09:00:00.000Z',
      updated_at: '2026-12-16T11:30:00.000Z',
    },
    {
      id: 'plan-payments-canary',
      name: 'Payments canary gate',
      objective:
        'Guard canary deploys of the payments API with incident regressions and payments regression assets.',
      risk_level: 'critical',
      owner: 'payments-team',
      targets: [
        { test_set: 'ts-incident-regressions' },
        {
          selector: {
            all: [{ related_component: 'payments-api' }, { tags: ['regression'] }],
          },
        },
      ],
      gates: [
        { type: 'min_asset_count', value: 3 },
        { type: 'require_risk_coverage', value: ['critical', 'high'] },
        { type: 'require_evidence', value: true },
      ],
      created_at: '2026-12-08T09:00:00.000Z',
      updated_at: '2026-12-17T22:30:00.000Z',
    },
    {
      id: 'plan-full-regression',
      name: 'Full regression sweep',
      objective: 'Broad scheduled regression sweep across active stable and hardened assets.',
      risk_level: 'medium',
      owner: 'qa-platform',
      targets: [
        {
          selector: {
            all: [{ lifecycle_status: 'active' }, { maturity_level: ['stable', 'hardened'] }],
          },
        },
      ],
      gates: [
        { type: 'min_asset_count', value: 5 },
        { type: 'require_risk_coverage', value: ['critical', 'high'] },
      ],
      created_at: '2026-11-20T09:00:00.000Z',
      updated_at: '2026-12-19T08:00:00.000Z',
    },
  ];
}

const KIND_EXTENSIONS = {
  log: 'txt',
  screenshot: 'png',
  trace: 'json',
  report: 'html',
  metric: 'json',
  video: 'mp4',
  artifact: 'bin',
};

const RUN_SPECS = [
  {
    id: 'run-2026-12-15-01',
    name: 'Auth release gate — attempt 1',
    plan_id: 'plan-auth-release',
    status: 'failed',
    environment: 'staging',
    commit: '9f3c2ab',
    triggered_by: 'ci/nightly',
    started_at: '2026-12-15T09:12:00.000Z',
    finished_at: '2026-12-15T09:24:00.000Z',
    notes: 'MFA challenge failure blocks the release gate.',
    results: [
      {
        asset_id: 'asset-auth-login-api',
        status: 'passed',
        duration_ms: 1840,
        evidence: [{ kind: 'report', summary: 'All 12 contract cases passed.' }],
      },
      {
        asset_id: 'asset-auth-mfa-challenge',
        status: 'failed',
        duration_ms: 5320,
        evidence: [
          { kind: 'screenshot', summary: 'Challenge screen remains on spinner after SMS submit.' },
          { kind: 'trace', summary: 'Trace shows duplicate /mfa/verify call timing out after 5s.' },
        ],
      },
      {
        asset_id: 'asset-auth-session-refresh',
        status: 'passed',
        duration_ms: 920,
        evidence: [{ kind: 'report', summary: 'Token rotation and replay rejection passed.' }],
      },
      {
        asset_id: 'asset-auth-password-reset',
        status: 'passed',
        duration_ms: 4100,
        evidence: [{ kind: 'report', summary: 'Reset link, expiry and single-use checks passed.' }],
      },
    ],
  },
  {
    id: 'run-2026-12-16-01',
    name: 'Checkout hotfix verification',
    plan_id: 'plan-checkout-hotfix',
    status: 'passed',
    environment: 'staging',
    commit: 'a71be44',
    triggered_by: 'ci/pull_request',
    started_at: '2026-12-16T11:02:00.000Z',
    finished_at: '2026-12-16T11:15:00.000Z',
    notes: 'Hotfix scope covered by component regression and contract smoke selectors.',
    results: [
      {
        asset_id: 'asset-checkout-cart-totals',
        status: 'passed',
        duration_ms: 640,
        evidence: [{ kind: 'report', summary: '240 pricing matrix rows matched.' }],
      },
      {
        asset_id: 'asset-checkout-order-api',
        status: 'passed',
        duration_ms: 1210,
        evidence: [{ kind: 'report', summary: 'Order contract passed including idempotency key.' }],
      },
      {
        asset_id: 'asset-checkout-payment-sheet',
        status: 'passed',
        duration_ms: 8300,
        evidence: [
          { kind: 'screenshot', summary: 'All payment sheet states rendered as expected.' },
          { kind: 'trace', summary: 'Interaction trace shows no dropped frames.' },
        ],
      },
      {
        asset_id: 'asset-auth-login-api',
        status: 'passed',
        duration_ms: 1500,
        evidence: [{ kind: 'report', summary: 'Smoke login contract passed.' }],
      },
    ],
  },
  {
    id: 'run-2026-12-17-01',
    name: 'Payments canary gate',
    plan_id: 'plan-payments-canary',
    status: 'failed',
    environment: 'production-canary',
    commit: 'c9e0f10',
    triggered_by: 'deploy/canary',
    started_at: '2026-12-17T22:05:00.000Z',
    finished_at: '2026-12-17T22:19:00.000Z',
    notes: 'Refund ledger inconsistency is the top follow-up incident (PAY-412).',
    results: [
      {
        asset_id: 'asset-auth-session-refresh',
        status: 'passed',
        duration_ms: 990,
        evidence: [{ kind: 'report', summary: 'Session rotation under canary load passed.' }],
      },
      {
        asset_id: 'asset-payments-refund-ledger',
        status: 'failed',
        duration_ms: 7400,
        evidence: [
          { kind: 'log', summary: 'Ledger mismatch: refund amount duplicated for partial refunds.' },
          { kind: 'report', summary: 'Reconciliation diff shows 3 mismatched ledger rows.' },
        ],
      },
      {
        asset_id: 'asset-payments-webhook-retry',
        status: 'flaky',
        duration_ms: 3300,
        evidence: [
          {
            kind: 'trace',
            summary: 'Retry overlapped with manual replay; idempotency held but timing varied.',
          },
        ],
      },
    ],
  },
  {
    id: 'run-2026-12-18-01',
    name: 'Auth release gate — retry after MFA fix',
    plan_id: 'plan-auth-release',
    test_set_id: 'ts-smoke',
    status: 'passed',
    environment: 'staging',
    commit: 'b2d4f5a',
    triggered_by: 'ci/nightly',
    started_at: '2026-12-18T14:30:00.000Z',
    finished_at: '2026-12-18T14:41:00.000Z',
    notes: 'MFA timeout fix verified across the smoke set.',
    results: [
      {
        asset_id: 'asset-auth-login-api',
        status: 'passed',
        duration_ms: 1420,
        evidence: [{ kind: 'report', summary: 'Login smoke contract passed.' }],
      },
      {
        asset_id: 'asset-auth-mfa-challenge',
        status: 'passed',
        duration_ms: 4900,
        evidence: [{ kind: 'report', summary: 'MFA challenge completes; timeout regression fixed.' }],
      },
      {
        asset_id: 'asset-checkout-payment-sheet',
        status: 'passed',
        duration_ms: 8100,
        evidence: [{ kind: 'report', summary: 'Payment sheet states passed in smoke rerun.' }],
      },
      {
        asset_id: 'asset-checkout-order-api',
        status: 'passed',
        duration_ms: 1180,
        evidence: [{ kind: 'report', summary: 'Order creation contract passed.' }],
      },
    ],
  },
  {
    id: 'run-2026-12-19-01',
    name: 'Full regression sweep (in progress)',
    plan_id: 'plan-full-regression',
    status: 'running',
    environment: 'staging',
    commit: 'd14a9c7',
    triggered_by: 'ci/schedule',
    started_at: '2026-12-19T08:00:00.000Z',
    notes: 'Full sweep is still executing; only partial results are available.',
    results: [
      {
        asset_id: 'asset-web-design-tokens',
        status: 'passed',
        duration_ms: 310,
        evidence: [{ kind: 'report', summary: 'Token snapshot matches design source.' }],
      },
      {
        asset_id: 'asset-auth-login-api',
        status: 'passed',
        duration_ms: 1380,
        evidence: [{ kind: 'report', summary: 'Login contract passed in full sweep.' }],
      },
    ],
  },
];

function makeRunsAndEvidence() {
  const runs = [];
  const evidence = [];
  for (const spec of RUN_SPECS) {
    const runKey = spec.id.replace(/^run-/, '');
    const startedMs = Date.parse(spec.started_at);
    const results = [];
    spec.results.forEach((resultSpec, resultIndex) => {
      const assetShort = resultSpec.asset_id.replace(/^asset-/, '');
      const evidenceIds = [];
      resultSpec.evidence.forEach((item, evidenceIndex) => {
        const evidenceId = `ev-${runKey}-${assetShort}-${item.kind}`;
        const extension = KIND_EXTENSIONS[item.kind] ?? 'bin';
        const capturedAt = new Date(
          startedMs + (resultIndex + 1) * 60_000 + evidenceIndex * 15_000,
        ).toISOString();
        const uri = `artifacts/${spec.id}/${assetShort}/${item.kind}.${extension}`;
        evidence.push({
          id: evidenceId,
          run_id: spec.id,
          asset_id: resultSpec.asset_id,
          kind: item.kind,
          uri,
          captured_at: capturedAt,
          digest: digestOf(uri),
          summary: item.summary,
        });
        evidenceIds.push(evidenceId);
      });
      results.push({
        asset_id: resultSpec.asset_id,
        status: resultSpec.status,
        duration_ms: resultSpec.duration_ms,
        evidence: evidenceIds,
      });
    });
    const run = {
      id: spec.id,
      name: spec.name,
      plan_id: spec.plan_id,
    };
    if (spec.test_set_id) run.test_set_id = spec.test_set_id;
    run.status = spec.status;
    run.environment = spec.environment;
    run.commit = spec.commit;
    run.triggered_by = spec.triggered_by;
    run.started_at = spec.started_at;
    if (spec.finished_at) run.finished_at = spec.finished_at;
    run.results = results;
    if (spec.notes) run.notes = spec.notes;
    runs.push(run);
  }
  return { runs, evidence };
}

/**
 * Deterministic starter dataset used by `qa init` and by tests/fixtures.
 * All timestamps and digests are fixed so snapshots are reproducible.
 */
export function buildStarterData(options = {}) {
  const project = options.project ?? 'agentic-qa-skills';
  const { runs, evidence } = makeRunsAndEvidence();
  return {
    config: {
      schema_version: 1,
      project,
      description:
        'Sample QA knowledge base for the Agentic QA Skills Suite. Replace with your own assets, test sets, plans, runs and evidence.',
      dashboard: {
        title: 'Agentic QA Dashboard',
        subtitle: 'Deterministic QA assets, dynamic sets, plans and run health from qa-data/',
      },
    },
    assets: makeAssets(),
    testSets: makeTestSets(),
    testPlans: makeTestPlans(),
    testRuns: runs,
    evidence,
    snapshotCreatedAt: STARTER_SNAPSHOT_CREATED_AT,
  };
}
