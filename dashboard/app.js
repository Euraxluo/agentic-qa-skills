/**
 * QA dashboard front-end.
 *
 * Everything on screen is a QA domain object (overview, requirements, scenarios,
 * test cases, test sets, test plans, test runs, failures & defects, evidence,
 * risk & coverage, release gate). The internal skill registry only appears in
 * the collapsed "system / developer" area and is loaded on demand.
 *
 * Text is bilingual: `zh` (default) and `en`, switched with the language button
 * and persisted in localStorage. Switching re-renders from the already loaded
 * data — no refetch, no page reload.
 */

/* ------------------------------------------------------------------ */
/* Messages                                                            */
/* ------------------------------------------------------------------ */

const MESSAGES = {
  zh: {
    appTitle: 'QA 质量看板',
    loadingSubtitle: '正在加载 QA 数据…',
    skipToMain: '跳到主要内容',
    autoRefresh: '自动刷新',
    refresh: '刷新',
    themeButtonAria: '切换主题',
    themeValue: '主题：{name}',
    langButton: 'EN',
    langButtonAria: '切换语言：当前中文，点击切换到英文',
    navAria: 'QA 视图导航',

    'nav.overview': 'QA 总览',
    'nav.requirements': '需求与规则',
    'nav.scenarios': '场景',
    'nav.cases': '测试用例',
    'nav.sets': '测试集合',
    'nav.plans': '测试计划',
    'nav.runs': '测试运行',
    'nav.failures': '失败与缺陷',
    'nav.evidence': '证据',
    'nav.risk': '风险与覆盖率',
    'nav.gate': '发布门禁',
    'nav.system': '系统 / 开发者',

    validating: '正在校验…',
    validationPass: '校验通过',
    validationPassWarnings: '校验通过 · {n} 个警告',
    validationFail: '校验失败 · {n} 个错误',
    updatedAt: '更新于 {time}',
    loading: '正在加载…',
    loadingInternal: '展开后加载…',
    unnamedProject: '未命名项目',

    'error.loadFailed': '无法加载 QA 数据：{message}',
    'toast.refreshFailed': '刷新失败：{message}',
    'toast.langSwitched': '已切换到中文',
    'toast.langSwitchedEn': '已切换到英文',

    'kpi.assets': '测试资产',
    'kpi.assetsSub': '启用 {active} · 待审 {proposed} · 废弃 {deprecated}',
    'kpi.coverage': '整体覆盖率',
    'kpi.coverageSub': '{passing}/{tracked} 最新结果通过',
    'kpi.risk': '高风险未覆盖',
    'kpi.riskSub': '共 {total} 个严重/高风险资产',
    'kpi.objects': '需求 · 场景',
    'kpi.objectsSub': '用例 {cases} · 缺陷 {defects}',
    'kpi.latestRun': '最近一次运行',
    'kpi.latestRunSub': '{id} · {environment}',
    'kpi.noRuns': '还没有运行记录',
    'kpi.openFailures': '未关闭失败',
    'kpi.openFailuresSub': '共 {total} 条失败记录',
    'kpi.gate': '发布门禁',
    'kpi.gateSub': '{n} 项阻塞',
    'kpi.gateSubPass': '全部检查通过',
    'kpi.unknownEnv': '未知环境',

    'panel.validation.title': '校验',
    'panel.validation.sub': '结构、关系、选择器可解析性、快照可复现性与 QA 资产语料。',
    'panel.snapshots.title': '快照',
    'panel.snapshots.sub': 'QA 数据集与已保存快照的可复现性比对。',
    'panel.assets.title': '测试资产',
    'panel.assets.sub': '来自 qa-data/assets 的可筛选资产清单。',
    'panel.requirements.title': '需求与规则',
    'panel.requirements.sub': '需求与业务规则，以及追溯到它们的场景与测试用例。',
    'panel.scenarios.title': '场景',
    'panel.scenarios.sub': '场景及其上游需求/规则与下游测试用例。',
    'panel.cases.title': '测试用例',
    'panel.cases.sub': '测试用例与自动化脚本，以及它们覆盖的场景。',
    'panel.sets.title': '测试集合',
    'panel.sets.sub': '确定性选择器解析结果：标签、组件、来源与参数。',
    'panel.plans.title': '测试计划',
    'panel.plans.sub': '计划目标、合并后的资产集合与门禁结果。',
    'panel.runs.title': '测试运行',
    'panel.runs.sub': '运行状态分布、最近一次结果与全部运行记录。',
    'panel.failures.title': '失败',
    'panel.failures.sub': '失败、不稳定与被阻塞的结果，按最新运行优先。',
    'panel.defects.title': '缺陷',
    'panel.defects.sub': 'QA 资产语料中记录的缺陷及其证据。',
    'panel.evidence.title': '证据',
    'panel.evidence.sub': '运行证据记录与 QA 证据资产。',
    'panel.risk.title': '风险敞口',
    'panel.risk.sub': '风险分布，以及没有通过的最新结果的严重/高风险资产。',
    'panel.coverage.title': '覆盖率',
    'panel.coverage.sub': '每个资产的最新结果，不含已归档资产。',
    'panel.gate.title': '发布门禁',
    'panel.gate.sub': '一个发布结论：每项检查独立给出通过 / 失败 / 跳过。',
    'panel.internal.summary': '系统 / 开发者',
    'panel.internal.note':
      '以下是内部实现层：技能包、子技能、契约、工作流与 eval。它们不在默认首页展示，也不属于发布门禁；需要排查工具链时再展开。',
    'panel.registry.title': '技能注册表',
    'panel.registry.sub': '来自 registry/skills.json 的技能包、子技能、权限、依赖与 eval 数量。',
    'panel.contracts.title': '契约健康度',
    'panel.contracts.sub': '资产契约版本、payload 结构、信封生命周期分布。',
    'panel.evals.title': 'Eval 覆盖',
    'panel.evals.sub': '仅静态 eval 检查：通过 / 失败 / 未运行 / 阻塞彼此分开，不声称任何模型评测。',
    'panel.workflows.title': '工作流阶段与门禁',
    'panel.workflows.sub': '每个阶段声明输入、输出、技能、确定性门禁与回退路径。',
    'panel.traceability.title': '追溯覆盖率',
    'panel.traceability.sub': '需求 → 场景 → 测试用例的覆盖率，来自声明的关联。',
    'panel.license.title': '许可与来源边界',
    'panel.license.sub': '本仓库交付了什么、来自哪里、刻意没有复制什么。',

    'empty.requirements': '语料里还没有需求或业务规则资产。',
    'empty.scenarios': '语料里还没有场景资产。',
    'empty.cases': '语料里还没有测试用例或脚本资产。',
    'empty.sets': '还没有定义测试集合。',
    'empty.plans': '还没有定义测试计划。',
    'empty.runs': '还没有测试运行记录。',
    'empty.failures': '没有失败、不稳定或被阻塞的结果。',
    'empty.defects': '语料里还没有缺陷资产。',
    'empty.evidence': '还没有证据记录。',
    'empty.evidenceAssets': '语料里还没有证据资产。',
    'empty.assets': '没有符合当前筛选条件的资产。',
    'empty.risk': '没有未覆盖的高风险资产。',
    'empty.validation': '结构、关系、选择器、快照与 QA 资产语料全部通过。',
    'empty.snapshots': '还没有快照，先运行 “qa snapshot create”。',
    'empty.gate': '还没有门禁结果。',
    'empty.registry': '技能注册表不可用。',
    'empty.contracts': '契约信息不可用。',
    'empty.evals': 'Eval 报告不可用。',
    'empty.workflows': 'workflows/ 下没有工作流定义。',
    'empty.traceability': '追溯信息不可用。',
    'empty.license': '注册表里没有许可边界信息。',
    'empty.internal': '展开后加载内部实现数据。',
    'corpus.missing': 'qa-data/envelope 下还没有 QA 资产语料，因此暂时没有可展示的{what}。',

    'col.asset': '资产',
    'col.type': '类型',
    'col.lifecycle': '生命周期',
    'col.maturity': '成熟度',
    'col.risk': '风险',
    'col.component': '组件',
    'col.latestResult': '最新结果',
    'col.tags': '标签',
    'col.id': 'ID',
    'col.kind': '类别',
    'col.priority': '优先级',
    'col.scenarios': '场景',
    'col.cases': '用例',
    'col.gap': '缺口',
    'col.title': '标题',
    'col.scenarioType': '场景类型',
    'col.derivedFrom': '上游',
    'col.covers': '覆盖',
    'col.layer': '分层',
    'col.verifiedBy': '验证脚本',
    'col.status': '状态',
    'col.plan': '计划',
    'col.env': '环境',
    'col.results': '结果',
    'col.started': '开始时间',
    'col.result': '结果',
    'col.run': '运行',
    'col.evidence': '证据',
    'col.state': '状态',
    'col.severity': '严重度',
    'col.summary': '摘要',
    'col.evidenceKind': '证据类型',
    'col.captured': '采集时间',
    'col.uri': '路径',
    'col.check': '检查项',
    'col.detail': '说明',

    'filter.search': '搜索',
    'filter.searchPlaceholder': '名称、ID、标签、组件…',
    'filter.type': '类型',
    'filter.lifecycle': '生命周期',
    'filter.risk': '风险',
    'filter.clear': '清除筛选',
    'filter.allTypes': '全部类型',
    'filter.allLifecycles': '全部生命周期',
    'filter.allRisk': '全部风险等级',

    'count.assets': '{filtered} / {total} 个资产',
    'count.requirements': '{filtered} / {total} 项需求与规则',
    'count.scenarios': '{filtered} / {total} 个场景',
    'count.cases': '{filtered} / {total} 个用例与脚本',
    'count.sets': '{n} 个测试集合',
    'count.plans': '{n} 个测试计划',
    'count.runs': '{n} 条运行记录',
    'count.evidence': '{records} 条证据记录 · {assets} 个证据资产',

    'sub.riskDistribution': '风险分布',
    'sub.uncoveredHighRisk': '未覆盖的高风险资产（{n}）',
    'sub.coverageByComponent': '各组件通过情况',
    'sub.lifecycleDistribution': '生命周期分布',
    'sub.latestRun': '最近一次运行',
    'sub.runStatus': '状态分布 · 完成运行通过率 {rate}%',
    'sub.recentRuns': '全部运行',
    'sub.evidenceRecords': '运行证据记录',
    'sub.evidenceAssets': 'QA 证据资产',
    'sub.gateChecks': '检查项',
    'sub.gateBlockers': '阻塞项',
    'sub.requirementCoverage': '需求追溯',

    'stat.trackedAssets': '纳入统计的资产',
    'stat.executed': '已执行',
    'stat.passing': '最新结果通过',
    'stat.passRate': '已执行通过率',
    'stat.notExecuted': '未执行',
    'stat.errors': '错误',
    'stat.warnings': '警告',
    'stat.assets': '资产',
    'stat.runs': '运行',
    'stat.dataDigest': '数据摘要',
    'ring.overall': '整体',
    'ring.aria': '整体覆盖率 {percent}%',

    'runs.latestMeta': '{plan} · {environment}',
    'runs.noPlan': '无计划',
    'runs.noResults': '还没有结果记录',
    'runs.resultsInline': '{passed}/{total} 通过',
    'runs.started': '开始 {time}',
    'runs.finished': '结束 {time}',

    'sets.assetsCount': '{n} 个资产',
    'sets.resolutionError': '解析失败',
    'sets.zero': '解析结果为 0 个资产。',
    'sets.tags': '标签：{tags}',
    'sets.owner': '负责人：{owner}',
    'sets.more': '+{n} 个',

    'plans.ok': '通过',
    'plans.notOk': '未通过',
    'plans.resolvedAssets': '解析出 {n} 个资产',
    'plans.owner': '负责人 {owner}',
    'plans.targets': '目标',
    'plans.gates': '门禁',
    'plans.noGates': '没有门禁',

    'failures.total': '{total} 条失败记录，{open} 条未关闭。',
    'failures.caption': '失败与阻塞结果',
    'defects.caption': '缺陷',

    'gate.pass': '通过',
    'gate.blocked': '阻塞',
    'gate.skipped': '跳过',
    'gate.result': '结论',
    'gate.summary': '{pass} 项通过 · {fail} 项失败 · {skipped} 项跳过',
    'gate.policy': '策略',

    'tone.pass': '通过',
    'tone.fail': '失败',
    'tone.skipped': '跳过',

    'internal.col.skill': '技能',
    'internal.col.version': '版本',
    'internal.col.category': '类别',
    'internal.col.outputs': '输出',
    'internal.col.permissions': '权限',
    'internal.col.dependsOn': '依赖',
    'internal.col.evals': 'Eval 数',
    'internal.col.requirement': '需求',
    'internal.col.testCases': '测试用例',
    'internal.col.coverage': '覆盖率',
    'internal.stat.bundles': '技能包',
    'internal.stat.subskills': '子技能',
    'internal.stat.evalCases': 'Eval 用例',
    'internal.stat.registryInSync': '注册表同步',
    'internal.stat.health': '健康度',
    'internal.stat.contractVersion': '契约版本',
    'internal.stat.payloadSchemas': 'Payload 结构',
    'internal.stat.envelopes': '信封数',
    'internal.stat.cases': '用例',
    'internal.stat.notRunBlocked': '未运行 + 阻塞',
    'internal.stat.coverage': '覆盖率',
    'internal.stat.requirements': '需求',
    'internal.stat.scenarios': '场景',
    'internal.stat.testCases': '测试用例',
    'internal.stat.scripts': '脚本',
    'internal.stat.evidence': '证据',
    'internal.stat.projectLicense': '项目许可',
    'internal.stat.skillSource': '技能来源',
    'internal.stat.upstreamCopies': '上游复制',
    'internal.stat.skillsShipped': '交付技能',
    'internal.readOnly': '只读',
    'internal.validationResults': '校验记录结果',
    'internal.contractsValidated': '{n} 个 QA 资产通过信封、payload 与关系契约',
    'internal.evalsPassed': '{n} 个 eval 用例通过确定性静态检查（oracle: static_only）',
    'internal.runtimeEvidence': '运行时证据',
    'internal.unsupportedChecks': '静态 harness 无法执行的检查类型（报 BLOCKED，绝不报 PASS）',
    'internal.workflowMeta': '{stages} 个阶段 · v{version}',
    'internal.workflowValid': '有效',
    'internal.workflowInvalid': '无效',
  },

  en: {
    appTitle: 'QA Quality Dashboard',
    loadingSubtitle: 'Loading QA data…',
    skipToMain: 'Skip to main content',
    autoRefresh: 'Auto refresh',
    refresh: 'Refresh',
    themeButtonAria: 'Toggle color theme',
    themeValue: 'Theme: {name}',
    langButton: '中文',
    langButtonAria: 'Switch language: currently English, click for Chinese',
    navAria: 'QA views',

    'nav.overview': 'QA overview',
    'nav.requirements': 'Requirements & rules',
    'nav.scenarios': 'Scenarios',
    'nav.cases': 'Test cases',
    'nav.sets': 'Test sets',
    'nav.plans': 'Test plans',
    'nav.runs': 'Test runs',
    'nav.failures': 'Failures & defects',
    'nav.evidence': 'Evidence',
    'nav.risk': 'Risk & coverage',
    'nav.gate': 'Release gate',
    'nav.system': 'System / developer',

    validating: 'Validating…',
    validationPass: 'Validation OK',
    validationPassWarnings: 'Validation OK · {n} warnings',
    validationFail: 'Validation failed · {n} errors',
    updatedAt: 'Updated {time}',
    loading: 'Loading…',
    loadingInternal: 'Loads when expanded…',
    unnamedProject: 'unnamed project',

    'error.loadFailed': 'Could not load QA data: {message}',
    'toast.refreshFailed': 'Refresh failed: {message}',
    'toast.langSwitched': 'Switched to Chinese',
    'toast.langSwitchedEn': 'Switched to English',

    'kpi.assets': 'Test assets',
    'kpi.assetsSub': 'active {active} · proposed {proposed} · deprecated {deprecated}',
    'kpi.coverage': 'Overall coverage',
    'kpi.coverageSub': '{passing}/{tracked} passing latest result',
    'kpi.risk': 'High-risk uncovered',
    'kpi.riskSub': 'of {total} critical/high assets',
    'kpi.objects': 'Requirements · scenarios',
    'kpi.objectsSub': '{cases} test cases · {defects} defects',
    'kpi.latestRun': 'Latest run',
    'kpi.latestRunSub': '{id} · {environment}',
    'kpi.noRuns': 'No runs recorded',
    'kpi.openFailures': 'Open failures',
    'kpi.openFailuresSub': '{total} failure records in total',
    'kpi.gate': 'Release gate',
    'kpi.gateSub': '{n} blocking check(s)',
    'kpi.gateSubPass': 'All checks passed',
    'kpi.unknownEnv': 'unknown env',

    'panel.validation.title': 'Validation',
    'panel.validation.sub': 'Schema, relationships, selector resolvability, snapshot reproducibility and the QA asset corpus.',
    'panel.snapshots.title': 'Snapshots',
    'panel.snapshots.sub': 'Reproducibility of the QA dataset against saved snapshots.',
    'panel.assets.title': 'Test assets',
    'panel.assets.sub': 'Filterable inventory loaded from qa-data/assets.',
    'panel.requirements.title': 'Requirements & rules',
    'panel.requirements.sub': 'Requirements and business rules with the scenarios and test cases traced to them.',
    'panel.scenarios.title': 'Scenarios',
    'panel.scenarios.sub': 'Scenarios with their upstream requirement/rule and downstream test cases.',
    'panel.cases.title': 'Test cases',
    'panel.cases.sub': 'Test cases and automation scripts with the scenarios they cover.',
    'panel.sets.title': 'Test sets',
    'panel.sets.sub': 'Deterministic selector resolution (all / any / none, tags, components, provenance, params).',
    'panel.plans.title': 'Test plans',
    'panel.plans.sub': 'Plan targets, merged asset set and gate results.',
    'panel.runs.title': 'Test runs',
    'panel.runs.sub': 'Run status distribution, the latest run and every recorded run.',
    'panel.failures.title': 'Failures',
    'panel.failures.sub': 'Failed, flaky and blocked results, newest run first.',
    'panel.defects.title': 'Defects',
    'panel.defects.sub': 'Defects recorded in the QA asset corpus and the evidence behind them.',
    'panel.evidence.title': 'Evidence',
    'panel.evidence.sub': 'Run evidence records and QA evidence assets.',
    'panel.risk.title': 'Risk & exposure',
    'panel.risk.sub': 'Risk distribution and critical/high assets without a passing latest result.',
    'panel.coverage.title': 'Coverage',
    'panel.coverage.sub': 'Latest result per asset, excluding archived assets.',
    'panel.gate.title': 'Release gate',
    'panel.gate.sub': 'One release verdict: every check reports pass, fail or skipped separately.',
    'panel.internal.summary': 'System / developer',
    'panel.internal.note':
      'This is the internal implementation layer: skill bundles, sub-skills, contracts, workflows and evals. It is not shown on the default home screen and it is not part of the release gate. Expand only when debugging the tooling.',
    'panel.registry.title': 'Skill registry',
    'panel.registry.sub': 'Bundles, sub-skills, permissions, dependencies and eval counts from registry/skills.json.',
    'panel.contracts.title': 'Contract health',
    'panel.contracts.sub': 'Asset contract version, payload schemas and envelope lifecycle distribution.',
    'panel.evals.title': 'Eval coverage',
    'panel.evals.sub': 'Static eval checks only: pass / fail / not_run / blocked stay separate, and no model evaluation is claimed.',
    'panel.workflows.title': 'Workflow stages and gates',
    'panel.workflows.sub': 'Every stage declares inputs, outputs, skills, a deterministic gate and a return path.',
    'panel.traceability.title': 'Traceability coverage',
    'panel.traceability.sub': 'requirement → scenario → test case coverage derived from declared relationships.',
    'panel.license.title': 'License & source boundary',
    'panel.license.sub': 'What this repository ships, where it came from, and what was deliberately not copied.',

    'empty.requirements': 'No requirement or business-rule assets in the corpus yet.',
    'empty.scenarios': 'No scenario assets in the corpus yet.',
    'empty.cases': 'No test case or script assets in the corpus yet.',
    'empty.sets': 'No test sets defined yet.',
    'empty.plans': 'No test plans defined yet.',
    'empty.runs': 'No test runs recorded yet.',
    'empty.failures': 'No failed, flaky or blocked results recorded.',
    'empty.defects': 'No defect assets in the corpus yet.',
    'empty.evidence': 'No evidence recorded yet.',
    'empty.evidenceAssets': 'No evidence assets in the corpus yet.',
    'empty.assets': 'No assets match the current filters.',
    'empty.risk': 'No uncovered high-risk assets. Nice.',
    'empty.validation': 'Schema, relationships, selectors, snapshots and the QA asset corpus all check out.',
    'empty.snapshots': 'No snapshots yet. Run "qa snapshot create".',
    'empty.gate': 'No gate result yet.',
    'empty.registry': 'Skill registry unavailable.',
    'empty.contracts': 'Contract information unavailable.',
    'empty.evals': 'Eval report unavailable.',
    'empty.workflows': 'No workflow definitions found under workflows/.',
    'empty.traceability': 'Traceability unavailable.',
    'empty.license': 'No license boundary recorded in the registry.',
    'empty.internal': 'Internal data loads when this section is expanded.',
    'corpus.missing': 'No QA asset corpus in qa-data/envelope yet, so there is no {what} to show.',

    'col.asset': 'Asset',
    'col.type': 'Type',
    'col.lifecycle': 'Lifecycle',
    'col.maturity': 'Maturity',
    'col.risk': 'Risk',
    'col.component': 'Component',
    'col.latestResult': 'Latest result',
    'col.tags': 'Tags',
    'col.id': 'ID',
    'col.kind': 'Kind',
    'col.priority': 'Priority',
    'col.scenarios': 'Scenarios',
    'col.cases': 'Cases',
    'col.gap': 'Gap',
    'col.title': 'Title',
    'col.scenarioType': 'Scenario type',
    'col.derivedFrom': 'Derived from',
    'col.covers': 'Covers',
    'col.layer': 'Layer',
    'col.verifiedBy': 'Verified by',
    'col.status': 'Status',
    'col.plan': 'Plan',
    'col.env': 'Environment',
    'col.results': 'Results',
    'col.started': 'Started',
    'col.result': 'Result',
    'col.run': 'Run',
    'col.evidence': 'Evidence',
    'col.state': 'State',
    'col.severity': 'Severity',
    'col.summary': 'Summary',
    'col.evidenceKind': 'Evidence kind',
    'col.captured': 'Captured',
    'col.uri': 'URI',
    'col.check': 'Check',
    'col.detail': 'Detail',

    'filter.search': 'Search',
    'filter.searchPlaceholder': 'Name, id, tag, component…',
    'filter.type': 'Type',
    'filter.lifecycle': 'Lifecycle',
    'filter.risk': 'Risk',
    'filter.clear': 'Clear filters',
    'filter.allTypes': 'All types',
    'filter.allLifecycles': 'All lifecycles',
    'filter.allRisk': 'All risk levels',

    'count.assets': '{filtered} of {total} assets',
    'count.requirements': '{filtered} of {total} requirements & rules',
    'count.scenarios': '{filtered} of {total} scenarios',
    'count.cases': '{filtered} of {total} test cases & scripts',
    'count.sets': '{n} test sets',
    'count.plans': '{n} test plans',
    'count.runs': '{n} runs',
    'count.evidence': '{records} evidence records · {assets} evidence assets',

    'sub.riskDistribution': 'Risk distribution',
    'sub.uncoveredHighRisk': 'Uncovered high-risk assets ({n})',
    'sub.coverageByComponent': 'Passing coverage by component',
    'sub.lifecycleDistribution': 'Lifecycle distribution',
    'sub.latestRun': 'Latest run',
    'sub.runStatus': 'Status distribution · pass rate {rate}% of completed runs',
    'sub.recentRuns': 'All runs',
    'sub.evidenceRecords': 'Run evidence records',
    'sub.evidenceAssets': 'QA evidence assets',
    'sub.gateChecks': 'Checks',
    'sub.gateBlockers': 'Blockers',
    'sub.requirementCoverage': 'Requirement traceability',

    'stat.trackedAssets': 'Tracked assets',
    'stat.executed': 'Executed',
    'stat.passing': 'Passing latest result',
    'stat.passRate': 'Pass rate of executed',
    'stat.notExecuted': 'Not executed',
    'stat.errors': 'Errors',
    'stat.warnings': 'Warnings',
    'stat.assets': 'Assets',
    'stat.runs': 'Runs',
    'stat.dataDigest': 'Data digest',
    'ring.overall': 'overall',
    'ring.aria': 'Overall coverage {percent}%',

    'runs.latestMeta': '{plan} · {environment}',
    'runs.noPlan': 'no plan',
    'runs.noResults': 'no results recorded yet',
    'runs.resultsInline': '{passed}/{total} passed',
    'runs.started': 'started {time}',
    'runs.finished': 'finished {time}',

    'sets.assetsCount': '{n} assets',
    'sets.resolutionError': 'resolution error',
    'sets.zero': 'Resolves to zero assets.',
    'sets.tags': 'tags: {tags}',
    'sets.owner': 'owner: {owner}',
    'sets.more': '+{n} more',

    'plans.ok': 'OK',
    'plans.notOk': 'NOT OK',
    'plans.resolvedAssets': '{n} resolved assets',
    'plans.owner': 'owner {owner}',
    'plans.targets': 'Targets',
    'plans.gates': 'Gates',
    'plans.noGates': 'no gates',

    'failures.total': '{total} failure records, {open} currently open.',
    'failures.caption': 'Failures and blocked results',
    'defects.caption': 'Defects',

    'gate.pass': 'PASS',
    'gate.blocked': 'BLOCKED',
    'gate.skipped': 'skipped',
    'gate.result': 'Verdict',
    'gate.summary': '{pass} pass · {fail} fail · {skipped} skipped',
    'gate.policy': 'Policy',

    'tone.pass': 'pass',
    'tone.fail': 'fail',
    'tone.skipped': 'skipped',

    'internal.col.skill': 'Skill',
    'internal.col.version': 'Version',
    'internal.col.category': 'Category',
    'internal.col.outputs': 'Outputs',
    'internal.col.permissions': 'Permissions',
    'internal.col.dependsOn': 'Depends on',
    'internal.col.evals': 'Evals',
    'internal.col.requirement': 'Requirement',
    'internal.col.testCases': 'Test cases',
    'internal.col.coverage': 'Coverage',
    'internal.stat.bundles': 'Bundles',
    'internal.stat.subskills': 'Sub-skills',
    'internal.stat.evalCases': 'Eval cases',
    'internal.stat.registryInSync': 'Registry in sync',
    'internal.stat.health': 'Health',
    'internal.stat.contractVersion': 'Contract version',
    'internal.stat.payloadSchemas': 'Payload schemas',
    'internal.stat.envelopes': 'Envelopes',
    'internal.stat.cases': 'Cases',
    'internal.stat.notRunBlocked': 'NOT_RUN + BLOCKED',
    'internal.stat.coverage': 'Coverage',
    'internal.stat.requirements': 'Requirements',
    'internal.stat.scenarios': 'Scenarios',
    'internal.stat.testCases': 'Test cases',
    'internal.stat.scripts': 'Scripts',
    'internal.stat.evidence': 'Evidence',
    'internal.stat.projectLicense': 'Project license',
    'internal.stat.skillSource': 'Skill source',
    'internal.stat.upstreamCopies': 'Upstream copies',
    'internal.stat.skillsShipped': 'Skills shipped',
    'internal.readOnly': 'read only',
    'internal.validationResults': 'Validation record results',
    'internal.contractsValidated': '{n} QA assets validate against the envelope, payload and relationship contracts',
    'internal.evalsPassed': '{n} eval cases passed their deterministic static checks (oracle: static_only)',
    'internal.runtimeEvidence': 'Runtime evidence',
    'internal.unsupportedChecks': 'Check types the static harness cannot run (reported BLOCKED, never PASS)',
    'internal.workflowMeta': '{stages} stages · v{version}',
    'internal.workflowValid': 'valid',
    'internal.workflowInvalid': 'invalid',
  },
};

