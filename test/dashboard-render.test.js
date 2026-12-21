import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDashboardServer } from '../src/lib/dashboard-server.js';
import { installFakeDom } from './support/fake-dom.js';

/**
 * Renders the dashboard's app.js against a live server with a minimal DOM shim.
 * It is not a browser, but it does exercise every render function against the
 * real API payloads, which is where the panels actually break.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Import the dashboard app as a fresh module instance (the query string is a
 * distinct module URL) so each test gets its own DOM and its own state.
 */
let importCounter = 0;
async function loadDashboardApp() {
  importCounter += 1;
  await import(`../dashboard/app.js?case=${importCounter}`);
}

test('the dashboard home renders the QA domain panels and no skill panel', async (t) => {
  const server = createDashboardServer({
    dataDir: path.join(ROOT, 'qa-data'),
    projectRoot: ROOT,
    version: '0.0.0-test',
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const dom = installFakeDom({ baseUrl: () => `http://127.0.0.1:${port}` });
  t.after(async () => {
    dom.restore();
    await new Promise((resolve) => server.close(resolve));
  });

  await loadDashboardApp();

  // --- Home: QA overview ----------------------------------------------------
  const kpis = await dom.waitFor('kpi-grid');
  const kpiText = kpis.text();
  assert.match(kpiText, /测试资产/);
  assert.match(kpiText, /高风险未覆盖/);
  assert.match(kpiText, /发布门禁/);
  assert.equal(kpis.children.length, 7, 'overview KPI cards');
  assert.doesNotMatch(
    kpiText,
    /技能|skill/i,
    'the default home must not show a skills KPI card',
  );

  const requirements = await dom.waitFor('requirements-content');
  assert.match(requirements.text(), /req-mfa-challenge-timeout/);
  assert.match(requirements.text(), /业务规则/);
  assert.match(dom.node('requirements-count').text(), /2 \/ 2/);

  const scenarios = await dom.waitFor('scenarios-content');
  assert.match(scenarios.text(), /scn-mfa-challenge-expires-at-boundary/);
  assert.match(scenarios.text(), /rule-mfa-challenge-window/);

  const cases = await dom.waitFor('cases-content');
  assert.match(cases.text(), /tc-mfa-challenge-expired-api/);
  assert.match(cases.text(), /script-mfa-challenge-expired-api/);

  const sets = await dom.waitFor('sets-content');
  assert.match(sets.text(), /ts-component-regression/);
  assert.match(sets.text(), /related_component=checkout-web/);

  const plans = await dom.waitFor('plans-content');
  assert.match(plans.text(), /plan-auth-release/);
  assert.match(plans.text(), /require_evidence/);

  const runs = await dom.waitFor('runs-content');
  assert.match(runs.text(), /run-2026-12-19-01/);
  assert.match(dom.node('runs-count').text(), /5 条运行记录/);

  const failures = await dom.waitFor('failures-content');
  assert.match(failures.text(), /asset-payments-refund-ledger/);
  assert.match(failures.text(), /resolved-since|期间已解决/);
  const defects = await dom.waitFor('defects-content');
  assert.match(defects.text(), /def-mfa-expired-boundary-off-by-one/);

  const evidence = await dom.waitFor('evidence-content');
  assert.match(evidence.text(), /ev-2026-12-17-01-payments-refund-ledger-log/);
  assert.match(evidence.text(), /evd-2026-12-19-mfa-boundary-log/);

  const risk = await dom.waitFor('risk-content');
  assert.match(risk.text(), /asset-payments-webhook-retry/);
  assert.match(risk.text(), /未覆盖的高风险资产（2）/);

  const coverage = await dom.waitFor('coverage-content');
  assert.match(coverage.text(), /50%/);
  assert.match(coverage.text(), /auth-service/);

  const gate = await dom.waitFor('gate-content');
  const gateText = gate.text();
  assert.match(gateText, /qa-data-valid/);
  assert.match(gateText, /No open failures/);
  assert.match(gateText, /阻塞项/);

  const validation = await dom.waitFor('validation-content');
  assert.match(validation.text(), /通过|校验/);

  // --- Internal area must NOT be loaded for the default home -----------------
  assert.ok(
    !dom.requests.some((url) => url.includes('/api/internal/')),
    `internal APIs must not be requested before the system area is opened: ${dom.requests.join(', ')}`,
  );
  assert.ok(
    !dom.requests.includes('/api/skills') && !dom.requests.includes('/api/ecosystem'),
    'the legacy skill endpoints are not part of the default home payload',
  );
  assert.doesNotMatch(
    dom.node('registry-content').text(),
    /qa-[a-z-]+\//,
    'no skill rows are rendered before the system area is expanded',
  );
});

test('index.html keeps the skill registry inside a collapsed developer area', () => {
  const html = fs.readFileSync(path.join(ROOT, 'dashboard', 'index.html'), 'utf8');
  for (const id of [
    'kpi-grid',
    'requirements-content',
    'scenarios-content',
    'cases-content',
    'sets-content',
    'plans-content',
    'runs-content',
    'failures-content',
    'defects-content',
    'evidence-content',
    'risk-content',
    'coverage-content',
    'gate-content',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `dashboard/index.html is missing id="${id}"`);
  }

  const detailsStart = html.indexOf('<details');
  const detailsOpen = html.slice(detailsStart, html.indexOf('>', detailsStart));
  assert.ok(detailsStart > 0, 'the internal panels live in a <details> element');
  assert.ok(!/\sopen(\s|=|>)/.test(detailsOpen), '<details> must be collapsed by default');
  const detailsEnd = html.indexOf('</details>', detailsStart);
  for (const id of ['registry-content', 'contracts-content', 'evals-content', 'workflows-content']) {
    const position = html.indexOf(`id="${id}"`);
    assert.ok(
      position > detailsStart && position < detailsEnd,
      `id="${id}" must be inside the collapsed developer area`,
    );
  }
  assert.ok(html.includes('/api/internal/skills'), 'the footer documents the internal API namespace');
});

test('the internal panels render only after the developer area is expanded', async (t) => {
  const server = createDashboardServer({
    dataDir: path.join(ROOT, 'qa-data'),
    projectRoot: ROOT,
    version: '0.0.0-test',
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const dom = installFakeDom({ baseUrl: () => `http://127.0.0.1:${port}` });
  t.after(async () => {
    dom.restore();
    await new Promise((resolve) => server.close(resolve));
  });

  await loadDashboardApp();
  await dom.waitFor('kpi-grid');

  const panel = dom.node('internal-panel');
  panel.open = true;
  panel.dispatch('toggle');

  const registry = await dom.waitFor('registry-content', (node) =>
    /qa-requirement-intelligence/.test(node.text()),
  );
  assert.match(dom.node('registry-count').text(), /9 .* 28 .* 65/);
  const registryText = registry.text();
  assert.match(registryText, /qa-requirement-intelligence\/requirement-decomposition/);
  assert.match(registryText, /propose: requirement/);
  assert.match(dom.node('title-registry').text(), /技能注册表/);

  const contracts = await dom.waitFor('contracts-content', (node) => /1\.0\.0/.test(node.text()));
  assert.match(contracts.text(), /12 /);

  const evals = await dom.waitFor('evals-content', (node) => /oracle: static_only/.test(node.text()));
  const evalsText = evals.text();
  assert.match(evalsText, /65 个 eval 用例通过确定性静态检查/);
  assert.match(evalsText, /oracle: static_only/);
  assert.match(evalsText, /运行时证据: NOT_RUN/);

  const workflows = await dom.waitFor('workflows-content', (node) =>
    /Requirement to QA Assets/.test(node.text()),
  );
  assert.match(workflows.text(), /Asset Governor/);

  const traceability = await dom.waitFor('traceability-content', (node) =>
    /req-mfa-challenge-timeout/.test(node.text()),
  );
  assert.match(traceability.text(), /100%/);

  const license = await dom.waitFor('license-content', (node) =>
    /PolyForm Noncommercial/.test(node.text()),
  );
  assert.match(license.text(), /MIT/);

  assert.ok(
    dom.requests.some((url) => url === '/api/internal/skills'),
    'the internal namespace is used for the developer area',
  );
});
