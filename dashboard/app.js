const elements = {
  title: document.getElementById('dashboard-title'),
  subtitle: document.getElementById('dashboard-subtitle'),
  validationPill: document.getElementById('validation-pill'),
  updatedAt: document.getElementById('updated-at'),
  autoRefresh: document.getElementById('auto-refresh'),
  refreshButton: document.getElementById('refresh-button'),
  themeButton: document.getElementById('theme-button'),
  errorBanner: document.getElementById('error-banner'),
  kpiGrid: document.getElementById('kpi-grid'),
  riskContent: document.getElementById('risk-content'),
  coverageContent: document.getElementById('coverage-content'),
  runsContent: document.getElementById('runs-content'),
  testSetsContent: document.getElementById('test-sets-content'),
  plansContent: document.getElementById('plans-content'),
  failuresContent: document.getElementById('failures-content'),
  validationContent: document.getElementById('validation-content'),
  snapshotsContent: document.getElementById('snapshots-content'),
  registryContent: document.getElementById('registry-content'),
  registryCount: document.getElementById('registry-count'),
  contractsContent: document.getElementById('contracts-content'),
  evalsContent: document.getElementById('evals-content'),
  workflowsContent: document.getElementById('workflows-content'),
  traceabilityContent: document.getElementById('traceability-content'),
  licenseContent: document.getElementById('license-content'),
  assetsCount: document.getElementById('assets-count'),
  assetSearch: document.getElementById('asset-search'),
  assetType: document.getElementById('asset-type'),
  assetLifecycle: document.getElementById('asset-lifecycle'),
  assetRisk: document.getElementById('asset-risk'),
  assetClear: document.getElementById('asset-clear'),
  assetsTableWrap: document.getElementById('assets-table-wrap'),
  toast: document.getElementById('toast'),
};

const state = {
  summary: null,
  validation: null,
  ecosystem: null,
  assets: [],
  snapshots: [],
  loading: false,
  assetFilters: { q: '', type: '', lifecycle: '', risk: '' },
  filterOptionsInitialized: false,
  toastTimer: null,
};

const REFRESH_INTERVAL_MS = 20000;
const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/* ---------- DOM helpers ---------- */

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  appendChildren(node, children);
  return node;
}

