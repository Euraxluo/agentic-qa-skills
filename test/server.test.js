import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../src/lib/dashboard-server.js';
import { materializeStarterData } from '../src/lib/fixtures.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DASHBOARD_DIR = path.join(ROOT, 'dashboard');

async function startTempServer(prefix = 'qa-server-') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dataDir = path.join(root, 'qa-data');
  materializeStarterData(dataDir, { project: 'server-test' });
  // The QA asset corpus is what the domain endpoints read; it is not part of the
  // starter dataset (which only scaffolds the execution collections).
  fs.cpSync(path.join(ROOT, 'qa-data', 'envelope'), path.join(dataDir, 'envelope'), {
    recursive: true,
  });
  const started = await startServer({
    dataDir,
    dashboardDir: DASHBOARD_DIR,
    projectRoot: root,
    version: '0.1.0-test',
    host: '127.0.0.1',
    port: 0,
  });
  return { root, dataDir, started };
}

function rawStatus(port, rawPath) {
  return new Promise((resolve, reject) => {
    const request = http.request(
      { host: '127.0.0.1', port, path: rawPath, method: 'GET' },
      (response) => {
        response.resume();
        response.on('end', () => resolve(response.statusCode));
      },
    );
    request.on('error', reject);
    request.end();
  });
}