const VALUE_LABELS = {
  zh: {
    passed: '通过',
    failed: '失败',
    running: '运行中',
    blocked: '阻塞',
    cancelled: '已取消',
    skipped: '跳过',
    flaky: '不稳定',
    not_executed: '未执行',
    not_run: '未运行',
    proposed: '待确认',
    active: '启用',
    deprecated: '已废弃',
    archived: '已归档',
    draft: '草稿',
    validated: '已校验',
    reviewed: '已评审',
    proven: '已验证',
    trusted: '可信',
    critical: '严重',
    high: '高',
    medium: '中',
    low: '低',
    experimental: '实验',
    developing: '开发中',
    stable: '稳定',
    hardened: '加固',
    requirement: '需求',
    business_rule: '业务规则',
    scenario: '场景',
    test_case: '测试用例',
    test_script: '测试脚本',
    defect: '缺陷',
    evidence: '证据',
    test_data: '测试数据',
    unit: '单元',
    api: '接口',
    'ui-flow': '界面流程',
    e2e: '端到端',
    contract: '契约',
    security: '安全',
    data: '数据',
    performance: '性能',
    accessibility: '无障碍',
    log: '日志',
    screenshot: '截图',
    trace: '链路',
    report: '报告',
    metric: '指标',
    video: '视频',
    artifact: '产物',
    open: '未关闭',
    'resolved-since': '期间已解决',
    pass: '通过',
    fail: '失败',
    ok: '正常',
    'not ok': '异常',
    yes: '是',
    no: '否',
    none: '无',
    reproducible: '可复现',
    stale: '已过期',
    light: '浅色',
    dark: '深色',
    'no-scenario': '缺场景',
    'no-case': '缺用例',
    covered: '已覆盖',
    'state-transition': '状态迁移',
    'state_transition': '状态迁移',
    happy_path: '正常路径',
    edge_case: '边界场景',
    error: '错误',
    warn: '警告',
  },
  en: {
    'ui-flow': 'ui flow',
    'no-scenario': 'no scenario',
    'no-case': 'no case',
    'resolved-since': 'resolved since',
    'state-transition': 'state transition',
    happy_path: 'happy path',
    edge_case: 'edge case',
  },
};