function appendChildren(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

function pill(text, tone = 'neutral') {
  return el('span', { class: 'pill', dataset: { tone }, text: String(text) });
}

function label(value) {
  return String(value ?? 'unknown')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return dateTimeFormatter.format(date);
}

function runTone(status) {
  return (
    {
      passed: 'success',
      failed: 'danger',
      running: 'info',
      blocked: 'warning',
      cancelled: 'neutral',
    }[status] ?? 'neutral'
  );
}

function resultTone(status) {
  return (
    {
      passed: 'success',
      failed: 'danger',
      flaky: 'purple',
      blocked: 'warning',
      skipped: 'neutral',
      not_executed: 'neutral',
      not_run: 'neutral',
    }[status] ?? 'neutral'
  );
}

function riskTone(level) {
  return (
    { critical: 'danger', high: 'warning', medium: 'info', low: 'neutral' }[level] ?? 'neutral'
  );
}

function lifecycleTone(status) {
  return (
    { active: 'success', proposed: 'info', deprecated: 'warning', archived: 'neutral' }[status] ??
    'neutral'
  );
}

function buildTable(columns, rows, caption = '') {
  const table = el('table', {
    class: 'data-table',
    ...(caption ? { 'aria-label': caption } : {}),
  });
  const headRow = el('tr');
  for (const column of columns) headRow.append(el('th', { scope: 'col', text: column.header }));
  table.append(el('thead', {}, headRow));
  const body = el('tbody');
  for (const row of rows) {
    const tr = el('tr');
    for (const column of columns) {
      const td = el('td');
      const content = column.cell(row);
      if (content instanceof Node) td.append(content);
      else td.textContent = content ?? '—';
      tr.append(td);
    }
    body.append(tr);
  }
  table.append(body);
  return el('div', { class: 'table-wrap' }, table);
}

function barList(entries, options = {}) {
  const { max = null, toneFor = () => 'accent' } = options;
  const peak = max ?? Math.max(1, ...entries.map(([, value]) => Number(value) || 0));
  return el(
    'div',
    { class: 'bars' },
    entries.map(([name, value]) => {
      const numeric = Number(value) || 0;
      const width = peak > 0 ? Math.max(0, Math.min(100, (numeric / peak) * 100)) : 0;
      return el(
        'div',
        { class: 'bar-row' },
        el('span', { class: 'bar-label', text: label(name) }),
        el(
          'span',
          { class: 'bar-track', 'aria-hidden': 'true' },
          el('span', {
            class: 'bar-fill',
            dataset: { tone: toneFor(name, numeric) },
            style: { width: `${width}%` },
          }),
        ),
        el('span', { class: 'bar-value', text: String(numeric) }),
      );
    }),
  );
}

function statRow(name, value) {
  return el(
    'div',
    { class: 'stat-row' },
    el('span', { class: 'stat-name', text: name }),
    el('span', { class: 'stat-value', text: value }),
  );
}

function miniStat(name, value, tone = 'neutral') {
  return el(
    'div',
    { class: 'mini-stat', dataset: { tone } },
    el('span', { class: 'mini-stat-value', text: String(value) }),
    el('span', { class: 'mini-stat-label', text: name }),
  );
}

/* ---------- Rendering ---------- */

function renderHeader(summary, validation) {
  const dashboard = summary.dashboard ?? {};
  const title = dashboard.title ?? 'Agentic QA Dashboard';
  const subtitle = dashboard.subtitle ?? summary.description ?? 'QA data overview';
  elements.title.textContent = title;
  elements.subtitle.textContent = `${summary.project ?? 'unnamed project'} — ${subtitle}`;
  document.title = `${title} · ${summary.project ?? 'QA'}`;
  if (validation) {
    elements.validationPill.dataset.tone = validation.ok ? 'success' : 'danger';
    elements.validationPill.textContent = validation.ok
      ? `Validation OK${validation.warnings.length ? ` · ${validation.warnings.length} warnings` : ''}`
      : `Validation failed · ${validation.errors.length} errors`;
  }
  elements.updatedAt.textContent = summary.generated_at
    ? `Updated ${formatTime(summary.generated_at)}`
    : '';
}

function renderKpis(summary) {
  const cards = [
    {
      label: 'QA assets',
      value: summary.totals.assets,
      sub: `active ${summary.assets.active} · proposed ${summary.assets.proposed} · deprecated ${summary.assets.deprecated}`,
    },
    {
      label: 'Overall coverage',
      value: `${summary.coverage.overall_percent}%`,
      sub: `${summary.coverage.passing_assets}/${summary.coverage.tracked_assets} passing latest result`,
      tone:
        summary.coverage.overall_percent >= 80
          ? 'success'
          : summary.coverage.overall_percent >= 50
            ? 'info'
            : 'warning',
    },
    {
      label: 'High-risk uncovered',
      value: summary.risk.high_risk_uncovered,
      sub: `of ${summary.risk.high_risk_total} critical/high assets`,
      tone: summary.risk.high_risk_uncovered > 0 ? 'danger' : 'success',
    },
    {
      label: 'Latest run',
      valueNode: summary.runs.latest
        ? pill(summary.runs.latest.status, runTone(summary.runs.latest.status))
        : null,
      value: '—',
      sub: summary.runs.latest
        ? `${summary.runs.latest.id} · ${summary.runs.latest.environment ?? 'unknown env'}`
        : 'No runs recorded',
    },
    {
      label: 'Open failures',
      value: summary.failures.open,
      sub: `${summary.failures.total} failure records incl. resolved`,
      tone: summary.failures.open > 0 ? 'danger' : 'success',
    },
    {
      label: 'Dynamic sets · plans',
      value: `${summary.test_sets.total} · ${summary.plans.total}`,
      sub: `${summary.test_sets.items.filter((item) => item.ok).length}/${summary.test_sets.total} sets resolve · ${summary.plans.items.filter((plan) => plan.ok).length}/${summary.plans.total} plans ok`,
    },
  ];

  elements.kpiGrid.replaceChildren(
    ...cards.map((card) =>
      el(
        'article',
        { class: 'kpi', dataset: card.tone ? { tone: card.tone } : {} },
        el('span', { class: 'kpi-label', text: card.label }),
        card.valueNode instanceof Node
          ? el('div', { class: 'kpi-value' }, card.valueNode)
          : el('span', { class: 'kpi-value', text: String(card.value) }),
        el('span', { class: 'kpi-sub', text: card.sub }),
      ),
    ),
  );
}

function renderRisk(summary) {
  const risk = summary.risk;
  const distribution = risk.distribution ?? {};
  const riskBars = barList(
    [
      ['critical', distribution.critical ?? 0],
      ['high', distribution.high ?? 0],
      ['medium', distribution.medium ?? 0],
      ['low', distribution.low ?? 0],
    ],
    { toneFor: (name) => riskTone(name) },
  );

  const uncovered = risk.uncovered.length
    ? el(
        'ul',
        { class: 'asset-list' },
        risk.uncovered.map((asset) =>
          el(
            'li',
            { class: 'asset-row' },
            el(
              'div',
              { class: 'asset-main' },
              el('span', { class: 'asset-name', text: asset.name }),
              el('code', { class: 'asset-id', text: asset.id }),
            ),
            el(
              'div',
              { class: 'asset-meta' },
              pill(label(asset.risk_level), riskTone(asset.risk_level)),
              pill(label(asset.latest_status), resultTone(asset.latest_status)),
              el('span', {
                class: 'muted small',
                text: `${asset.related_component}${asset.latest_run_id ? ` · ${asset.latest_run_id}` : ''}`,
              }),
            ),
          ),
        ),
      )
    : el('p', { class: 'empty', text: 'No uncovered high-risk assets. Nice.' });

  elements.riskContent.replaceChildren(
    el('h3', { class: 'subhead', text: 'Risk distribution' }),
    riskBars,
    el('h3', {
      class: 'subhead',
      text: `Uncovered high-risk assets (${risk.high_risk_uncovered})`,
    }),
    uncovered,
  );
}

function renderCoverage(summary) {
  const coverage = summary.coverage;
  const percentValue = Math.max(0, Math.min(100, Number(coverage.overall_percent) || 0));
  const ring = el(
    'div',
    {
      class: 'ring',
      role: 'img',
      'aria-label': `Overall coverage ${coverage.overall_percent}%`,
    },
    el(
      'div',
      { class: 'ring-inner' },
      el('span', { class: 'ring-value', text: `${coverage.overall_percent}%` }),
      el('span', { class: 'ring-label', text: 'overall' }),
    ),
  );
  ring.style.setProperty('--value', `${percentValue * 3.6}deg`);

  const stats = el(
    'div',
    { class: 'stat-list' },
    statRow('Tracked assets', String(coverage.tracked_assets)),
    statRow('Executed', `${coverage.executed_assets} (${coverage.executed_percent}%)`),
    statRow('Passing latest result', `${coverage.passing_assets} (${coverage.overall_percent}%)`),
    statRow('Pass rate of executed', `${coverage.pass_rate_percent}%`),
    statRow('Not executed', String(coverage.not_executed_assets)),
  );

  const componentBars = el(
    'div',
    { class: 'bars' },
    coverage.by_component.map((component) =>
      el(
        'div',
        { class: 'bar-row bar-row-wide' },
        el('span', { class: 'bar-label', text: component.component }),
        el(
          'span',
          { class: 'bar-track', 'aria-hidden': 'true' },
          el('span', {
            class: 'bar-fill',
            dataset: {
              tone:
                component.percent >= 80
                  ? 'success'
                  : component.percent >= 50
                    ? 'accent'
                    : 'warning',
            },
            style: { width: `${Math.max(0, Math.min(100, component.percent))}%` },
          }),
        ),
        el('span', { class: 'bar-value', text: `${component.passing}/${component.total}` }),
      ),
    ),
  );

  const lifecycleChips = el(
    'div',
    { class: 'chip-row' },
    Object.entries(summary.assets.byLifecycle ?? {}).map(([lifecycle, count]) =>
      el('span', { class: 'chip', text: `${label(lifecycle)} ${count}` }),
    ),
  );

  elements.coverageContent.replaceChildren(
    el('div', { class: 'coverage-summary' }, ring, stats),
    el('h3', { class: 'subhead', text: 'Passing coverage by component' }),
    componentBars,
    el('h3', { class: 'subhead', text: 'Lifecycle distribution' }),
    lifecycleChips,
  );
}

function renderRuns(summary) {
  const runs = summary.runs;
  const nodes = [];

  if (runs.latest) {
    const latest = runs.latest;
    const counts = latest.result_counts ?? {};
    const countChips = Object.entries(counts)
      .filter(([, value]) => value > 0)
      .map(([status, value]) => pill(`${label(status)} ${value}`, resultTone(status)));
    nodes.push(
      el(
        'div',
        { class: 'latest-run' },
        el(
          'div',
          { class: 'latest-head' },
          el('code', { class: 'run-id', text: latest.id }),
          pill(latest.status, runTone(latest.status)),
          latest.name ? el('span', { class: 'muted small', text: latest.name }) : null,
        ),
        el('p', {
          class: 'card-text',
          text: [
            latest.plan_id ? `plan ${latest.plan_id}` : null,
            latest.test_set_id ? `set ${latest.test_set_id}` : null,
            latest.environment,
            latest.commit ? `@ ${latest.commit}` : null,
          ]
            .filter(Boolean)
            .join(' · '),
        }),
        el('p', {
          class: 'card-foot',
          text: `started ${formatTime(latest.started_at)}${latest.finished_at ? ` · finished ${formatTime(latest.finished_at)}` : ''}`,
        }),
        el(
          'div',
          { class: 'chip-row' },
          countChips.length
            ? countChips
            : el('span', { class: 'muted small', text: 'no results recorded yet' }),
        ),
      ),
    );
  } else {
    nodes.push(el('p', { class: 'empty', text: 'No test runs recorded yet.' }));
  }

  nodes.push(
    el('h3', {
      class: 'subhead',
      text: `Status distribution · pass rate ${runs.pass_rate_percent}% of completed runs`,
    }),
    el(
      'div',
      { class: 'chip-row' },
      Object.entries(runs.by_status ?? {}).map(([status, value]) =>
        pill(`${label(status)} ${value}`, runTone(status)),
      ),
    ),
    el('h3', { class: 'subhead', text: 'Recent runs' }),
  );

  if (runs.recent.length) {
    nodes.push(
      el(
        'ul',
        { class: 'run-list' },
        runs.recent.map((run) =>
          el(
            'li',
            { class: 'run-row' },
            el(
              'div',
              { class: 'run-main' },
              el('code', { class: 'run-id', text: run.id }),
              el('span', {
                class: 'cell-secondary',
                text: [
                  run.plan_id ?? run.test_set_id ?? 'no plan',
                  run.environment,
                  run.commit ? `@ ${run.commit}` : null,
                ]
                  .filter(Boolean)
                  .join(' · '),
              }),
            ),
            el(
              'div',
              { class: 'run-meta' },
              pill(run.status, runTone(run.status)),
              el('span', {
                class: 'muted small',
                text: `${run.result_counts.passed}/${run.result_total} passed`,
              }),
              el('span', { class: 'muted small', text: formatTime(run.started_at) }),
            ),
          ),
        ),
      ),
    );
  } else {
    nodes.push(el('p', { class: 'empty', text: 'No recent runs.' }));
  }

  elements.runsContent.replaceChildren(...nodes);
}

function renderTestSets(summary) {
  const sets = summary.test_sets.items;
  if (!sets.length) {
    elements.testSetsContent.replaceChildren(
      el('p', { class: 'empty', text: 'No dynamic test sets defined.' }),
    );
    return;
  }
  elements.testSetsContent.replaceChildren(
    el(
      'div',
      { class: 'card-grid' },
      sets.map((testSet) => {
        const paramEntries = Object.entries(testSet.params ?? {});
        const assetChips = (testSet.ids ?? []).slice(0, 10).map((id) =>
          el('span', { class: 'chip', text: id }),
        );
        if ((testSet.ids ?? []).length > 10) {
          assetChips.push(
            el('span', { class: 'chip chip-more', text: `+${testSet.ids.length - 10} more` }),
          );
        }
        return el(
          'article',
          { class: 'card' },
          el(
            'div',
            { class: 'card-head' },
            el(
              'div',
              { class: 'card-heading' },
              el('h3', { class: 'card-title', text: testSet.name ?? testSet.id }),
              el('code', { class: 'asset-id', text: testSet.id }),
            ),
            pill(
              testSet.ok ? `${testSet.count} assets` : 'resolution error',
              testSet.ok ? 'info' : 'danger',
            ),
          ),
          testSet.description
            ? el('p', { class: 'card-text', text: testSet.description })
            : null,
          el('code', { class: 'selector', text: testSet.selector_description ?? '—' }),
          paramEntries.length
            ? el(
                'div',
                { class: 'chip-row' },
                paramEntries.map(([key, value]) =>
                  el('span', { class: 'chip', text: `${key}=${JSON.stringify(value)}` }),
                ),
              )
            : null,
          testSet.ok
            ? assetChips.length
              ? el('div', { class: 'chip-row' }, assetChips)
              : el('p', { class: 'card-text', text: 'Resolves to zero assets.' })
            : el('p', { class: 'error-text', text: testSet.error }),
          el('p', {
            class: 'card-foot',
            text: `tags: ${(testSet.tags ?? []).join(', ') || '—'}${testSet.owner ? ` · owner: ${testSet.owner}` : ''}`,
          }),
        );
      }),
    ),
  );
}

function renderPlans(summary) {
  const plans = summary.plans.items;
  if (!plans.length) {
    elements.plansContent.replaceChildren(
      el('p', { class: 'empty', text: 'No test plans defined.' }),
    );
    return;
  }
  elements.plansContent.replaceChildren(
    el(
      'div',
      { class: 'card-grid card-grid-wide' },
      plans.map((plan) => {
        const paramEntries = Object.entries(plan.params ?? {});
        const targetRows = (plan.targets ?? []).map((target) =>
          target.error
            ? el(
                'li',
                { class: 'target-row target-error' },
                el('code', { text: `${target.kind} ${target.ref}` }),
                el('span', { class: 'error-text', text: target.error }),
              )
            : el(
                'li',
                { class: 'target-row' },
                el('code', { text: `${target.kind} ${target.ref}` }),
                el('span', {
                  class: 'muted small',
                  text: `→ ${target.count} asset${target.count === 1 ? '' : 's'}${target.description ? ` · ${target.description}` : ''}`,
                }),
              ),
        );
        const gateRows = (plan.gates ?? []).map((gate) =>
          el(
            'li',
            { class: `gate ${gate.passed ? 'gate-pass' : 'gate-fail'}` },
            el('span', {
              class: 'gate-mark',
              'aria-hidden': 'true',
              text: gate.passed ? '✓' : '✗',
            }),
            el(
              'span',
              {},
              el('strong', { text: gate.type }),
              ` — ${gate.detail}`,
            ),
          ),
        );
        const idChips = (plan.ids ?? []).slice(0, 8).map((id) =>
          el('span', { class: 'chip', text: id }),
        );
        if ((plan.ids ?? []).length > 8) {
          idChips.push(el('span', { class: 'chip chip-more', text: `+${plan.ids.length - 8} more` }));
        }
        return el(
          'article',
          { class: 'card' },
          el(
            'div',
            { class: 'card-head' },
            el(
              'div',
              { class: 'card-heading' },
              el('h3', { class: 'card-title', text: plan.name ?? plan.id }),
              el('code', { class: 'asset-id', text: plan.id }),
            ),
            el(
              'div',
              { class: 'pill-row' },
              plan.risk_level ? pill(label(plan.risk_level), riskTone(plan.risk_level)) : null,
              pill(plan.ok ? 'OK' : 'NOT OK', plan.ok ? 'success' : 'danger'),
            ),
          ),
          plan.objective ? el('p', { class: 'card-text', text: plan.objective }) : null,
          paramEntries.length
            ? el(
                'div',
                { class: 'chip-row' },
                paramEntries.map(([key, value]) =>
                  el('span', { class: 'chip', text: `${key}=${JSON.stringify(value)}` }),
                ),
              )
            : null,
          el(
            'div',
            { class: 'stat-inline' },
            el('span', { text: `${plan.count} resolved assets` }),
            plan.owner ? el('span', { class: 'muted', text: `owner ${plan.owner}` }) : null,
          ),
          targetRows.length ? el('ul', { class: 'target-list' }, targetRows) : null,
          gateRows.length ? el('ul', { class: 'gate-list' }, gateRows) : null,
          plan.errors?.length
            ? el('p', {
                class: 'error-text',
                text: plan.errors.map((error) => error.message).join('; '),
              })
            : null,
          idChips.length ? el('div', { class: 'chip-row' }, idChips) : null,
        );
      }),
    ),
  );
}

function renderFailures(summary) {
  const failures = summary.failures;
  if (!failures.items.length) {
    elements.failuresContent.replaceChildren(
      el('p', { class: 'empty', text: 'No failed, flaky or blocked results recorded.' }),
    );
    return;
  }
  const table = buildTable(
    [
      {
        header: 'Asset',
        cell: (row) =>
          el(
            'div',
            { class: 'cell-stack' },
            el('span', { class: 'cell-primary', text: row.asset_name }),
            el('code', { class: 'cell-secondary', text: row.asset_id }),
          ),
      },
      {
        header: 'Risk',
        cell: (row) => (row.risk_level ? pill(label(row.risk_level), riskTone(row.risk_level)) : '—'),
      },
      { header: 'Component', cell: (row) => row.related_component ?? '—' },
      { header: 'Result', cell: (row) => pill(label(row.status), resultTone(row.status)) },
      {
        header: 'Run',
        cell: (row) =>
          el(
            'div',
            { class: 'cell-stack' },
            el('code', { class: 'cell-secondary', text: row.run_id }),
            el('span', { class: 'cell-secondary', text: row.run_environment ?? '' }),
          ),
      },
      {
        header: 'Latest',
        cell: (row) =>
          el(
            'div',
            { class: 'pill-row' },
            pill(row.is_latest ? 'open' : 'resolved since', row.is_latest ? 'danger' : 'success'),
          ),
      },
      {
        header: 'Evidence',
        cell: (row) =>
          row.evidence.length
            ? el('span', {
                class: 'badge-count',
                title: row.evidence.join(', '),
                text: String(row.evidence.length),
              })
            : '—',
      },
    ],
    failures.items,
    'Recent QA failures',
  );
  elements.failuresContent.replaceChildren(
    el('p', {
      class: 'panel-note',
      text: `${failures.total} failure records, ${failures.open} currently open.`,
    }),
    table,
  );
}

/* ---------- Skill ecosystem panels ---------- */

function ecosystemTone(status) {
  return (
    {
      pass: 'success',
      fail: 'danger',
      PASS: 'success',
      FAIL: 'danger',
      NOT_RUN: 'neutral',
      BLOCKED: 'warning',
      active: 'success',
      incubating: 'info',
      deprecated: 'warning',
    }[status] ?? 'neutral'
  );
}

function permissionSummaryText(permissions) {
  if (!permissions) return '—';
  const parts = [];
  if (permissions.propose?.length) parts.push(`propose: ${permissions.propose.join(', ')}`);
  if (permissions.write?.length) parts.push(`write: ${permissions.write.join(', ')}`);
  if (permissions.promote?.length) parts.push(`promote: ${permissions.promote.join(', ')}`);
  return parts.length ? parts.join(' · ') : 'read only';
}

function dependencySummaryText(dependencies) {
  if (!dependencies) return '—';
  const skills = dependencies.skills ?? [];
  if (skills.length === 0) return 'none';
  return skills.map((skill) => skill.split('/').at(-1)).join(', ');
}

function renderRegistry(ecosystem) {
  if (!elements.registryContent) return;
  if (!ecosystem) {
    elements.registryContent.replaceChildren(
      el('p', { class: 'empty', text: 'Skill registry unavailable.' }),
    );
    return;
  }
  const counts = ecosystem.skills?.counts ?? {};
  const bundles = ecosystem.skills?.bundles ?? [];
  if (elements.registryCount) {
    elements.registryCount.textContent = `${counts.bundles ?? 0} bundles · ${counts.subskills ?? 0} sub-skills · ${counts.eval_cases ?? 0} eval cases`;
  }
  const subskills = bundles.flatMap((bundle) =>
    (bundle.subskills ?? []).map((sub) => ({ bundle: bundle.bundle_id, ...sub })),
  );
  const rows = subskills.map((sub) => ({
    skill_id: sub.skill_id,
    version: sub.version ?? '—',
    status: sub.status ?? 'unknown',
    category: sub.category ?? '—',
    outputs: sub.outputs ?? [],
    permissions: sub.permissions ?? null,
    dependencies: sub.dependencies ?? null,
    evals: sub.eval_cases ?? [],
  }));
  const stats = el(
    'div',
    { class: 'mini-stats' },
    miniStat('Bundles', counts.bundles ?? 0),
    miniStat('Sub-skills', counts.subskills ?? 0),
    miniStat('Eval cases', counts.eval_cases ?? 0),
    miniStat('Registry in sync', ecosystem.registry?.in_sync ? 'yes' : 'no', ecosystem.registry?.in_sync ? 'success' : 'danger'),
  );
  const table = buildTable(
    [
      { header: 'Sub-skill', cell: (row) => el('span', { class: 'cell-primary', text: row.skill_id }) },
      { header: 'Version', cell: (row) => row.version },
      { header: 'Status', cell: (row) => pill(row.status, ecosystemTone(row.status)) },
      { header: 'Category', cell: (row) => row.category },
      { header: 'Outputs', cell: (row) => row.outputs.join(', ') || '—' },
      { header: 'Permissions', cell: (row) => permissionSummaryText(row.permissions) },
      { header: 'Depends on', cell: (row) => dependencySummaryText(row.dependencies) },
      { header: 'Evals', cell: (row) => row.evals.length },
    ],
    rows,
    'Skill registry',
  );
  elements.registryContent.replaceChildren(stats, el('div', { class: 'table-wrap' }, table));
}

function renderContracts(ecosystem) {
  if (!elements.contractsContent) return;
  if (!ecosystem?.contracts) {
    elements.contractsContent.replaceChildren(
      el('p', { class: 'empty', text: 'Contracts unavailable.' }),
    );
    return;
  }
  const contracts = ecosystem.contracts;
  const assetCounts = contracts.asset_counts ?? {};
  const lifecycle = assetCounts.by_lifecycle ?? {};
  const results = assetCounts.validation_results ?? {};
  const nodes = [
    el(
      'div',
      { class: 'mini-stats' },
      miniStat('Health', contracts.ok ? 'pass' : 'fail', contracts.ok ? 'success' : 'danger'),
      miniStat('Contract version', contracts.contract_version ?? '—'),
      miniStat('Payload schemas', (contracts.payload_schemas ?? []).length),
      miniStat('Envelopes', assetCounts.total ?? 0),
    ),
    barList(Object.entries(lifecycle), {
      toneFor: (name) =>
        ({ trusted: 'success', proven: 'success', reviewed: 'info', validated: 'info', draft: 'neutral' })[name] ??
        'neutral',
    }),
    el('p', { class: 'card-foot', text: `Validation record results: ${Object.entries(results).map(([name, value]) => `${name}=${value}`).join(' · ')}` }),
  ];
  if ((contracts.errors ?? []).length) {
    nodes.push(
      el(
        'ul',
        { class: 'finding-list' },
        contracts.errors.slice(0, 20).map((error) =>
          el(
            'li',
            { class: 'finding finding-error' },
            el('span', { class: 'finding-badge finding-badge-error', text: 'ERROR' }),
            el('span', { class: 'finding-code', text: error.code }),
            el('span', { class: 'finding-message', text: `${error.path ? `${error.path}: ` : ''}${error.message}` }),
          ),
        ),
      ),
    );
  } else {
    nodes.push(
      el('p', {
        class: 'empty',
        text: `${assetCounts.total ?? 0} asset envelopes validate against the envelope, payload and relationship contracts.`,
      }),
    );
  }
  elements.contractsContent.replaceChildren(...nodes);
}

function renderEvals(ecosystem) {
  if (!elements.evalsContent) return;
  if (!ecosystem?.evals) {
    elements.evalsContent.replaceChildren(el('p', { class: 'empty', text: 'Eval report unavailable.' }));
    return;
  }
  const evals = ecosystem.evals;
  const summary = evals.summary ?? {};
  const distribution = [
    ['pass', summary.pass ?? 0],
    ['fail', summary.fail ?? 0],
    ['not_run', summary.not_run ?? 0],
    ['blocked', summary.blocked ?? 0],
  ];
  const nodes = [
    el(
      'div',
      { class: 'mini-stats' },
      miniStat('Cases', summary.total ?? 0),
      miniStat('PASS', summary.pass ?? 0, summary.fail ? 'warning' : 'success'),
      miniStat('FAIL', summary.fail ?? 0, summary.fail ? 'danger' : 'neutral'),
      miniStat('NOT_RUN + BLOCKED', (summary.not_run ?? 0) + (summary.blocked ?? 0), (summary.not_run ?? 0) + (summary.blocked ?? 0) ? 'warning' : 'neutral'),
    ),
    barList(distribution, {
      toneFor: (name) => ({ pass: 'success', fail: 'danger', not_run: 'neutral', blocked: 'warning' })[name] ?? 'neutral',
    }),
  ];
  const nonPass = (evals.cases ?? []).filter((item) => item.verdict !== 'PASS');
  if (nonPass.length) {
    nodes.push(
      el(
        'ul',
        { class: 'finding-list' },
        nonPass.slice(0, 15).map((item) =>
          el(
            'li',
            { class: 'finding finding-error' },
            el('span', { class: 'finding-badge finding-badge-error', text: item.verdict }),
            el('span', { class: 'finding-code', text: item.id }),
            el('span', {
              class: 'finding-message',
              text: (item.checks ?? []).filter((check) => check.status !== 'PASS').map((check) => `${check.id}: ${check.detail}`).join(' | '),
            }),
          ),
        ),
      ),
    );
  } else {
    nodes.push(
      el('p', {
        class: 'empty',
        text: `All ${summary.total ?? 0} eval cases passed their deterministic static checks (oracle: static_only).`,
      }),
    );
  }
  const runtime = ecosystem.health?.runtime_evidence;
  if (runtime) {
    nodes.push(
      el('p', {
        class: 'card-foot',
        text: `Runtime evidence: ${runtime.status} — ${runtime.reason}`,
      }),
    );
  }
  if ((evals.unsupported_check_types ?? []).length) {
    nodes.push(
      el('p', {
        class: 'card-foot',
        text: `Check types the static harness cannot run (reported BLOCKED, never PASS): ${evals.unsupported_check_types.join(', ')}`,
      }),
    );
  }
  elements.evalsContent.replaceChildren(...nodes);
}

function renderWorkflows(ecosystem) {
  if (!elements.workflowsContent) return;
  const items = ecosystem?.workflows?.items ?? [];
  if (items.length === 0) {
    elements.workflowsContent.replaceChildren(
      el('p', { class: 'empty', text: 'No workflow definitions found under workflows/.' }),
    );
    return;
  }
  const nodes = items.map((workflow) => {
    const stageList = el(
      'div',
      { class: 'gate-list' },
      workflow.stages.map((stage, index) =>
        el(
          'div',
          { class: 'gate' },
          el('span', { class: 'gate-mark', text: String(index + 1) }),
          el(
            'span',
            { class: 'cell-stack' },
            el('span', { class: 'cell-primary', text: `${stage.name} · ${stage.actor}` }),
            el('span', {
              class: 'cell-secondary',
              text: `${(stage.skills ?? []).map((skill) => skill.split('/').at(-1)).join(', ')} → ${(stage.outputs?.asset_types ?? []).join(', ') || '—'}`,
            }),
          ),
          pill(
            `${stage.gate?.type ?? 'gate'} · ${stage.on_fail?.return_to ? `→ ${stage.on_fail.return_to}` : 'stop'}`,
            stage.gate?.type === 'deterministic' ? 'success' : 'warning',
          ),
        ),
      ),
    );
    return el(
      'div',
      { class: 'card' },
      el(
        'div',
        { class: 'card-head' },
        el(
          'div',
          { class: 'card-heading' },
          el('span', { class: 'cell-primary', text: `${workflow.name} (${workflow.id})` }),
          el('span', { class: 'cell-secondary', text: `${workflow.stages.length} stages · v${workflow.version}` }),
        ),
        pill(ecosystem?.workflows?.ok ? 'valid' : 'invalid', ecosystem?.workflows?.ok ? 'success' : 'danger'),
      ),
      stageList,
    );
  });
  elements.workflowsContent.replaceChildren(...nodes);
}

function renderTraceability(ecosystem) {
  if (!elements.traceabilityContent) return;
  const traceability = ecosystem?.traceability;
  if (!traceability) {
    elements.traceabilityContent.replaceChildren(
      el('p', { class: 'empty', text: 'Traceability unavailable.' }),
    );
    return;
  }
  const totals = traceability.totals ?? {};
  const nodes = [
    el(
      'div',
      { class: 'mini-stats' },
      miniStat('Coverage', `${totals.coverage_percent ?? 0}%`, (totals.coverage_percent ?? 0) === 100 ? 'success' : 'warning'),
      miniStat('Requirements', `${totals.covered ?? 0}/${totals.requirements ?? 0}`),
      miniStat('Scenarios', totals.scenarios ?? 0),
      miniStat('Test cases', totals.test_cases ?? 0),
      miniStat('Scripts', totals.test_scripts ?? 0),
      miniStat('Evidence', totals.evidence ?? 0),
    ),
  ];
  const requirementRows = (traceability.requirements ?? []).map((item) => ({
    requirement_id: item.requirement_id,
    title: item.title,
    scenarios: item.scenarios ?? [],
    test_cases: item.test_cases ?? [],
    covered: item.covered,
    gap: item.gap,
  }));
  if (requirementRows.length) {
    const table = buildTable(
      [
        { header: 'Requirement', cell: (row) => el('span', { class: 'cell-primary', text: row.requirement_id }) },
        { header: 'Title', cell: (row) => row.title ?? '—' },
        { header: 'Scenarios', cell: (row) => row.scenarios.length },
        { header: 'Test cases', cell: (row) => row.test_cases.length },
        {
          header: 'Coverage',
          cell: (row) => pill(row.covered ? 'covered' : row.gap ?? 'gap', row.covered ? 'success' : 'warning'),
        },
      ],
      requirementRows,
      'Requirement coverage',
    );
    nodes.push(el('div', { class: 'table-wrap' }, table));
  } else {
    nodes.push(
      el('p', { class: 'empty', text: 'No requirement assets in the envelope corpus yet.' }),
    );
  }
  const orphans = traceability.orphans ?? {};
  const orphanCount =
    (orphans.scenarios?.length ?? 0) +
    (orphans.test_cases?.length ?? 0) +
    (orphans.test_scripts?.length ?? 0);
  if (orphanCount) {
    nodes.push(
      el('p', {
        class: 'card-foot',
        text: `Orphan assets without the required upstream edge: ${[
          ...(orphans.scenarios ?? []),
          ...(orphans.test_cases ?? []),
          ...(orphans.test_scripts ?? []),
        ].join(', ')}`,
      }),
    );
  }
  elements.traceabilityContent.replaceChildren(...nodes);
}

function renderLicense(ecosystem) {
  if (!elements.licenseContent) return;
  const boundary = ecosystem?.registry?.license_boundary;
  if (!boundary) {
    elements.licenseContent.replaceChildren(
      el('p', { class: 'empty', text: 'Registry license boundary unavailable.' }),
    );
    return;
  }
  const counts = ecosystem?.skills?.counts ?? {};
  elements.licenseContent.replaceChildren(
    el(
      'div',
      { class: 'mini-stats' },
      miniStat('Project license', boundary.project_license ?? '—'),
      miniStat('Skill source', boundary.skill_source ?? '—'),
      miniStat('Upstream copies', boundary.upstream_copies ?? 0),
      miniStat('Skills shipped', `${counts.bundles ?? 0} bundles / ${counts.subskills ?? 0} sub-skills`),
    ),
    el('p', { class: 'card-text', text: boundary.note ?? '' }),
    el('p', {
      class: 'card-foot',
      text: 'Research snapshots under research/ are read-only references. Nothing from a PolyForm Noncommercial repository was copied, and no external test results are presented as this project’s own.',
    }),
  );
}

function renderValidation(validation) {
  if (!validation) {
    elements.validationContent.replaceChildren(
      el('p', { class: 'empty', text: 'Validation report unavailable.' }),
    );
    return;
  }
  const checked = validation.checked ?? {};
  const stats = el(
    'div',
    { class: 'mini-stats' },
    miniStat('Errors', validation.errors.length, validation.errors.length ? 'danger' : 'success'),
    miniStat(
      'Warnings',
      validation.warnings.length,
      validation.warnings.length ? 'warning' : 'neutral',
    ),
    miniStat('Assets checked', checked.assets ?? 0),
    miniStat('Skills checked', checked.skills ?? 0),
  );
  const findings = [
    ...validation.errors.map((item) => ({ ...item, severity: 'error' })),
    ...validation.warnings.map((item) => ({ ...item, severity: 'warn' })),
  ];
  const nodes = [stats];
  if (findings.length) {
    nodes.push(
      el(
        'ul',
        { class: 'finding-list' },
        findings.map((finding) =>
          el(
            'li',
            { class: `finding finding-${finding.severity}` },
            el('span', {
              class: `finding-badge finding-badge-${finding.severity}`,
              text: finding.severity === 'error' ? 'ERROR' : 'WARN',
            }),
            el('span', { class: 'finding-code', text: finding.code }),
            el('span', {
              class: 'finding-message',
              text: `${finding.path ? `${finding.path}: ` : ''}${finding.message}`,
            }),
          ),
        ),
      ),
    );
  } else {
    nodes.push(
      el('p', {
        class: 'empty',
        text: 'Schema, relationships, selector resolution, snapshot reproducibility and skills all check out.',
      }),
    );
  }
  if (validation.snapshot?.current_digest) {
    nodes.push(
      el('p', {
        class: 'card-foot',
        text: `Current data digest: ${validation.snapshot.current_digest}`,
      }),
    );
  }
  elements.validationContent.replaceChildren(...nodes);
}

function renderSnapshots(summary, snapshots) {
  const latest = summary.snapshots.latest;
  const nodes = [];
  if (latest) {
    nodes.push(
      el(
        'div',
        { class: 'snapshot-highlight' },
        el(
          'div',
          { class: 'card-head' },
          el(
            'div',
            { class: 'card-heading' },
            el('span', { class: 'cell-primary', text: latest.id }),
            el('span', { class: 'cell-secondary', text: formatTime(latest.created_at) }),
          ),
          pill(
            latest.reproducible ? 'reproducible' : 'stale',
            latest.reproducible ? 'success' : 'danger',
          ),
        ),
        el('code', { class: 'digest', text: latest.data_digest ?? '—' }),
        el('p', {
          class: 'card-foot',
          text: `Current data digest: ${summary.snapshots.current_digest}`,
        }),
      ),
    );
  } else {
    nodes.push(el('p', { class: 'empty', text: 'No snapshots yet. Run "qa snapshot create".' }));
  }
  if (snapshots.length > 1) {
    nodes.push(
      el(
        'ul',
        { class: 'snapshot-list' },
        snapshots.map((snapshot) =>
          el(
            'li',
            { class: 'snapshot-row' },
            el(
              'div',
              { class: 'cell-stack' },
              el('code', { class: 'cell-primary', text: snapshot.id }),
              el('span', { class: 'cell-secondary', text: formatTime(snapshot.created_at) }),
            ),
            el(
              'div',
              { class: 'pill-row' },
              pill(
                snapshot.reproducible
                  ? 'reproducible'
                  : `stale${snapshot.issues?.length ? ` (${snapshot.issues.join(', ')})` : ''}`,
                snapshot.reproducible ? 'success' : 'danger',
              ),
            ),
          ),
        ),
      ),
    );
  }
  elements.snapshotsContent.replaceChildren(...nodes);
}

function fillSelect(select, values, current, placeholder) {
  const options = [el('option', { value: '' }, placeholder)];
  for (const value of values) options.push(el('option', { value }, label(value)));
  select.replaceChildren(...options);
  select.value = values.includes(current) ? current : '';
}

function initAssetFilterOptions() {
  const typeValues = [...new Set(state.assets.map((asset) => asset.asset_type))].sort();
  const lifecycleValues = [...new Set(state.assets.map((asset) => asset.lifecycle_status))].sort();
  const riskOrder = ['critical', 'high', 'medium', 'low'];
  const riskValues = riskOrder.filter((level) =>
    state.assets.some((asset) => asset.risk_level === level),
  );
  fillSelect(elements.assetType, typeValues, state.assetFilters.type, 'All types');
  fillSelect(
    elements.assetLifecycle,
    lifecycleValues,
    state.assetFilters.lifecycle,
    'All lifecycles',
  );
  fillSelect(elements.assetRisk, riskValues, state.assetFilters.risk, 'All risk levels');
  state.filterOptionsInitialized = true;
}

function renderAssets() {
  const filters = state.assetFilters;
  const query = filters.q.trim().toLowerCase();
  const filtered = state.assets.filter((asset) => {
    if (filters.type && asset.asset_type !== filters.type) return false;
    if (filters.lifecycle && asset.lifecycle_status !== filters.lifecycle) return false;
    if (filters.risk && asset.risk_level !== filters.risk) return false;
    if (query) {
      const haystack = [
        asset.id,
        asset.name,
        asset.description,
        asset.related_component,
        asset.owner,
        ...(Array.isArray(asset.tags) ? asset.tags : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  elements.assetsCount.textContent = `${filtered.length} of ${state.assets.length} assets`;
  if (!filtered.length) {
    elements.assetsTableWrap.replaceChildren(
      el('p', { class: 'empty', text: 'No assets match the current filters.' }),
    );
    return;
  }

  const table = buildTable(
    [
      {
        header: 'Asset',
        cell: (row) =>
          el(
            'div',
            { class: 'cell-stack' },
            el('span', { class: 'cell-primary', text: row.name }),
            el('code', { class: 'cell-secondary', text: row.id }),
          ),
      },
      { header: 'Type', cell: (row) => pill(label(row.asset_type), 'neutral') },
      {
        header: 'Lifecycle',
        cell: (row) => pill(label(row.lifecycle_status), lifecycleTone(row.lifecycle_status)),
      },
      { header: 'Maturity', cell: (row) => label(row.maturity_level) },
      { header: 'Risk', cell: (row) => pill(label(row.risk_level), riskTone(row.risk_level)) },
      { header: 'Component', cell: (row) => row.related_component },
      {
        header: 'Latest result',
        cell: (row) =>
          row.latest_result
            ? pill(label(row.latest_result.status), resultTone(row.latest_result.status))
            : pill('not run', 'neutral'),
      },
      {
        header: 'Tags',
        cell: (row) =>
          el(
            'div',
            { class: 'chip-row' },
            (row.tags ?? []).slice(0, 5).map((tag) => el('span', { class: 'chip chip-sm', text: tag })),
          ),
      },
    ],
    filtered,
    'QA asset inventory',
  );
  elements.assetsTableWrap.replaceChildren(table);
}

function renderAll() {
  const summary = state.summary;
  if (!summary) return;
  renderHeader(summary, state.validation);
  renderKpis(summary);
  renderRisk(summary);
  renderCoverage(summary);
  renderRuns(summary);
  renderRegistry(state.ecosystem);
  renderContracts(state.ecosystem);
  renderEvals(state.ecosystem);
  renderWorkflows(state.ecosystem);
  renderTraceability(state.ecosystem);
  renderLicense(state.ecosystem);
  renderTestSets(summary);
  renderPlans(summary);
  renderFailures(summary);
  renderValidation(state.validation);
  renderSnapshots(summary, state.snapshots);
  if (!state.filterOptionsInitialized) initAssetFilterOptions();
  renderAssets();
}

/* ---------- Data loading ---------- */

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!response.ok) {
    let detail = response.statusText || 'Request failed';
    try {
      const body = await response.json();
      if (body && typeof body.message === 'string') detail = body.message;
    } catch {
      // keep default detail
    }
    throw new Error(`${response.status} ${detail}`);
  }
  return response.json();
}

function setRefreshing(value) {
  elements.refreshButton.disabled = value;
  if (value) elements.refreshButton.setAttribute('aria-busy', 'true');
  else elements.refreshButton.removeAttribute('aria-busy');
}

function setError(message) {
  if (message) {
    elements.errorBanner.textContent = message;
    elements.errorBanner.hidden = false;
  } else {
    elements.errorBanner.textContent = '';
    elements.errorBanner.hidden = true;
  }
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('is-visible');
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => {
    elements.toast.classList.remove('is-visible');
  }, 4000);
}

async function loadAll({ silent = false } = {}) {
  if (state.loading) return;
  state.loading = true;
  setRefreshing(true);
  try {
    const [summary, validation, assetsResponse, snapshotsResponse, ecosystem] = await Promise.all([
      fetchJson('/api/summary'),
      fetchJson('/api/validate'),
      fetchJson('/api/assets'),
      fetchJson('/api/snapshots'),
      fetchJson('/api/ecosystem').catch(() => null),
    ]);
    state.summary = summary;
    state.validation = validation;
    state.ecosystem = ecosystem;
    state.assets = assetsResponse.items ?? [];
    state.snapshots = snapshotsResponse.items ?? [];
    setError(null);
    renderAll();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setError(`Could not load QA data: ${message}`);
    if (!silent) showToast(`Refresh failed: ${message}`);
  } finally {
    state.loading = false;
    setRefreshing(false);
  }
}

/* ---------- Theme ---------- */

function currentTheme() {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === 'light' || explicit === 'dark') return explicit;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function updateThemeButton() {
  elements.themeButton.textContent = `Theme: ${label(currentTheme())}`;
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  updateThemeButton();
}

function initTheme() {
  let saved = null;
  try {
    saved = window.localStorage.getItem('qa-dashboard-theme');
  } catch {
    saved = null;
  }
  applyTheme(saved === 'light' || saved === 'dark' ? saved : null);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!document.documentElement.dataset.theme) updateThemeButton();
  });
}