test('dashboard serves the static UI and JSON API', async (t) => {
  const { started } = await startTempServer();
  t.after(() => started.close());
  const { url } = started;

  // Static UI
  const indexResponse = await fetch(`${url}/`);
  assert.equal(indexResponse.status, 200);
  assert.match(indexResponse.headers.get('content-type'), /text\/html/);
  assert.match(indexResponse.headers.get('content-security-policy'), /default-src 'self'/);
  const html = await indexResponse.text();
  assert.match(html, /id="kpi-grid"/);
  assert.match(html, /styles\.css/);
  assert.match(html, /app\.js/);

  const cssResponse = await fetch(`${url}/styles.css`);
  assert.equal(cssResponse.status, 200);
  assert.match(cssResponse.headers.get('content-type'), /text\/css/);
  assert.match(await cssResponse.text(), /--accent/);

  const jsResponse = await fetch(`${url}/app.js`);
  assert.equal(jsResponse.status, 200);
  assert.match(jsResponse.headers.get('content-type'), /text\/javascript/);
  const js = await jsResponse.text();
  // The default home is fed by QA domain endpoints, not by the skill registry.
  assert.match(js, /\/api\/overview/);
  assert.match(js, /\/api\/validate/);
  assert.match(js, /\/api\/requirements/);
  assert.match(js, /\/api\/gate/);
  assert.match(js, /\/api\/internal\/skills/);

  const staticMiss = await fetch(`${url}/does-not-exist.css`);
  assert.equal(staticMiss.status, 404);

  // Health
  const health = await (await fetch(`${url}/api/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.service, 'agentic-qa-skills');
  assert.equal(health.version, '0.1.0-test');
  assert.equal(health.data_dir_exists, true);

  // Summary
  const summaryResponse = await fetch(`${url}/api/summary`);
  assert.equal(summaryResponse.status, 200);
  assert.equal(summaryResponse.headers.get('cache-control'), 'no-store');
  const summary = await summaryResponse.json();
  assert.equal(summary.project, 'server-test');
  assert.equal(summary.totals.assets, 16);
  assert.equal(summary.coverage.overall_percent, 50);
  assert.equal(summary.risk.high_risk_uncovered, 2);
  assert.equal(summary.failures.open, 2);
  assert.equal(summary.test_sets.total, 5);
  assert.equal(summary.plans.total, 4);
  assert.equal(summary.snapshots.latest.reproducible, true);
  assert.equal(typeof summary.generated_at, 'string');
  assert.equal(summary.dashboard.title, 'Agentic QA Dashboard');

  // QA domain endpoints (what the dashboard home reads)
  const overview = await (await fetch(`${url}/api/overview`)).json();
  assert.equal(overview.project, 'server-test');
  assert.equal(overview.totals.assets, 16);
  assert.equal(overview.objects.requirements, 2);
  assert.equal(overview.objects.scenarios, 3);
  assert.equal(overview.objects.cases, 3);
  assert.equal(overview.objects.defects, 1);
  assert.equal(overview.requirement_coverage.covered, 2);
  assert.equal(overview.requirement_coverage.coverage_percent, 100);
  assert.equal(overview.gate.passed, false);
  assert.equal(overview.gate.blockers.length, 2);
  assert.equal(typeof overview.generated_at, 'string');

  const requirements = await (await fetch(`${url}/api/requirements`)).json();
  assert.equal(requirements.count, 2);
  assert.ok(requirements.items.every((item) => item.covered));
  assert.deepEqual(
    requirements.items.map((item) => item.kind).sort(),
    ['business_rule', 'requirement'],
  );
  const gapOnly = await (await fetch(`${url}/api/requirements?gap=true`)).json();
  assert.equal(gapOnly.count, 0);
  const requirement = await (await fetch(`${url}/api/requirements/req-mfa-challenge-timeout`)).json();
  assert.equal(requirement.asset_id, 'req-mfa-challenge-timeout');
  assert.equal((await fetch(`${url}/api/requirements/req-ghost`)).status, 404);

  const scenarios = await (await fetch(`${url}/api/scenarios`)).json();
  assert.equal(scenarios.count, 3);
  const boundaryScenario = scenarios.items.find(
    (item) => item.asset_id === 'scn-mfa-challenge-expires-at-boundary',
  );
  assert.deepEqual(boundaryScenario.derived_from, ['rule-mfa-challenge-window']);
  assert.equal(boundaryScenario.test_cases.length, 2);

  const cases = await (await fetch(`${url}/api/cases`)).json();
  assert.equal(cases.count, 3);
  const testCases = await (await fetch(`${url}/api/cases?kind=test_case`)).json();
  assert.equal(testCases.count, 2);
  assert.equal((await fetch(`${url}/api/cases/script-mfa-challenge-expired-api`)).status, 200);

  const failures = await (await fetch(`${url}/api/failures`)).json();
  assert.equal(failures.total, 3);
  assert.equal(failures.open, 2);
  assert.equal(failures.defects.length, 1);
  const openFailures = await (await fetch(`${url}/api/failures?open=true`)).json();
  assert.equal(openFailures.count, 2);
  assert.ok(openFailures.items.every((item) => item.is_latest));

  const risk = await (await fetch(`${url}/api/risk`)).json();
  assert.equal(risk.status, 'fail');
  assert.equal(risk.risk.high_risk_uncovered, 2);
  assert.equal(risk.coverage.overall_percent, 50);
  assert.equal(risk.requirements.coverage_percent, 100);

  const gate = await (await fetch(`${url}/api/gate`)).json();
  assert.equal(gate.passed, false);
  assert.equal(gate.status, 'fail');
  assert.equal(gate.summary.total, 7);
  assert.deepEqual(
    gate.checks.filter((item) => item.status === 'fail').map((item) => item.id),
    ['no-open-failures', 'high-risk-covered'],
  );

  const sets = await (await fetch(`${url}/api/sets`)).json();
  assert.equal(sets.count, 5);
  const setsResolved = await (
    await fetch(`${url}/api/sets/ts-component-regression/resolve?component=auth-service`)
  ).json();
  assert.equal(setsResolved.count, 3);

  const evidenceAssets = await (await fetch(`${url}/api/evidence-assets`)).json();
  assert.equal(evidenceAssets.count, 2);

  // Internal (developer) namespace keeps the skill registry out of the home API
  const internalSkills = await (await fetch(`${url}/api/internal/skills`)).json();
  assert.equal(internalSkills.bundles.length, 9);
  const internalEcosystem = await (await fetch(`${url}/api/internal/ecosystem`)).json();
  assert.equal(internalEcosystem.health.runtime_evidence.status, 'NOT_RUN');
  assert.equal((await fetch(`${url}/api/internal/unknown`)).status, 404);

  // Assets
  const smoke = await (await fetch(`${url}/api/assets?tag=smoke`)).json();
  assert.equal(smoke.count, 4);
  assert.equal(smoke.total, 16);
  assert.ok(smoke.items.every((item) => item.tags.includes('smoke')));

  const critical = await (await fetch(`${url}/api/assets?risk=critical`)).json();
  assert.equal(critical.count, 3);

  const tagIntersection = await (await fetch(`${url}/api/assets?tags=auth,smoke`)).json();
  assert.deepEqual(
    tagIntersection.items.map((item) => item.id),
    ['asset-auth-login-api', 'asset-auth-mfa-challenge'],
  );

  const search = await (await fetch(`${url}/api/assets?q=refund`)).json();
  assert.deepEqual(
    search.items.map((item) => item.id),
    ['asset-payments-refund-ledger'],
  );

  const singleAsset = await (await fetch(`${url}/api/assets/asset-auth-login-api`)).json();
  assert.equal(singleAsset.latest_result.status, 'passed');
  assert.equal(singleAsset.latest_result.run_id, 'run-2026-12-19-01');
  assert.equal((await fetch(`${url}/api/assets/asset-ghost`)).status, 404);

  // Test sets
  const testSets = await (await fetch(`${url}/api/test-sets`)).json();
  assert.equal(testSets.count, 5);
  const regression = testSets.items.find((item) => item.id === 'ts-component-regression');
  assert.equal(regression.selector_description, 'related_component=checkout-web & tags=[regression] & none(lifecycle_status=archived)');
  assert.equal(regression.resolution.count, 2);
  assert.equal(regression.resolution.params.component, 'checkout-web');
  const dynamicTags = testSets.items.find((item) => item.id === 'ts-dynamic-tagged');
  assert.equal(dynamicTags.resolution.count, 2);
  assert.equal(dynamicTags.resolution.selector_description, 'tags=[contract, smoke] & lifecycle_status=active');

  const authRegression = await (
    await fetch(`${url}/api/test-sets/ts-component-regression/resolve?component=auth-service`)
  ).json();
  assert.equal(authRegression.ok, true);
  assert.equal(authRegression.count, 3);
  assert.deepEqual(authRegression.ids, [
    'asset-auth-login-api',
    'asset-auth-password-reset',
    'asset-auth-session-refresh',
  ]);

  const arrayParam = await (
    await fetch(
      `${url}/api/test-sets/ts-dynamic-tagged/resolve?requiredTags=${encodeURIComponent('["contract","smoke"]')}`,
    )
  ).json();
  assert.equal(arrayParam.count, 2);

  assert.equal((await fetch(`${url}/api/test-sets/ts-ghost/resolve`)).status, 404);
  const unknownAction = await fetch(`${url}/api/test-sets/ts-smoke/explode`);
  assert.equal(unknownAction.status, 404);
  assert.equal((await unknownAction.json()).error, 'not_found');

  // Plans
  const plans = await (await fetch(`${url}/api/plans`)).json();
  assert.equal(plans.count, 4);
  const authPlan = plans.items.find((item) => item.id === 'plan-auth-release');
  assert.equal(authPlan.resolution.ok, true);
  assert.equal(authPlan.resolution.count, 8);

  const authPlanResolved = await (
    await fetch(`${url}/api/plans/plan-auth-release/resolve?component=auth-service`)
  ).json();
  assert.equal(authPlanResolved.count, 8);
  assert.equal(authPlanResolved.ok, true);

  const overriddenHotfix = await (
    await fetch(`${url}/api/plans/plan-checkout-hotfix/resolve?component=auth-service`)
  ).json();
  assert.equal(overriddenHotfix.count, 5);
  assert.equal(overriddenHotfix.ok, false);
  const requireAssetGate = overriddenHotfix.gates.find((gate) => gate.type === 'require_asset');
  assert.equal(requireAssetGate.passed, false);
  assert.equal((await fetch(`${url}/api/plans/plan-ghost/resolve`)).status, 404);

  // Runs, evidence, snapshots, validate
  const runs = await (await fetch(`${url}/api/runs`)).json();
  assert.equal(runs.count, 5);
  assert.equal(runs.items[4].id, 'run-2026-12-19-01');
  const runDetail = await (await fetch(`${url}/api/runs/run-2026-12-15-01`)).json();
  assert.equal(runDetail.status, 'failed');
  assert.equal((await fetch(`${url}/api/runs/run-ghost`)).status, 404);

  const evidence = await (await fetch(`${url}/api/evidence`)).json();
  assert.equal(evidence.count, 20);
  assert.equal((await fetch(`${url}/api/evidence/ev-ghost`)).status, 404);

  const snapshots = await (await fetch(`${url}/api/snapshots`)).json();
  assert.equal(snapshots.count, 1);
  assert.equal(snapshots.items[0].reproducible, true);
  assert.deepEqual(snapshots.items[0].issues, []);

  const validateReport = await (await fetch(`${url}/api/validate`)).json();
  assert.equal(validateReport.ok, true);
  assert.deepEqual(validateReport.errors, []);
  assert.equal(validateReport.checked.assets, 16);
  assert.equal(validateReport.checked.skills, 0);

  // Error handling and method restrictions
  const unknownApi = await fetch(`${url}/api/unknown`);
  assert.equal(unknownApi.status, 404);
  assert.equal((await unknownApi.json()).error, 'not_found');

  const postResponse = await fetch(`${url}/api/summary`, { method: 'POST' });
  assert.equal(postResponse.status, 405);

  const headResponse = await fetch(`${url}/api/health`, { method: 'HEAD' });
  assert.equal(headResponse.status, 200);
  assert.equal(await headResponse.text(), '');

  const traversalStatus = await rawStatus(started.port, '/..%2f..%2fpackage.json');
  assert.ok(traversalStatus === 403 || traversalStatus === 404, `unexpected status ${traversalStatus}`);
});

test('server reports missing data directory without crashing', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-server-missing-'));
  const started = await startServer({
    dataDir: path.join(root, 'qa-data'),
    dashboardDir: DASHBOARD_DIR,
    projectRoot: root,
    version: '0.1.0-test',
    host: '127.0.0.1',
    port: 0,
  });
  t.after(() => started.close());

  const summaryResponse = await fetch(`${started.url}/api/summary`);
  assert.equal(summaryResponse.status, 503);
  const summaryBody = await summaryResponse.json();
  assert.equal(summaryBody.error, 'data_dir_missing');

  const health = await (await fetch(`${started.url}/api/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.data_dir_exists, false);

  const indexResponse = await fetch(`${started.url}/`);
  assert.equal(indexResponse.status, 200);
});