/* ------------------------------------------------------------------ */
/* Elements and state                                                  */
/* ------------------------------------------------------------------ */

const SECTION_IDS = [
  'overview',
  'requirements',
  'scenarios',
  'cases',
  'sets',
  'plans',
  'runs',
  'failures',
  'evidence',
  'risk',
  'gate',
  'system',
];

const PANEL_TEXT_KEYS = [
  'validation',
  'snapshots',
  'assets',
  'requirements',
  'scenarios',
  'cases',
  'sets',
  'plans',
  'runs',
  'failures',
  'defects',
  'evidence',
  'risk',
  'coverage',
  'gate',
  'registry',
  'contracts',
  'evals',
  'workflows',
  'traceability',
  'license',
];

const FILTER_TEXT = {
  'label-asset-search': 'filter.search',
  'label-asset-type': 'filter.type',
  'label-asset-lifecycle': 'filter.lifecycle',
  'label-asset-risk': 'filter.risk',
  'asset-clear': 'filter.clear',
};

function byId(id) {
  return document.getElementById(id);
}

const elements = {
  title: byId('dashboard-title'),
  subtitle: byId('dashboard-subtitle'),
  skipLink: byId('skip-link'),
  validationPill: byId('validation-pill'),
  updatedAt: byId('updated-at'),
  autoRefresh: byId('auto-refresh'),
  autoRefreshLabel: byId('auto-refresh-label'),
  refreshButton: byId('refresh-button'),
  themeButton: byId('theme-button'),
  langButton: byId('lang-button'),
  errorBanner: byId('error-banner'),
  nav: byId('nav'),
  kpiGrid: byId('kpi-grid'),
  validationContent: byId('validation-content'),
  snapshotsContent: byId('snapshots-content'),
  assetsTableWrap: byId('assets-table-wrap'),
  assetsCount: byId('assets-count'),
  requirementsContent: byId('requirements-content'),
  requirementsCount: byId('requirements-count'),
  scenariosContent: byId('scenarios-content'),
  scenariosCount: byId('scenarios-count'),
  casesContent: byId('cases-content'),
  casesCount: byId('cases-count'),
  setsContent: byId('sets-content'),
  setsCount: byId('sets-count'),
  plansContent: byId('plans-content'),
  plansCount: byId('plans-count'),
  runsContent: byId('runs-content'),
  runsCount: byId('runs-count'),
  failuresContent: byId('failures-content'),
  defectsContent: byId('defects-content'),
  evidenceContent: byId('evidence-content'),
  evidenceCount: byId('evidence-count'),
  riskContent: byId('risk-content'),
  coverageContent: byId('coverage-content'),
  gateContent: byId('gate-content'),
  internalPanel: byId('internal-panel'),
  internalSummary: byId('internal-summary'),
  internalNote: byId('internal-note'),
  registryContent: byId('registry-content'),
  registryCount: byId('registry-count'),
  contractsContent: byId('contracts-content'),
  evalsContent: byId('evals-content'),
  workflowsContent: byId('workflows-content'),
  traceabilityContent: byId('traceability-content'),
  licenseContent: byId('license-content'),
  assetSearch: byId('asset-search'),
  assetType: byId('asset-type'),
  assetLifecycle: byId('asset-lifecycle'),
  assetRisk: byId('asset-risk'),
  assetClear: byId('asset-clear'),
  toast: byId('toast'),
};

const viewElements = Object.fromEntries(SECTION_IDS.map((id) => [id, byId(`view-${id}`)]));