function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    window.localStorage.setItem('qa-dashboard-theme', next);
  } catch {
    // theme still applies for this session
  }
}

/* ---------- Events and bootstrap ---------- */

function bindEvents() {
  elements.refreshButton.addEventListener('click', () => loadAll());
  elements.themeButton.addEventListener('click', toggleTheme);
  elements.autoRefresh.addEventListener('change', () => {
    if (elements.autoRefresh.checked) loadAll({ silent: true });
  });

  const onFilterChange = () => {
    state.assetFilters = {
      q: elements.assetSearch.value,
      type: elements.assetType.value,
      lifecycle: elements.assetLifecycle.value,
      risk: elements.assetRisk.value,
    };
    renderAssets();
  };
  elements.assetSearch.addEventListener('input', onFilterChange);
  elements.assetType.addEventListener('change', onFilterChange);
  elements.assetLifecycle.addEventListener('change', onFilterChange);
  elements.assetRisk.addEventListener('change', onFilterChange);
  elements.assetClear.addEventListener('click', () => {
    elements.assetSearch.value = '';
    elements.assetType.value = '';
    elements.assetLifecycle.value = '';
    elements.assetRisk.value = '';
    onFilterChange();
    elements.assetSearch.focus();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && elements.autoRefresh.checked) {
      loadAll({ silent: true });
    }
  });

  window.setInterval(() => {
    if (elements.autoRefresh.checked && document.visibilityState === 'visible') {
      loadAll({ silent: true });
    }
  }, REFRESH_INTERVAL_MS);
}

function init() {
  initTheme();
  bindEvents();
  loadAll();
}

init();
