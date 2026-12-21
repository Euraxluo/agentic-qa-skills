import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDashboardServer } from '../src/lib/dashboard-server.js';
import { installFakeDom } from './support/fake-dom.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function startDashboard(t, tag, storage) {
  const server = createDashboardServer({
    dataDir: path.join(ROOT, 'qa-data'),
    projectRoot: ROOT,
    version: '0.0.0-test',
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const dom = installFakeDom({ baseUrl: () => `http://127.0.0.1:${port}`, storage });
  t.after(async () => {
    dom.restore();
    await new Promise((resolve) => server.close(resolve));
  });
  // The query string makes each test load its own module instance, so the app
  // re-runs init() against this test's DOM.
  await import(`../dashboard/app.js?case=${tag}`);
  await dom.waitFor('kpi-grid');
  return dom;
}

test('index.html ships Chinese as the default language with a visible language switch', () => {
  const html = fs.readFileSync(path.join(ROOT, 'dashboard', 'index.html'), 'utf8');
  assert.match(html, /<html lang="zh-CN">/, 'the document declares Chinese by default');
  assert.match(html, /<title>QA 质量看板<\/title>/, 'the static title is Chinese');
  assert.match(html, /id="lang-button"/, 'a language switch button is present in the top bar');
  assert.match(html, /id="lang-button"[\s\S]{0,300}>\s*EN\s*</, 'the switch advertises the other language');
  assert.ok((html.match(/data-i18n=/g) ?? []).length >= 5, 'static text carries i18n keys');
  assert.match(html, /data-i18n="appTitle"/);
});

test('the dashboard defaults to zh and switches every visible text to en in place', async (t) => {
  const dom = await startDashboard(t, 'switch');

  // --- default: Chinese ------------------------------------------------------
  assert.equal(dom.storage.get('qa-dashboard-lang'), undefined, 'no language stored yet');
  assert.equal(dom.document.documentElement.lang, 'zh-CN');
  assert.equal(dom.node('dashboard-title').textContent, 'QA 质量看板');
  assert.equal(dom.node('nav').text(), 'QA 总览 需求与规则 场景 测试用例 测试集合 测试计划 测试运行 失败与缺陷 证据 风险与覆盖率 发布门禁 系统 / 开发者');
  assert.equal(dom.node('title-requirements').textContent, '需求与规则');
  assert.equal(dom.node('title-gate').textContent, '发布门禁');
  assert.equal(dom.node('refresh-button').textContent, '刷新');
  assert.equal(dom.node('auto-refresh-label').textContent, '自动刷新');
  assert.equal(dom.node('lang-button').textContent, 'EN');
  const zhKpi = dom.node('kpi-grid').text();
  assert.match(zhKpi, /测试资产/);
  assert.match(zhKpi, /高风险未覆盖/);
  const zhRequirements = dom.node('requirements-content').text();
  assert.match(zhRequirements, /需求与规则|ID 类别/);
  assert.match(zhRequirements, /业务规则/);
  assert.match(zhRequirements, /已评审/);
  assert.match(dom.node('gate-content').text(), /阻塞项/);

  const requestsBeforeToggle = dom.requests.length;

  // --- switch to English ----------------------------------------------------
  dom.node('lang-button').dispatch('click');

  assert.equal(dom.storage.get('qa-dashboard-lang'), 'en', 'the switch is persisted');
  assert.equal(dom.document.documentElement.lang, 'en');
  assert.equal(dom.node('dashboard-title').textContent, 'QA Quality Dashboard');
  assert.equal(
    dom.node('nav').text(),
    'QA overview Requirements & rules Scenarios Test cases Test sets Test plans Test runs Failures & defects Evidence Risk & coverage Release gate System / developer',
  );
  assert.equal(dom.node('title-requirements').textContent, 'Requirements & rules');
  assert.equal(dom.node('title-gate').textContent, 'Release gate');
  assert.equal(dom.node('refresh-button').textContent, 'Refresh');
  assert.equal(dom.node('auto-refresh-label').textContent, 'Auto refresh');
  assert.equal(dom.node('lang-button').textContent, '中文');
  assert.equal(dom.node('internal-summary').textContent, 'System / developer');

  const enKpi = dom.node('kpi-grid').text();
  assert.match(enKpi, /Test assets/);
  assert.match(enKpi, /High-risk uncovered/);
  assert.doesNotMatch(enKpi, /高风险未覆盖|测试资产/, 'no Chinese KPI text survives the switch');
  const enRequirements = dom.node('requirements-content').text();
  assert.match(enRequirements, /Requirement/);
  assert.match(enRequirements, /Business Rule|business rule/);
  assert.doesNotMatch(enRequirements, /需求|业务规则/, 'no Chinese table text survives the switch');
  const enFailures = dom.node('failures-content').text();
  assert.match(enFailures, /failure records/);
  assert.doesNotMatch(enFailures, /失败记录/);
  const enGate = dom.node('gate-content').text();
  assert.match(enGate, /Blockers|blocking/);
  assert.doesNotMatch(enGate, /阻塞项/);
  assert.match(dom.node('evidence-content').text(), /Run evidence records/);
  assert.match(dom.node('risk-content').text(), /Risk distribution/);
  assert.match(dom.node('coverage-content').text(), /Passing coverage by component/);
  assert.match(dom.node('scenarios-content').text(), /Scenario type|Derived from/);
  assert.match(dom.node('cases-content').text(), /Verified by/);
  assert.match(dom.node('sets-content').text(), /assets\b/);
  assert.match(dom.node('plans-content').text(), /resolved assets/);
  assert.match(dom.node('defects-content').text(), /Severity/);
  assert.equal(
    dom.requests.length,
    requestsBeforeToggle,
    'switching language must not refetch the API',
  );

  // --- back to Chinese, and the choice is remembered ------------------------
  dom.node('lang-button').dispatch('click');
  assert.equal(dom.storage.get('qa-dashboard-lang'), 'zh');
  assert.equal(dom.node('dashboard-title').textContent, 'QA 质量看板');
  assert.match(dom.node('kpi-grid').text(), /测试资产/);
});

test('the zh and en message catalogs declare the same keys', async (t) => {
  const dom = await startDashboard(t, 'catalogs');
  const { messages } = globalThis.window.qaDashboard;
  const zh = Object.keys(messages.zh).sort();
  const en = Object.keys(messages.en).sort();
  assert.deepEqual(en, zh, 'every message key must exist in both languages');
  for (const [key, value] of Object.entries(messages.zh)) {
    assert.ok(typeof value === 'string' && value.length > 0, `zh.${key} must be a non-empty string`);
  }
  for (const [key, value] of Object.entries(messages.en)) {
    assert.ok(typeof value === 'string' && value.length > 0, `en.${key} must be a non-empty string`);
  }
  // Placeholders must match between languages, otherwise interpolation breaks.
  for (const key of zh) {
    const zhVars = [...messages.zh[key].matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    const enVars = [...messages.en[key].matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    assert.deepEqual(enVars, zhVars, `placeholders differ for "${key}"`);
  }
  // The language switch is reachable through the diagnostics hook too.
  globalThis.window.qaDashboard.applyLanguage('en');
  assert.equal(dom.node('dashboard-title').textContent, 'QA Quality Dashboard');
  assert.equal(dom.storage.get('qa-dashboard-lang'), 'en');
});

test('a stored language is restored on load', async (t) => {
  const server = createDashboardServer({
    dataDir: path.join(ROOT, 'qa-data'),
    projectRoot: ROOT,
    version: '0.0.0-test',
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const storage = new Map([['qa-dashboard-lang', 'en']]);
  const dom = installFakeDom({ baseUrl: () => `http://127.0.0.1:${port}`, storage });
  t.after(async () => {
    dom.restore();
    await new Promise((resolve) => server.close(resolve));
  });
  await import('../dashboard/app.js?case=stored-lang');
  await dom.waitFor('kpi-grid');

  assert.equal(dom.document.documentElement.lang, 'en');
  assert.equal(dom.node('dashboard-title').textContent, 'QA Quality Dashboard');
  assert.match(dom.node('kpi-grid').text(), /Test assets/);
  assert.equal(dom.node('lang-button').textContent, '中文');
});