const state = {
  lang: 'zh',
  section: 'overview',
  overview: null,
  validation: null,
  assets: [],
  snapshots: [],
  requirements: null,
  scenarios: null,
  cases: null,
  sets: null,
  plans: null,
  runs: null,
  failures: null,
  evidence: null,
  evidenceAssets: null,
  risk: null,
  gate: null,
  internal: {
    loaded: false,
    skills: null,
    contracts: null,
    evals: null,
    workflows: null,
    traceability: null,
  },
  loading: false,
  internalLoading: false,
  assetFilters: { q: '', type: '', lifecycle: '', risk: '' },
  filterOptionsInitialized: false,
  toastTimer: null,
  dateFormatter: null,
};

const REFRESH_INTERVAL_MS = 20000;
const LANGUAGE_STORAGE_KEY = 'qa-dashboard-lang';
const THEME_STORAGE_KEY = 'qa-dashboard-theme';

/* ------------------------------------------------------------------ */
/* Text helpers                                                        */
/* ------------------------------------------------------------------ */

function t(key, vars) {
  const dict = MESSAGES[state.lang] ?? MESSAGES.zh;
  let text = dict[key] ?? MESSAGES.en[key] ?? key;
  if (vars) {
    text = text.replace(/\{(\w+)\}/g, (match, name) =>
      vars[name] === undefined || vars[name] === null ? match : String(vars[name]),
    );
  }
  return text;
}

function prettify(value) {
  return String(value ?? '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Localized label for an enum-ish value (status, kind, risk level, …). */
function valueLabel(value) {
  if (value === null || value === undefined || value === '') return '—';
  const key = String(value);
  const dict = VALUE_LABELS[state.lang] ?? {};
  return dict[key] ?? dict[key.toLowerCase()] ?? prettify(key);
}

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  if (!state.dateFormatter) {
    let locale = 'zh-CN';
    try {
      locale = state.lang === 'zh' ? 'zh-CN' : 'en-US';
      state.dateFormatter = new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return String(value);
    }
  }
  try {
    return state.dateFormatter.format(date);
  } catch {
    return String(value);
  }
}

/* ------------------------------------------------------------------ */
/* DOM helpers                                                         */
/* ------------------------------------------------------------------ */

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

function valuePill(value, tone) {
  return pill(valueLabel(value), tone);
}

function runTone(status) {
  return (
    { passed: 'success', failed: 'danger', running: 'info', blocked: 'warning', cancelled: 'neutral' }[
      status
    ] ?? 'neutral'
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

function corpusLifecycleTone(level) {
  return (
    {
      draft: 'neutral',
      validated: 'info',
      reviewed: 'info',
      proven: 'success',
      trusted: 'success',
      deprecated: 'warning',
      archived: 'neutral',
    }[level] ?? 'neutral'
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
        el('span', { class: 'bar-label', text: valueLabel(name) }),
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

function emptyParagraph(text) {
  return el('p', { class: 'empty', text });
}

function corpusMissingText(what) {
  return t('corpus.missing', { what });
}

/* ------------------------------------------------------------------ */
/* Chrome: navigation, static texts, language                          */
/* ------------------------------------------------------------------ */

function renderNav() {
  elements.nav.setAttribute('aria-label', t('navAria'));
  const links = SECTION_IDS.map((id) => {
    const active = state.section === id;
    const link = el('a', {
      class: active ? 'tab tab-active' : 'tab',
      href: `#${id}`,
      text: t(`nav.${id}`),
      ...(active ? { 'aria-current': 'page' } : {}),
    });
    link.addEventListener('click', (event) => {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      showSection(id);
    });
    return link;
  });
  elements.nav.replaceChildren(...links);
}

function showSection(id) {
  if (!SECTION_IDS.includes(id)) return;
  state.section = id;
  for (const sectionId of SECTION_IDS) {
    const view = viewElements[sectionId];
    if (!view) continue;
    view.hidden = sectionId !== id;
  }
  renderNav();
  // Deep links (#requirements, #gate, …) and the back button keep working.
  try {
    const target = `#${id}`;
    if (typeof window.history?.replaceState === 'function' && window.location?.hash !== target) {
      window.history.replaceState(null, '', target);
    }
  } catch {
    // the hash is a convenience, never a requirement
  }
}

/** The section named in the URL hash, if it is one we know. */
function sectionFromHash() {
  try {
    const raw = typeof window.location?.hash === 'string' ? window.location.hash : '';
    const id = raw.replace(/^#/, '');
    return SECTION_IDS.includes(id) ? id : null;
  } catch {
    return null;
  }
}

function applyStaticTexts() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  if (document.documentElement.dataset) document.documentElement.dataset.lang = state.lang;
  const project = state.overview?.project ?? null;
  const title = t('appTitle');
  elements.title.textContent = title;
  document.title = project ? `${title} · ${project}` : title;
  elements.subtitle.textContent = state.overview
    ? `${project ?? t('unnamedProject')}`
    : t('loadingSubtitle');
  elements.skipLink.textContent = t('skipToMain');
  elements.autoRefreshLabel.textContent = t('autoRefresh');
  elements.refreshButton.textContent = t('refresh');
  elements.langButton.textContent = t('langButton');
  elements.langButton.setAttribute('aria-label', t('langButtonAria'));
  elements.themeButton.setAttribute('aria-label', t('themeButtonAria'));
  elements.internalSummary.textContent = t('panel.internal.summary');
  elements.internalNote.textContent = t('panel.internal.note');
  for (const key of PANEL_TEXT_KEYS) {
    const heading = byId(`title-${key}`);
    if (heading) heading.textContent = t(`panel.${key}.title`);
    const sub = byId(`sub-${key}`);
    if (sub) sub.textContent = t(`panel.${key}.sub`);
  }
  for (const [elementId, messageKey] of Object.entries(FILTER_TEXT)) {
    const node = byId(elementId);
    if (node) node.textContent = t(messageKey);
  }
  elements.assetSearch.setAttribute('placeholder', t('filter.searchPlaceholder'));
  elements.validationPill.textContent = state.validation ? validationPillText() : t('validating');
  updateThemeButton();
}

function validationPillText() {
  const validation = state.validation;
  if (!validation) return t('validating');
  if (validation.ok) {
    return validation.warnings?.length
      ? t('validationPassWarnings', { n: validation.warnings.length })
      : t('validationPass');
  }
  return t('validationFail', { n: validation.errors?.length ?? 0 });
}

function currentLang() {
  return state.lang === 'en' ? 'en' : 'zh';
}

function applyLanguage(lang, { persist = true, announce = false } = {}) {
  state.lang = lang === 'en' ? 'en' : 'zh';
  state.dateFormatter = null;
  if (persist) {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, state.lang);
    } catch {
      // language still applies for this session
    }
  }
  applyStaticTexts();
  renderNav();
  renderAll();
  if (announce) {
    showToast(t(state.lang === 'zh' ? 'toast.langSwitched' : 'toast.langSwitchedEn'));
  }
}

function initLanguage() {
  let saved = null;
  try {
    saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    saved = null;
  }
  state.lang = saved === 'en' ? 'en' : 'zh';
  state.dateFormatter = null;
  applyStaticTexts();
  renderNav();
}

function toggleLanguage() {
  applyLanguage(currentLang() === 'zh' ? 'en' : 'zh', { announce: true });
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

function renderKpis() {
  const summary = state.overview;
  if (!summary) return;
  const objects = summary.objects ?? {};
  const gate = summary.gate ?? { passed: true, blockers: [] };
  const cards = [
    {
      label: t('kpi.assets'),
      value: summary.totals.assets,
      sub: t('kpi.assetsSub', {
        active: summary.assets.active,
        proposed: summary.assets.proposed,
        deprecated: summary.assets.deprecated,
      }),
    },
    {
      label: t('kpi.coverage'),
      value: `${summary.coverage.overall_percent}%`,
      sub: t('kpi.coverageSub', {
        passing: summary.coverage.passing_assets,
        tracked: summary.coverage.tracked_assets,
      }),
      tone:
        summary.coverage.overall_percent >= 80
          ? 'success'
          : summary.coverage.overall_percent >= 50
            ? 'info'
            : 'warning',
    },
    {
      label: t('kpi.risk'),
      value: summary.risk.high_risk_uncovered,
      sub: t('kpi.riskSub', { total: summary.risk.high_risk_total }),
      tone: summary.risk.high_risk_uncovered > 0 ? 'danger' : 'success',
    },
    {
      label: t('kpi.objects'),
      value: `${objects.requirements ?? 0} · ${objects.scenarios ?? 0}`,
      sub: t('kpi.objectsSub', { cases: objects.cases ?? 0, defects: objects.defects ?? 0 }),
    },
    {
      label: t('kpi.latestRun'),
      value: '—',
      valueNode: summary.runs.latest
        ? valuePill(summary.runs.latest.status, runTone(summary.runs.latest.status))
        : null,
      sub: summary.runs.latest
        ? t('kpi.latestRunSub', {
            id: summary.runs.latest.id,
            environment: summary.runs.latest.environment ?? t('kpi.unknownEnv'),
          })
        : t('kpi.noRuns'),
    },
    {
      label: t('kpi.openFailures'),
      value: summary.failures.open,
      sub: t('kpi.openFailuresSub', { total: summary.failures.total }),
      tone: summary.failures.open > 0 ? 'danger' : 'success',
    },
    {
      label: t('kpi.gate'),
      value: gate.passed ? t('gate.pass') : t('gate.blocked'),
      sub: gate.passed
        ? t('kpi.gateSubPass')
        : t('kpi.gateSub', { n: gate.blockers?.length ?? 0 }),
      tone: gate.passed ? 'success' : 'danger',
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

function renderValidation() {
  const validation = state.validation;
  if (!validation) {
    elements.validationContent.replaceChildren(emptyParagraph(t('loading')));
    return;
  }
  const checked = validation.checked ?? {};
  const stats = el(
    'div',
    { class: 'mini-stats' },
    miniStat(
      t('stat.errors'),
      validation.errors.length,
      validation.errors.length ? 'danger' : 'success',
    ),
    miniStat(
      t('stat.warnings'),
      validation.warnings.length,
      validation.warnings.length ? 'warning' : 'neutral',
    ),
    miniStat(t('stat.assets'), checked.assets ?? 0),
    miniStat(t('stat.runs'), checked.test_runs ?? 0),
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
    nodes.push(emptyParagraph(t('empty.validation')));
  }
  if (validation.snapshot?.current_digest) {
    nodes.push(
      el('p', {
        class: 'card-foot',
        text: `${t('stat.dataDigest')}: ${validation.snapshot.current_digest}`,
      }),
    );
  }
  elements.validationContent.replaceChildren(...nodes);
}

function renderSnapshots() {
  const summary = state.overview;
  if (!summary) return;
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
            latest.reproducible ? valueLabel('reproducible') : valueLabel('stale'),
            latest.reproducible ? 'success' : 'danger',
          ),
        ),
        el('code', { class: 'digest', text: latest.data_digest ?? '—' }),
        el('p', {
          class: 'card-foot',
          text: `${t('stat.dataDigest')}: ${summary.snapshots.current_digest}`,
        }),
      ),
    );
  } else {
    nodes.push(emptyParagraph(t('empty.snapshots')));
  }
  if (state.snapshots.length > 1) {
    nodes.push(
      el(
        'ul',
        { class: 'snapshot-list' },
        state.snapshots.map((snapshot) =>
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
                snapshot.reproducible ? valueLabel('reproducible') : valueLabel('stale'),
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

/* ------------------------------------------------------------------ */
/* Test asset inventory (overview)                                     */
/* ------------------------------------------------------------------ */

function fillSelect(select, values, current, placeholder) {
  const options = [el('option', { value: '' }, placeholder)];
  for (const value of values) options.push(el('option', { value }, valueLabel(value)));
  select.replaceChildren(...options);
  select.value = values.includes(current) ? current : '';
}

function initAssetFilterOptions() {
  const typeValues = [...new Set(state.assets.map((asset) => asset.asset_type))].sort();
  const lifecycleValues = [...new Set(state.assets.map((asset) => asset.lifecycle_status))].sort();
  const riskValues = ['critical', 'high', 'medium', 'low'].filter((level) =>
    state.assets.some((asset) => asset.risk_level === level),
  );
  fillSelect(elements.assetType, typeValues, state.assetFilters.type, t('filter.allTypes'));
  fillSelect(
    elements.assetLifecycle,
    lifecycleValues,
    state.assetFilters.lifecycle,
    t('filter.allLifecycles'),
  );
  fillSelect(elements.assetRisk, riskValues, state.assetFilters.risk, t('filter.allRisk'));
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

  elements.assetsCount.textContent = t('count.assets', {
    filtered: filtered.length,
    total: state.assets.length,
  });
  if (!filtered.length) {
    elements.assetsTableWrap.replaceChildren(emptyParagraph(t('empty.assets')));
    return;
  }
  const table = buildTable(
    [
      {
        header: t('col.asset'),
        cell: (row) =>
          el(
            'div',
            { class: 'cell-stack' },
            el('span', { class: 'cell-primary', text: row.name }),
            el('code', { class: 'cell-secondary', text: row.id }),
          ),
      },
      { header: t('col.type'), cell: (row) => valuePill(row.asset_type, 'neutral') },
      {
        header: t('col.lifecycle'),
        cell: (row) => valuePill(row.lifecycle_status, lifecycleTone(row.lifecycle_status)),
      },
      { header: t('col.maturity'), cell: (row) => valueLabel(row.maturity_level) },
      { header: t('col.risk'), cell: (row) => valuePill(row.risk_level, riskTone(row.risk_level)) },
      { header: t('col.component'), cell: (row) => row.related_component },
      {
        header: t('col.latestResult'),
        cell: (row) =>
          row.latest_result
            ? valuePill(row.latest_result.status, resultTone(row.latest_result.status))
            : pill(valueLabel('not_run'), 'neutral'),
      },
      {
        header: t('col.tags'),
        cell: (row) =>
          el(
            'div',
            { class: 'chip-row' },
            (row.tags ?? []).slice(0, 5).map((tag) => el('span', { class: 'chip chip-sm', text: tag })),
          ),
      },
    ],
    filtered,
    t('panel.assets.title'),
  );
  elements.assetsTableWrap.replaceChildren(table);
}

/* ------------------------------------------------------------------ */
/* Requirements, scenarios, test cases                                 */
/* ------------------------------------------------------------------ */

function renderRequirements() {
  const payload = state.requirements;
  if (!payload) return;
  elements.requirementsCount.textContent = t('count.requirements', {
    filtered: payload.count,
    total: payload.total,
  });
  if (payload.count === 0) {
    elements.requirementsContent.replaceChildren(
      emptyParagraph(payload.total === 0 ? corpusMissingText(t('nav.requirements')) : t('empty.requirements')),
    );
    return;
  }
  elements.requirementsContent.replaceChildren(
    buildTable(
      [
        {
          header: t('col.id'),
          cell: (row) =>
            el(
              'div',
              { class: 'cell-stack' },
              el('code', { class: 'cell-primary', text: row.asset_id }),
              el('span', { class: 'cell-secondary', text: row.title }),
            ),
        },
        { header: t('col.kind'), cell: (row) => valuePill(row.kind, 'neutral') },
        { header: t('col.lifecycle'), cell: (row) => valuePill(row.lifecycle, corpusLifecycleTone(row.lifecycle)) },
        { header: t('col.priority'), cell: (row) => (row.priority ? valueLabel(row.priority) : '—') },
        { header: t('col.scenarios'), cell: (row) => row.scenarios.length },
        { header: t('col.cases'), cell: (row) => row.test_cases.length },
        {
          header: t('col.gap'),
          cell: (row) => (row.gap ? pill(valueLabel(row.gap), 'warning') : pill(valueLabel('covered'), 'success')),
        },
        {
          header: t('col.component'),
          cell: (row) => row.components.join(', ') || '—',
        },
      ],
      payload.items,
      t('panel.requirements.title'),
    ),
  );
}

function renderScenarios() {
  const payload = state.scenarios;
  if (!payload) return;
  elements.scenariosCount.textContent = t('count.scenarios', {
    filtered: payload.count,
    total: payload.total,
  });
  if (payload.count === 0) {
    elements.scenariosContent.replaceChildren(
      emptyParagraph(payload.total === 0 ? corpusMissingText(t('nav.scenarios')) : t('empty.scenarios')),
    );
    return;
  }
  elements.scenariosContent.replaceChildren(
    buildTable(
      [
        {
          header: t('col.id'),
          cell: (row) =>
            el(
              'div',
              { class: 'cell-stack' },
              el('code', { class: 'cell-primary', text: row.asset_id }),
              el('span', { class: 'cell-secondary', text: row.title }),
            ),
        },
        { header: t('col.lifecycle'), cell: (row) => valuePill(row.lifecycle, corpusLifecycleTone(row.lifecycle)) },
        { header: t('col.scenarioType'), cell: (row) => (row.scenario_type ? valueLabel(row.scenario_type) : '—') },
        { header: t('col.risk'), cell: (row) => (row.risk_level ? valuePill(row.risk_level, riskTone(row.risk_level)) : '—') },
        { header: t('col.derivedFrom'), cell: (row) => row.derived_from.join(', ') || '—' },
        { header: t('col.cases'), cell: (row) => row.test_cases.length },
      ],
      payload.items,
      t('panel.scenarios.title'),
    ),
  );
}

function renderCases() {
  const payload = state.cases;
  if (!payload) return;
  elements.casesCount.textContent = t('count.cases', {
    filtered: payload.count,
    total: payload.total,
  });
  if (payload.count === 0) {
    elements.casesContent.replaceChildren(
      emptyParagraph(payload.total === 0 ? corpusMissingText(t('nav.cases')) : t('empty.cases')),
    );
    return;
  }
  elements.casesContent.replaceChildren(
    buildTable(
      [
        {
          header: t('col.id'),
          cell: (row) =>
            el(
              'div',
              { class: 'cell-stack' },
              el('code', { class: 'cell-primary', text: row.asset_id }),
              el('span', { class: 'cell-secondary', text: row.title }),
            ),
        },
        { header: t('col.kind'), cell: (row) => valuePill(row.kind, row.kind === 'test_script' ? 'info' : 'neutral') },
        { header: t('col.lifecycle'), cell: (row) => valuePill(row.lifecycle, corpusLifecycleTone(row.lifecycle)) },
        { header: t('col.layer'), cell: (row) => (row.layer ? valueLabel(row.layer) : '—') },
        { header: t('col.priority'), cell: (row) => (row.priority ? valueLabel(row.priority) : '—') },
        { header: t('col.covers'), cell: (row) => row.covers.join(', ') || '—' },
        {
          header: t('col.verifiedBy'),
          cell: (row) => row.verified_by.join(', ') || '—',
        },
      ],
      payload.items,
      t('panel.cases.title'),
    ),
  );
}

/* ------------------------------------------------------------------ */
/* Test sets and test plans                                            */
/* ------------------------------------------------------------------ */

function renderSets() {
  const payload = state.sets;
  if (!payload) return;
  const sets = payload.items ?? [];
  elements.setsCount.textContent = t('count.sets', { n: sets.length });
  if (!sets.length) {
    elements.setsContent.replaceChildren(emptyParagraph(t('empty.sets')));
    return;
  }
  elements.setsContent.replaceChildren(
    el(
      'div',
      { class: 'card-grid' },
      sets.map((testSet) => {
        const resolution = testSet.resolution ?? {};
        const ids = resolution.ids ?? [];
        const paramEntries = Object.entries(testSet.params ?? {});
        const chips = ids.slice(0, 10).map((id) => el('span', { class: 'chip', text: id }));
        if (ids.length > 10) chips.push(el('span', { class: 'chip chip-more', text: t('sets.more', { n: ids.length - 10 }) }));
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
              resolution.ok
                ? t('sets.assetsCount', { n: resolution.count ?? 0 })
                : t('sets.resolutionError'),
              resolution.ok ? 'info' : 'danger',
            ),
          ),
          testSet.description ? el('p', { class: 'card-text', text: testSet.description }) : null,
          el('code', {
            class: 'selector',
            text: testSet.selector_description ?? resolution.selector_description ?? '—',
          }),
          paramEntries.length
            ? el(
                'div',
                { class: 'chip-row' },
                paramEntries.map(([key, value]) =>
                  el('span', { class: 'chip', text: `${key}=${JSON.stringify(value)}` }),
                ),
              )
            : null,
          resolution.ok
            ? chips.length
              ? el('div', { class: 'chip-row' }, chips)
              : el('p', { class: 'card-text', text: t('sets.zero') })
            : el('p', { class: 'error-text', text: resolution.error ?? '—' }),
          el('p', {
            class: 'card-foot',
            text: [
              t('sets.tags', { tags: (testSet.tags ?? []).join(', ') || '—' }),
              testSet.owner ? t('sets.owner', { owner: testSet.owner }) : null,
            ]
              .filter(Boolean)
              .join(' · '),
          }),
        );
      }),
    ),
  );
}

function normalizePlans() {
  return (state.plans?.items ?? []).map((plan) => {
    const resolution = plan.resolution ?? {};
    return {
      id: plan.id,
      name: plan.name,
      objective: plan.objective ?? null,
      risk_level: plan.risk_level ?? null,
      owner: plan.owner ?? null,
      params: resolution.params ?? plan.params ?? {},
      ok: resolution.ok === true,
      count: resolution.count ?? 0,
      ids: resolution.ids ?? [],
      gates: resolution.gates ?? [],
      targets: resolution.targets ?? [],
      errors: resolution.errors ?? [],
    };
  });
}

function renderPlans() {
  const payload = state.plans;
  if (!payload) return;
  const plans = normalizePlans();
  elements.plansCount.textContent = t('count.plans', { n: plans.length });
  if (!plans.length) {
    elements.plansContent.replaceChildren(emptyParagraph(t('empty.plans')));
    return;
  }
  elements.plansContent.replaceChildren(
    el(
      'div',
      { class: 'card-grid card-grid-wide' },
      plans.map((plan) => {
        const paramEntries = Object.entries(plan.params ?? {});
        const targetRows = plan.targets.map((target) =>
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
                  text: `→ ${target.count}${target.description ? ` · ${target.description}` : ''}`,
                }),
              ),
        );
        const gateRows = plan.gates.map((gate) =>
          el(
            'li',
            { class: `gate ${gate.passed ? 'gate-pass' : 'gate-fail'}` },
            el('span', { class: 'gate-mark', 'aria-hidden': 'true', text: gate.passed ? '✓' : '✗' }),
            el('span', {}, el('strong', { text: gate.type }), ` — ${gate.detail}`),
          ),
        );
        const idChips = plan.ids
          .slice(0, 8)
          .map((id) => el('span', { class: 'chip', text: id }));
        if (plan.ids.length > 8) {
          idChips.push(el('span', { class: 'chip chip-more', text: t('sets.more', { n: plan.ids.length - 8 }) }));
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
              plan.risk_level ? valuePill(plan.risk_level, riskTone(plan.risk_level)) : null,
              pill(plan.ok ? t('plans.ok') : t('plans.notOk'), plan.ok ? 'success' : 'danger'),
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
            el('span', { text: t('plans.resolvedAssets', { n: plan.count }) }),
            plan.owner ? el('span', { class: 'muted', text: t('plans.owner', { owner: plan.owner }) }) : null,
          ),
          targetRows.length ? el('ul', { class: 'target-list' }, targetRows) : null,
          gateRows.length
            ? el('ul', { class: 'gate-list' }, gateRows)
            : el('p', { class: 'card-foot', text: t('plans.noGates') }),
          plan.errors.length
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

/* ------------------------------------------------------------------ */
/* Runs, failures, defects, evidence                                   */
/* ------------------------------------------------------------------ */

function renderRuns() {
  const payload = state.runs;
  if (!payload) return;
  const runs = [...(payload.items ?? [])]
    .sort((a, b) => (Date.parse(b.started_at ?? '') || 0) - (Date.parse(a.started_at ?? '') || 0));
  elements.runsCount.textContent = t('count.runs', { n: runs.length });

  const nodes = [];
  const latest = runs[0] ?? null;
  if (latest) {
    const results = Array.isArray(latest.results) ? latest.results : [];
    const counts = {};
    for (const result of results) counts[result.status] = (counts[result.status] ?? 0) + 1;
    const countChips = Object.entries(counts).map(([status, value]) =>
      pill(`${valueLabel(status)} ${value}`, resultTone(status)),
    );
    nodes.push(
      el(
        'div',
        { class: 'latest-run' },
        el(
          'div',
          { class: 'latest-head' },
          el('code', { class: 'run-id', text: latest.id }),
          valuePill(latest.status, runTone(latest.status)),
          latest.name ? el('span', { class: 'muted small', text: latest.name }) : null,
        ),
        el('p', {
          class: 'card-text',
          text: [
            latest.plan_id ?? latest.test_set_id ?? t('runs.noPlan'),
            latest.environment ?? t('kpi.unknownEnv'),
            latest.commit ? `@ ${latest.commit}` : null,
          ]
            .filter(Boolean)
            .join(' · '),
        }),
        el('p', {
          class: 'card-foot',
          text: t('runs.started', { time: formatTime(latest.started_at) }),
        }),
        el(
          'div',
          { class: 'chip-row' },
          countChips.length ? countChips : el('span', { class: 'muted small', text: t('runs.noResults') }),
        ),
      ),
    );
  } else {
    nodes.push(emptyParagraph(t('empty.runs')));
  }

  const summaryRuns = state.overview?.runs;
  if (summaryRuns) {
    nodes.push(
      el('h3', {
        class: 'subhead',
        text: t('sub.runStatus', { rate: summaryRuns.pass_rate_percent }),
      }),
      el(
        'div',
        { class: 'chip-row' },
        Object.entries(summaryRuns.by_status ?? {}).map(([status, value]) =>
          pill(`${valueLabel(status)} ${value}`, runTone(status)),
        ),
      ),
    );
  }

  if (runs.length) {
    nodes.push(el('h3', { class: 'subhead', text: t('sub.recentRuns') }));
    nodes.push(
      buildTable(
        [
          {
            header: t('col.run'),
            cell: (row) =>
              el(
                'div',
                { class: 'cell-stack' },
                el('code', { class: 'cell-primary', text: row.id }),
                row.name ? el('span', { class: 'cell-secondary', text: row.name }) : null,
              ),
          },
          { header: t('col.status'), cell: (row) => valuePill(row.status, runTone(row.status)) },
          { header: t('col.plan'), cell: (row) => row.plan_id ?? row.test_set_id ?? '—' },
          { header: t('col.env'), cell: (row) => row.environment ?? '—' },
          {
            header: t('col.results'),
            cell: (row) => {
              const results = Array.isArray(row.results) ? row.results : [];
              const passed = results.filter((result) => result.status === 'passed').length;
              return t('runs.resultsInline', { passed, total: results.length });
            },
          },
          { header: t('col.started'), cell: (row) => formatTime(row.started_at) },
        ],
        runs,
        t('panel.runs.title'),
      ),
    );
  }
  elements.runsContent.replaceChildren(...nodes);
}

function renderFailures() {
  const payload = state.failures;
  if (!payload) return;
  const items = payload.items ?? [];
  if (!items.length) {
    elements.failuresContent.replaceChildren(emptyParagraph(t('empty.failures')));
  } else {
    elements.failuresContent.replaceChildren(
      el('p', {
        class: 'panel-note',
        text: t('failures.total', { total: payload.total, open: payload.open }),
      }),
      buildTable(
        [
          {
            header: t('col.asset'),
            cell: (row) =>
              el(
                'div',
                { class: 'cell-stack' },
                el('span', { class: 'cell-primary', text: row.asset_name }),
                el('code', { class: 'cell-secondary', text: row.asset_id }),
              ),
          },
          { header: t('col.risk'), cell: (row) => (row.risk_level ? valuePill(row.risk_level, riskTone(row.risk_level)) : '—') },
          { header: t('col.component'), cell: (row) => row.related_component ?? '—' },
          { header: t('col.result'), cell: (row) => valuePill(row.status, resultTone(row.status)) },
          {
            header: t('col.run'),
            cell: (row) =>
              el(
                'div',
                { class: 'cell-stack' },
                el('code', { class: 'cell-secondary', text: row.run_id }),
                el('span', { class: 'cell-secondary', text: row.run_environment ?? '' }),
              ),
          },
          {
            header: t('col.state'),
            cell: (row) =>
              pill(
                row.is_latest ? valueLabel('open') : valueLabel('resolved-since'),
                row.is_latest ? 'danger' : 'success',
              ),
          },
          {
            header: t('col.evidence'),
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
        items,
        t('failures.caption'),
      ),
    );
  }
  renderDefects();
}

function renderDefects() {
  const defects = state.failures?.defects ?? [];
  if (!defects.length) {
    elements.defectsContent.replaceChildren(emptyParagraph(t('empty.defects')));
    return;
  }
  elements.defectsContent.replaceChildren(
    buildTable(
      [
        {
          header: t('col.id'),
          cell: (row) =>
            el(
              'div',
              { class: 'cell-stack' },
              el('code', { class: 'cell-primary', text: row.asset_id }),
              el('span', { class: 'cell-secondary', text: row.summary ?? row.title }),
            ),
        },
        {
          header: t('col.severity'),
          cell: (row) => (row.severity ? valuePill(row.severity, riskTone(row.severity)) : '—'),
        },
        { header: t('col.component'), cell: (row) => row.component ?? '—' },
        { header: t('col.lifecycle'), cell: (row) => valuePill(row.lifecycle, corpusLifecycleTone(row.lifecycle)) },
        { header: t('col.evidence'), cell: (row) => row.evidenced_by.length },
      ],
      defects,
      t('defects.caption'),
    ),
  );
}

function renderEvidence() {
  const payload = state.evidence;
  if (!payload) return;
  const records = payload.items ?? [];
  const assets = state.evidenceAssets?.items ?? [];
  elements.evidenceCount.textContent = t('count.evidence', {
    records: records.length,
    assets: assets.length,
  });
  const nodes = [];
  if (records.length) {
    nodes.push(el('h3', { class: 'subhead', text: t('sub.evidenceRecords') }));
    nodes.push(
      buildTable(
        [
          {
            header: t('col.id'),
            cell: (row) =>
              el(
                'div',
                { class: 'cell-stack' },
                el('code', { class: 'cell-primary', text: row.id }),
                el('span', { class: 'cell-secondary', text: row.summary ?? '' }),
              ),
          },
          { header: t('col.evidenceKind'), cell: (row) => valuePill(row.kind, 'neutral') },
          { header: t('col.run'), cell: (row) => row.run_id ?? '—' },
          { header: t('col.asset'), cell: (row) => row.asset_id ?? '—' },
          { header: t('col.captured'), cell: (row) => formatTime(row.captured_at) },
          { header: t('col.uri'), cell: (row) => row.uri ?? '—' },
        ],
        records,
        t('sub.evidenceRecords'),
      ),
    );
  }
  if (assets.length) {
    nodes.push(el('h3', { class: 'subhead', text: t('sub.evidenceAssets') }));
    nodes.push(
      buildTable(
        [
          {
            header: t('col.id'),
            cell: (row) =>
              el(
                'div',
                { class: 'cell-stack' },
                el('code', { class: 'cell-primary', text: row.asset_id }),
                el('span', { class: 'cell-secondary', text: row.summary ?? row.title }),
              ),
          },
          { header: t('col.evidenceKind'), cell: (row) => (row.evidence_kind ? valueLabel(row.evidence_kind) : '—') },
          { header: t('col.run'), cell: (row) => row.run_id ?? '—' },
          { header: t('col.lifecycle'), cell: (row) => valuePill(row.lifecycle, corpusLifecycleTone(row.lifecycle)) },
        ],
        assets,
        t('sub.evidenceAssets'),
      ),
    );
  }
  if (!nodes.length) {
    nodes.push(emptyParagraph(t('empty.evidence')));
  }
  elements.evidenceContent.replaceChildren(...nodes);
}

/* ------------------------------------------------------------------ */
/* Risk and coverage                                                   */
/* ------------------------------------------------------------------ */

function renderRisk() {
  const report = state.risk;
  if (!report) return;
  const distribution = report.risk.distribution ?? {};
  const nodes = [];
  if (report.blockers?.length) {
    nodes.push(
      el(
        'ul',
        { class: 'finding-list' },
        report.blockers.map((blocker) =>
          el(
            'li',
            { class: 'finding finding-error' },
            el('span', { class: 'finding-badge finding-badge-error', text: 'BLOCK' }),
            el('span', { class: 'finding-message', text: blocker }),
          ),
        ),
      ),
    );
  }
  nodes.push(el('h3', { class: 'subhead', text: t('sub.riskDistribution') }));
  nodes.push(
    barList(
      [
        ['critical', distribution.critical ?? 0],
        ['high', distribution.high ?? 0],
        ['medium', distribution.medium ?? 0],
        ['low', distribution.low ?? 0],
      ],
      { toneFor: (name) => riskTone(name) },
    ),
  );
  nodes.push(
    el('h3', {
      class: 'subhead',
      text: t('sub.uncoveredHighRisk', { n: report.risk.high_risk_uncovered }),
    }),
  );
  if (report.risk.uncovered.length) {
    nodes.push(
      el(
        'ul',
        { class: 'asset-list' },
        report.risk.uncovered.map((asset) =>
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
              valuePill(asset.risk_level, riskTone(asset.risk_level)),
              valuePill(asset.latest_status, resultTone(asset.latest_status)),
              el('span', {
                class: 'muted small',
                text: `${asset.related_component}${asset.latest_run_id ? ` · ${asset.latest_run_id}` : ''}`,
              }),
            ),
          ),
        ),
      ),
    );
  } else {
    nodes.push(emptyParagraph(t('empty.risk')));
  }
  elements.riskContent.replaceChildren(...nodes);
}

function renderCoverage() {
  const report = state.risk;
  if (!report) return;
  const coverage = report.coverage;
  const percentValue = Math.max(0, Math.min(100, Number(coverage.overall_percent) || 0));
  const ring = el(
    'div',
    { class: 'ring', role: 'img', 'aria-label': t('ring.aria', { percent: coverage.overall_percent }) },
    el(
      'div',
      { class: 'ring-inner' },
      el('span', { class: 'ring-value', text: `${coverage.overall_percent}%` }),
      el('span', { class: 'ring-label', text: t('ring.overall') }),
    ),
  );
  ring.style.setProperty('--value', `${percentValue * 3.6}deg`);

  const stats = el(
    'div',
    { class: 'stat-list' },
    statRow(t('stat.trackedAssets'), String(coverage.tracked_assets)),
    statRow(t('stat.executed'), `${coverage.executed_assets} (${coverage.executed_percent}%)`),
    statRow(
      t('stat.passing'),
      `${coverage.passing_assets} (${coverage.overall_percent}%)`,
    ),
    statRow(t('stat.passRate'), `${coverage.pass_rate_percent}%`),
    statRow(t('stat.notExecuted'), String(coverage.not_executed_assets)),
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

  const nodes = [
    el('div', { class: 'coverage-summary' }, ring, stats),
    el('h3', { class: 'subhead', text: t('sub.coverageByComponent') }),
    componentBars,
    el('h3', { class: 'subhead', text: t('sub.requirementCoverage') }),
  ];
  const requirements = report.requirements;
  if (requirements.total === 0) {
    nodes.push(emptyParagraph(corpusMissingText(t('nav.requirements'))));
  } else {
    nodes.push(
      el('p', {
        class: 'panel-note',
        text: `${requirements.covered}/${requirements.total} (${requirements.coverage_percent}%)`,
      }),
    );
    if (requirements.gaps.length) {
      nodes.push(
        el(
          'ul',
          { class: 'finding-list' },
          requirements.gaps.map((gap) =>
            el(
              'li',
              { class: 'finding finding-warn' },
              el('span', { class: 'finding-badge finding-badge-warn', text: valueLabel(gap.gap) }),
              el('span', { class: 'finding-code', text: gap.requirement_id }),
              el('span', { class: 'finding-message', text: gap.title }),
            ),
          ),
        ),
      );
    }
  }
  elements.coverageContent.replaceChildren(...nodes);
}

/* ------------------------------------------------------------------ */
/* Release gate                                                        */
/* ------------------------------------------------------------------ */

function renderGate() {
  const report = state.gate;
  if (!report) return;
  const nodes = [
    el(
      'div',
      { class: 'mini-stats' },
      miniStat(
        t('gate.result'),
        report.passed ? t('gate.pass') : t('gate.blocked'),
        report.passed ? 'success' : 'danger',
      ),
      miniStat(t('tone.pass'), report.summary.pass, 'success'),
      miniStat(t('tone.fail'), report.summary.fail, report.summary.fail ? 'danger' : 'neutral'),
      miniStat(t('gate.skipped'), report.summary.skipped),
    ),
    el('p', {
      class: 'panel-note',
      text: t('gate.summary', {
        pass: report.summary.pass,
        fail: report.summary.fail,
        skipped: report.summary.skipped,
      }),
    }),
    buildTable(
      [
        {
          header: t('col.check'),
          cell: (row) =>
            el(
              'div',
              { class: 'cell-stack' },
              el('span', { class: 'cell-primary', text: row.title }),
              el('code', { class: 'cell-secondary', text: row.id }),
            ),
        },
        {
          header: t('col.status'),
          cell: (row) =>
            pill(
              row.status === 'pass' ? t('gate.pass') : row.status === 'fail' ? t('gate.blocked') : t('gate.skipped'),
              row.status === 'pass' ? 'success' : row.status === 'fail' ? 'danger' : 'neutral',
            ),
        },
        { header: t('col.detail'), cell: (row) => row.detail },
      ],
      report.checks,
      t('panel.gate.title'),
    ),
  ];
  if (report.blockers?.length) {
    nodes.push(
      el('h3', { class: 'subhead', text: t('sub.gateBlockers') }),
      el(
        'ul',
        { class: 'finding-list' },
        report.blockers.map((blocker) =>
          el(
            'li',
            { class: 'finding finding-error' },
            el('span', { class: 'finding-badge finding-badge-error', text: 'BLOCK' }),
            el('span', { class: 'finding-message', text: blocker }),
          ),
        ),
      ),
    );
  }
  nodes.push(el('p', { class: 'card-foot', text: `${t('gate.policy')}: ${report.policy?.scope ?? ''}` }));
  elements.gateContent.replaceChildren(...nodes);
}

/* ------------------------------------------------------------------ */
/* Internal (system / developer) panels                                */
/* ------------------------------------------------------------------ */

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
  return parts.length ? parts.join(' · ') : t('internal.readOnly');
}

function dependencySummaryText(dependencies) {
  if (!dependencies) return '—';
  const skills = dependencies.skills ?? [];
  if (skills.length === 0) return valueLabel('none');
  return skills.map((skill) => skill.split('/').at(-1)).join(', ');
}

function renderRegistry() {
  const payload = state.internal.skills;
  if (!payload) {
    elements.registryContent.replaceChildren(
      emptyParagraph(state.internal.loaded ? t('empty.registry') : t('loadingInternal')),
    );
    return;
  }
  const counts = payload.counts ?? {};
  const bundles = payload.bundles ?? [];
  elements.registryCount.textContent = `${counts.bundles ?? 0} · ${counts.subskills ?? 0} · ${counts.eval_cases ?? 0}`;
  const rows = bundles.flatMap((bundle) =>
    (bundle.subskills ?? []).map((sub) => ({
      skill_id: sub.skill_id,
      version: sub.version ?? '—',
      status: sub.status ?? 'unknown',
      category: sub.category ?? '—',
      outputs: sub.outputs ?? [],
      permissions: sub.permissions ?? null,
      dependencies: sub.dependencies ?? null,
      evals: sub.eval_cases ?? [],
    })),
  );
  elements.registryContent.replaceChildren(
    el(
      'div',
      { class: 'mini-stats' },
      miniStat(t('internal.stat.bundles'), counts.bundles ?? 0),
      miniStat(t('internal.stat.subskills'), counts.subskills ?? 0),
      miniStat(t('internal.stat.evalCases'), counts.eval_cases ?? 0),
      miniStat(
        t('internal.stat.registryInSync'),
        valueLabel(payload.registry?.in_sync ? 'yes' : 'no'),
        payload.registry?.in_sync ? 'success' : 'danger',
      ),
    ),
    buildTable(
      [
        { header: t('internal.col.skill'), cell: (row) => el('span', { class: 'cell-primary', text: row.skill_id }) },
        { header: t('internal.col.version'), cell: (row) => row.version },
        { header: t('col.status'), cell: (row) => pill(row.status, ecosystemTone(row.status)) },
        { header: t('internal.col.category'), cell: (row) => row.category },
        { header: t('internal.col.outputs'), cell: (row) => row.outputs.join(', ') || '—' },
        { header: t('internal.col.permissions'), cell: (row) => permissionSummaryText(row.permissions) },
        { header: t('internal.col.dependsOn'), cell: (row) => dependencySummaryText(row.dependencies) },
        { header: t('internal.col.evals'), cell: (row) => row.evals.length },
      ],
      rows,
      t('panel.registry.title'),
    ),
  );
}

function renderContracts() {
  const payload = state.internal.contracts;
  if (!payload) {
    elements.contractsContent.replaceChildren(
      emptyParagraph(state.internal.loaded ? t('empty.contracts') : t('loadingInternal')),
    );
    return;
  }
  const assetCounts = payload.asset_counts ?? {};
  const lifecycle = assetCounts.by_lifecycle ?? {};
  const results = assetCounts.validation_results ?? {};
  const nodes = [
    el(
      'div',
      { class: 'mini-stats' },
      miniStat(t('internal.stat.health'), payload.ok ? t('gate.pass') : t('gate.blocked'), payload.ok ? 'success' : 'danger'),
      miniStat(t('internal.stat.contractVersion'), payload.contract_version ?? '—'),
      miniStat(t('internal.stat.payloadSchemas'), (payload.payload_schemas ?? []).length),
      miniStat(t('internal.stat.envelopes'), assetCounts.total ?? 0),
    ),
    barList(Object.entries(lifecycle), {
      toneFor: (name) =>
        ({ trusted: 'success', proven: 'success', reviewed: 'info', validated: 'info', draft: 'neutral' })[name] ??
        'neutral',
    }),
    el('p', {
      class: 'card-foot',
      text: `${t('internal.validationResults')}: ${Object.entries(results)
        .map(([name, value]) => `${name}=${value}`)
        .join(' · ')}`,
    }),
  ];
  if ((payload.errors ?? []).length) {
    nodes.push(
      el(
        'ul',
        { class: 'finding-list' },
        payload.errors.slice(0, 20).map((error) =>
          el(
            'li',
            { class: 'finding finding-error' },
            el('span', { class: 'finding-badge finding-badge-error', text: 'ERROR' }),
            el('span', { class: 'finding-code', text: error.code }),
            el('span', {
              class: 'finding-message',
              text: `${error.path ? `${error.path}: ` : ''}${error.message}`,
            }),
          ),
        ),
      ),
    );
  } else {
    nodes.push(
      el('p', {
        class: 'empty',
        text: t('internal.contractsValidated', { n: assetCounts.total ?? 0 }),
      }),
    );
  }
  elements.contractsContent.replaceChildren(...nodes);
}

function renderEvals() {
  const payload = state.internal.evals;
  if (!payload) {
    elements.evalsContent.replaceChildren(
      emptyParagraph(state.internal.loaded ? t('empty.evals') : t('loadingInternal')),
    );
    return;
  }
  const summary = payload.summary ?? {};
  const nodes = [
    el(
      'div',
      { class: 'mini-stats' },
      miniStat(t('internal.stat.cases'), summary.total ?? 0),
      miniStat('PASS', summary.pass ?? 0, summary.fail ? 'warning' : 'success'),
      miniStat('FAIL', summary.fail ?? 0, summary.fail ? 'danger' : 'neutral'),
      miniStat(
        t('internal.stat.notRunBlocked'),
        (summary.not_run ?? 0) + (summary.blocked ?? 0),
        (summary.not_run ?? 0) + (summary.blocked ?? 0) ? 'warning' : 'neutral',
      ),
    ),
    barList(
      [
        ['pass', summary.pass ?? 0],
        ['fail', summary.fail ?? 0],
        ['not_run', summary.not_run ?? 0],
        ['blocked', summary.blocked ?? 0],
      ],
      {
        toneFor: (name) =>
          ({ pass: 'success', fail: 'danger', not_run: 'neutral', blocked: 'warning' })[name] ??
          'neutral',
      },
    ),
  ];
  const nonPass = (payload.cases ?? []).filter((item) => item.verdict !== 'PASS');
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
              text: (item.checks ?? [])
                .filter((check) => check.status !== 'PASS')
                .map((check) => `${check.id}: ${check.detail}`)
                .join(' | '),
            }),
          ),
        ),
      ),
    );
  } else {
    nodes.push(
      el('p', {
        class: 'empty',
        text: t('internal.evalsPassed', { n: summary.total ?? 0 }),
      }),
    );
  }
  if (payload.runtime_evidence) {
    nodes.push(
      el('p', {
        class: 'card-foot',
        text: `${t('internal.runtimeEvidence')}: ${payload.runtime_evidence.status} — ${payload.runtime_evidence.reason}`,
      }),
    );
  }
  if ((payload.unsupported_check_types ?? []).length) {
    nodes.push(
      el('p', {
        class: 'card-foot',
        text: `${t('internal.unsupportedChecks')}: ${payload.unsupported_check_types.join(', ')}`,
      }),
    );
  }
  elements.evalsContent.replaceChildren(...nodes);
}

function renderWorkflows() {
  const payload = state.internal.workflows;
  if (!payload) {
    elements.workflowsContent.replaceChildren(
      emptyParagraph(state.internal.loaded ? t('empty.workflows') : t('loadingInternal')),
    );
    return;
  }
  const items = payload.items ?? [];
  if (items.length === 0) {
    elements.workflowsContent.replaceChildren(emptyParagraph(t('empty.workflows')));
    return;
  }
  elements.workflowsContent.replaceChildren(
    ...items.map((workflow) =>
      el(
        'div',
        { class: 'card' },
        el(
          'div',
          { class: 'card-head' },
          el(
            'div',
            { class: 'card-heading' },
            el('span', { class: 'cell-primary', text: `${workflow.name} (${workflow.id})` }),
            el('span', {
              class: 'cell-secondary',
              text: t('internal.workflowMeta', {
                stages: workflow.stages.length,
                version: workflow.version,
              }),
            }),
          ),
          pill(
            payload.ok ? t('internal.workflowValid') : t('internal.workflowInvalid'),
            payload.ok ? 'success' : 'danger',
          ),
        ),
        el(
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
        ),
      ),
    ),
  );
}

function renderTraceability() {
  const payload = state.internal.traceability;
  if (!payload) {
    elements.traceabilityContent.replaceChildren(
      emptyParagraph(state.internal.loaded ? t('empty.traceability') : t('loadingInternal')),
    );
    return;
  }
  const totals = payload.totals ?? {};
  const nodes = [
    el(
      'div',
      { class: 'mini-stats' },
      miniStat(
        t('internal.stat.coverage'),
        `${totals.coverage_percent ?? 0}%`,
        (totals.coverage_percent ?? 0) === 100 ? 'success' : 'warning',
      ),
      miniStat(t('internal.stat.requirements'), `${totals.covered ?? 0}/${totals.requirements ?? 0}`),
      miniStat(t('internal.stat.scenarios'), totals.scenarios ?? 0),
      miniStat(t('internal.stat.testCases'), totals.test_cases ?? 0),
      miniStat(t('internal.stat.scripts'), totals.test_scripts ?? 0),
      miniStat(t('internal.stat.evidence'), totals.evidence ?? 0),
    ),
  ];
  const rows = (payload.requirements ?? []).map((item) => ({
    requirement_id: item.requirement_id,
    title: item.title,
    scenarios: item.scenarios ?? [],
    test_cases: item.test_cases ?? [],
    covered: item.covered,
    gap: item.gap,
  }));
  if (rows.length) {
    nodes.push(
      buildTable(
        [
          { header: t('internal.col.requirement'), cell: (row) => el('span', { class: 'cell-primary', text: row.requirement_id }) },
          { header: t('col.title'), cell: (row) => row.title ?? '—' },
          { header: t('col.scenarios'), cell: (row) => row.scenarios.length },
          { header: t('internal.col.testCases'), cell: (row) => row.test_cases.length },
          {
            header: t('internal.col.coverage'),
            cell: (row) =>
              pill(row.covered ? valueLabel('covered') : valueLabel(row.gap ?? 'no-case'), row.covered ? 'success' : 'warning'),
          },
        ],
        rows,
        t('sub.requirementCoverage'),
      ),
    );
  } else {
    nodes.push(
      el('p', { class: 'empty', text: corpusMissingText(t('nav.requirements')) }),
    );
  }
  elements.traceabilityContent.replaceChildren(...nodes);
}

function renderLicense() {
  const payload = state.internal.skills;
  if (!payload) {
    elements.licenseContent.replaceChildren(
      emptyParagraph(state.internal.loaded ? t('empty.license') : t('loadingInternal')),
    );
    return;
  }
  const boundary = payload.license_boundary;
  if (!boundary) {
    elements.licenseContent.replaceChildren(emptyParagraph(t('empty.license')));
    return;
  }
  const counts = payload.counts ?? {};
  elements.licenseContent.replaceChildren(
    el(
      'div',
      { class: 'mini-stats' },
      miniStat(t('internal.stat.projectLicense'), boundary.project_license ?? '—'),
      miniStat(t('internal.stat.skillSource'), boundary.skill_source ?? '—'),
      miniStat(t('internal.stat.upstreamCopies'), boundary.upstream_copies ?? 0),
      miniStat(t('internal.stat.skillsShipped'), `${counts.bundles ?? 0} / ${counts.subskills ?? 0}`),
    ),
    el('p', { class: 'card-text', text: boundary.note ?? '' }),
  );
}

/* ------------------------------------------------------------------ */
/* Render orchestration                                                */
/* ------------------------------------------------------------------ */

function renderAll() {
  applyStaticTexts();
  if (state.overview) {
    const summary = state.overview;
    const latest = summary.snapshots?.latest;
    elements.updatedAt.textContent = summary.generated_at
      ? t('updatedAt', { time: formatTime(summary.generated_at) })
      : '';
    if (latest) {
      elements.updatedAt.textContent = `${elements.updatedAt.textContent} · ${latest.id}`;
    }
    renderKpis();
    renderSnapshots();
  }
  renderValidation();
  if (!state.filterOptionsInitialized && state.assets.length) initAssetFilterOptions();
  renderAssets();
  renderRequirements();
  renderScenarios();
  renderCases();
  renderSets();
  renderPlans();
  renderRuns();
  renderFailures();
  renderEvidence();
  renderRisk();
  renderCoverage();
  renderGate();
  renderRegistry();
  renderContracts();
  renderEvals();
  renderWorkflows();
  renderTraceability();
  renderLicense();
}

/* ------------------------------------------------------------------ */
/* Data loading                                                        */
/* ------------------------------------------------------------------ */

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

const DOMAIN_ENDPOINTS = {
  overview: '/api/overview',
  requirements: '/api/requirements',
  scenarios: '/api/scenarios',
  cases: '/api/cases',
  sets: '/api/sets',
  plans: '/api/plans',
  runs: '/api/runs',
  failures: '/api/failures',
  evidence: '/api/evidence',
  evidenceAssets: '/api/evidence-assets',
  risk: '/api/risk',
  gate: '/api/gate',
  validate: '/api/validate',
  snapshots: '/api/snapshots',
  assets: '/api/assets',
};

async function loadAll({ silent = false } = {}) {
  if (state.loading) return;
  state.loading = true;
  setRefreshing(true);
  try {
    const [
      overview,
      requirements,
      scenarios,
      cases,
      sets,
      plans,
      runs,
      failures,
      evidence,
      evidenceAssets,
      risk,
      gate,
      validation,
      snapshots,
      assets,
    ] = await Promise.all([
      fetchJson(DOMAIN_ENDPOINTS.overview),
      fetchJson(DOMAIN_ENDPOINTS.requirements),
      fetchJson(DOMAIN_ENDPOINTS.scenarios),
      fetchJson(DOMAIN_ENDPOINTS.cases),
      fetchJson(DOMAIN_ENDPOINTS.sets),
      fetchJson(DOMAIN_ENDPOINTS.plans),
      fetchJson(DOMAIN_ENDPOINTS.runs),
      fetchJson(DOMAIN_ENDPOINTS.failures),
      fetchJson(DOMAIN_ENDPOINTS.evidence),
      fetchJson(DOMAIN_ENDPOINTS.evidenceAssets),
      fetchJson(DOMAIN_ENDPOINTS.risk),
      fetchJson(DOMAIN_ENDPOINTS.gate),
      fetchJson(DOMAIN_ENDPOINTS.validate),
      fetchJson(DOMAIN_ENDPOINTS.snapshots),
      fetchJson(DOMAIN_ENDPOINTS.assets),
    ]);
    state.overview = overview;
    state.requirements = requirements;
    state.scenarios = scenarios;
    state.cases = cases;
    state.sets = sets;
    state.plans = plans;
    state.runs = runs;
    state.failures = failures;
    state.evidence = evidence;
    state.evidenceAssets = evidenceAssets;
    state.risk = risk;
    state.gate = gate;
    state.validation = validation;
    state.snapshots = snapshots.items ?? [];
    state.assets = assets.items ?? [];
    setError(null);
    renderAll();
    if (elements.internalPanel && elements.internalPanel.open) loadInternal();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setError(t('error.loadFailed', { message }));
    if (!silent) showToast(t('toast.refreshFailed', { message }));
  } finally {
    state.loading = false;
    setRefreshing(false);
  }
}

const INTERNAL_ENDPOINTS = {
  skills: '/api/internal/skills',
  contracts: '/api/internal/contracts',
  evals: '/api/internal/evals',
  workflows: '/api/internal/workflows',
  traceability: '/api/internal/traceability',
};

async function loadInternal() {
  if (state.internal.loaded || state.internalLoading) return;
  state.internalLoading = true;
  try {
    const [skills, contracts, evals, workflows, traceability] = await Promise.all([
      fetchJson(INTERNAL_ENDPOINTS.skills),
      fetchJson(INTERNAL_ENDPOINTS.contracts),
      fetchJson(INTERNAL_ENDPOINTS.evals),
      fetchJson(INTERNAL_ENDPOINTS.workflows),
      fetchJson(INTERNAL_ENDPOINTS.traceability),
    ]);
    state.internal = { loaded: true, skills, contracts, evals, workflows, traceability };
    renderRegistry();
    renderContracts();
    renderEvals();
    renderWorkflows();
    renderTraceability();
    renderLicense();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    showToast(t('toast.refreshFailed', { message }));
  } finally {
    state.internalLoading = false;
  }
}

/* ------------------------------------------------------------------ */
/* Theme                                                               */
/* ------------------------------------------------------------------ */

function currentTheme() {
  const explicit = document.documentElement.dataset?.theme;
  if (explicit === 'light' || explicit === 'dark') return explicit;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function updateThemeButton() {
  elements.themeButton.textContent = t('themeValue', { name: valueLabel(currentTheme()) });
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else if (document.documentElement.dataset) delete document.documentElement.dataset.theme;
  updateThemeButton();
}

function initTheme() {
  let saved = null;
  try {
    saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    saved = null;
  }
  applyTheme(saved === 'light' || saved === 'dark' ? saved : null);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!document.documentElement.dataset?.theme) updateThemeButton();
  });
}

function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // theme still applies for this session
  }
}

/* ------------------------------------------------------------------ */
/* Events and bootstrap                                                */
/* ------------------------------------------------------------------ */

function bindEvents() {
  elements.refreshButton.addEventListener('click', () => loadAll());
  elements.themeButton.addEventListener('click', toggleTheme);
  elements.langButton.addEventListener('click', toggleLanguage);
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

  elements.internalPanel.addEventListener('toggle', () => {
    if (elements.internalPanel.open) loadInternal();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && elements.autoRefresh.checked) {
      loadAll({ silent: true });
    }
  });

  if (typeof window.addEventListener === 'function') {
    window.addEventListener('hashchange', () => {
      const id = sectionFromHash();
      if (id && id !== state.section) showSection(id);
    });
  }

  window.setInterval(() => {
    if (elements.autoRefresh.checked && document.visibilityState === 'visible') {
      loadAll({ silent: true });
    }
  }, REFRESH_INTERVAL_MS);
}

function init() {
  initLanguage();
  initTheme();
  showSection(sectionFromHash() ?? 'overview');
  bindEvents();
  loadAll();
}

/**
 * Diagnostics hook: lets the console (and the tests) inspect the loaded state,
 * the message catalogs and the active language without a build step.
 */
window.qaDashboard = {
  state,
  messages: MESSAGES,
  valueLabels: VALUE_LABELS,
  t,
  applyLanguage,
  showSection,
  loadAll,
  loadInternal,
};

init();
