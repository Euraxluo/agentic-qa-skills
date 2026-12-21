# agentic-qa-skills

一个面向 QA 的本地工具集：**QA 数据模型 + `qa` 命令行 + 中英双语看板**，用来管理需求与规则、场景、测试用例、测试集合、测试计划、测试运行、失败与缺陷、证据、风险覆盖率，并给出一个明确的**发布门禁**结论。

Node.js 20+，**零运行时依赖**（只用 `node:http`、`node:fs`、`node:crypto`、`node:test` 等内置模块），离线可用，不联网、不收集遥测。

> 这个仓库里确实有一套内部技能体系（skill bundles、sub-skills、contracts、harness、eval dataset），
> 它是**实现层**：开发者用它来约束、诊断和演进这套工具。它不在 `qa --help` 的主命令里，
> 也不在默认首页上，更不属于发布门禁。见 [内部实现层](#内部实现层skills-contracts-harness)。

## 快速开始

```bash
# 需要 Node.js 20+，无需 npm install（没有依赖）
node bin/qa.js init --dir my-project     # 生成 qa-data/ 起步数据（可选，仓库自带一份示例）
cd my-project

node bin/qa.js overview                  # QA 质量总览：门禁结论、覆盖率、风险、运行、失败、证据
node bin/qa.js gate check                # 发布门禁：每项检查独立给出通过 / 失败 / 跳过
node bin/qa.js requirements list         # 需求与规则，含追溯到它们的场景与用例
node bin/qa.js scenarios list            # 场景
node bin/qa.js cases list                # 测试用例与自动化脚本
node bin/qa.js sets list                 # 动态测试集合及其解析结果
node bin/qa.js plans resolve plan-auth-release --json
node bin/qa.js runs list --status failed
node bin/qa.js failures list --open
node bin/qa.js evidence list --kind log
node bin/qa.js risk report --json
node bin/qa.js validate                  # 校验 qa-data + 资产契约
node bin/qa.js serve                     # 看板 http://127.0.0.1:4317
npm test                                 # 全量测试（node:test）
```

也可以在仓库里直接运行（使用自带的 `qa-data/` 示例数据）：

```bash
npm link            # 之后可直接用 qa <command>
qa overview
qa serve --port 4317
```

## 两层：用户功能层 与 内部实现层

| 层 | 面向 | 内容 |
| --- | --- | --- |
| **用户功能层** | QA 工程师、测试负责人 | QA 资产（需求与规则 / 场景 / 测试用例 / 测试资产）、测试管理（测试集合 / 测试计划）、执行与结果（运行 / 失败与缺陷 / 证据）、风险与覆盖率、发布门禁 |
| **内部实现层** | 工具开发者、治理 | skill bundles、sub-skills、skill contract、asset envelope contract、registry、workflows、harness、eval dataset |

CLI 和看板的默认入口只暴露用户功能层；内部实现层通过 `qa skills ...`、`qa workflow ...`、
`/api/internal/*` 和看板里折叠的「系统 / 开发者」区域访问。

## CLI 参考

```
qa <command> [options]
```

### 质量总览

| 命令 | 说明 |
| --- | --- |
| `qa overview [--json]` | QA 质量总览：发布门禁结论、QA 对象计数、覆盖率、风险、运行、失败、证据、集合与计划。`qa dashboard` 与 `qa summary` 是它的别名。 |
| `qa risk report [--json]` | 风险与覆盖率报告：风险分布、未覆盖的严重/高风险资产、各组件覆盖、需求追溯缺口。 |
| `qa gate check [--strict] [--json]` | 发布门禁：逐项给出 `pass` / `fail` / `skipped`。默认只报告（退出码 0），`--strict` 在门禁被阻塞时退出码 1。 |

### 需求与设计

| 命令 | 说明 |
| --- | --- |
| `qa requirements list [--kind <requirement\|business_rule>] [--lifecycle <l>] [--tag <t>] [--component <c>] [--gap] [--q <text>] [--json]` | 列出需求与业务规则，以及追溯到它们的场景和测试用例；`--gap` 只看有缺口的。 |
| `qa scenarios list [--lifecycle <l>] [--tag <t>] [--component <c>] [--q <text>] [--json]` | 列出场景及其上游需求/规则与下游测试用例。 |
| `qa cases list [--kind <test_case\|test_script>] [--lifecycle <l>] [--tag <t>] [--component <c>] [--q <text>] [--json]` | 列出测试用例与自动化脚本，以及它们覆盖的场景。 |

### 测试管理

| 命令 | 说明 |
| --- | --- |
| `qa sets list [--tag <t>] [--json]` | 列出动态测试集合，带解析后的大小与选择器描述。 |
| `qa sets resolve <setId> [--param k=v]... [--strict] [--json]` | 把一个测试集合解析成确定的资产集合。`--all` 解析全部，解析失败退出码 1。 |
| `qa plans list [--json]` | 列出测试计划的目标与门禁。 |
| `qa plans resolve <planId> [--param k=v]... [--strict] [--json]` | 解析计划为确定资产集合并评估门禁；`--strict` 在门禁失败时退出码 1。`--all` 解析全部。 |

### 执行与结果

| 命令 | 说明 |
| --- | --- |
| `qa runs list [--status <s>] [--plan <planId>] [--json]` | 列出运行记录：状态、计划、环境、通过数、时间。 |
| `qa failures list [--open] [--asset <id>] [--component <c>] [--json]` | 列出失败 / 不稳定 / 阻塞结果，以及 QA 资产语料里的缺陷。 |
| `qa evidence list [--kind <k>] [--run <runId>] [--asset <assetId>] [--json]` | 列出运行证据记录与 QA 证据资产。 |

### 项目、校验与界面

| 命令 | 说明 |
| --- | --- |
| `qa init [--dir <path>] [--project <name>] [--force] [--json]` | 生成 `qa-data/`：16 个测试资产、5 个动态测试集合、4 个计划、5 次运行、20 条证据和一个可复现快照。目标目录非空时拒绝覆盖，除非 `--force`。 |
| `qa validate [--data-dir <path>] [--skills-dir <path>] [--json]` | 校验 schema、关系、选择器可解析性、快照可复现性与 QA 资产语料。有错误时退出码 1。 |
| `qa assets list [--type <t>] [--tag <tag>] [--lifecycle <s>] [--risk <r>] [--maturity <m>] [--component <c>] [--q <text>] [--json]` | 列出 / 过滤测试资产。多个标签必须同时匹配。 |
| `qa assets validate-contracts [--json]` | 用 `contracts/asset-envelope.schema.json` 与 `contracts/payloads/*.schema.json` 校验 QA 资产信封与 payload，并给出生命周期、证据与追溯统计。 |
| `qa snapshot [create] [--id <id>] [--json]` / `snapshot verify [--all \| --id <id>]` / `snapshot list` / `snapshot show` | 创建快照（数据未变时不写文件）、验证可复现性、列出或查看快照。 |
| `qa serve [--port <port>] [--host <host>] [--data-dir <path>]` | 启动本地看板与 JSON API（默认 `http://127.0.0.1:4317`）。 |
| `qa --help` / `qa --version` | 帮助 / 版本号。 |

全局选项：`--data-dir <path>`（默认 `./qa-data`）、`--json`（机器可读输出）、`--help`、`--version`。
`--param` 值按 JSON 字面量解析：数字、布尔、`null`、数组/对象（`--param 'requiredTags=["contract","smoke"]'`），其余按字符串。`-p` 是 `--port` 的别名。

`qa skills ...` 与 `qa workflow ...` 仍然可用，但只出现在 `qa --help` 的
「Developer / internal」小节里，细节见 [内部实现层](#内部实现层skills-contracts-harness)。

## 看板与 JSON API

```bash
node bin/qa.js serve                  # http://127.0.0.1:4317
node bin/qa.js serve --port 4400
node bin/qa.js serve --data-dir ./other/qa-data
```

看板是纯静态 HTML/CSS/JS（无构建步骤、无外部资源），带上严格 CSP 与 `X-Content-Type-Options: nosniff`。

**导航（11 个 QA 视图 + 1 个开发者区域）**：QA 总览、需求与规则、场景、测试用例、测试集合、测试计划、
测试运行、失败与缺陷、证据、风险与覆盖率、发布门禁，以及折叠的「系统 / 开发者」。

- **QA 总览**：7 张 KPI 卡（测试资产、整体覆盖率、高风险未覆盖、需求·场景、最近一次运行、未关闭失败、发布门禁）、
  校验面板、快照面板，以及可搜索/筛选的测试资产清单（类型、生命周期、风险）。
- **需求与规则 / 场景 / 测试用例**：来自 `qa-data/envelope` 的 QA 资产语料，带生命周期、优先级、上游与下游追溯。
- **测试集合 / 测试计划**：选择器解析结果、参数、解析出的资产与门禁结论。
- **测试运行**：最近一次运行、状态分布、全部运行记录。
- **失败与缺陷**：失败/不稳定/阻塞结果（未关闭 vs 期间已解决）与语料中的缺陷。
- **证据**：运行证据记录与 QA 证据资产。
- **风险与覆盖率**：风险分布、未覆盖的严重/高风险资产、覆盖率环与各组件通过情况、需求追溯缺口。
- **发布门禁**：逐项检查表与阻塞项。
- **系统 / 开发者**（默认折叠、展开时才请求 `/api/internal/*`）：技能注册表、契约健康度、eval 覆盖、工作流、追溯、许可边界。

**多语言**：默认中文，右上角按钮一键切换 English；选择保存在 `localStorage`（key `qa-dashboard-lang`），
切换时用已加载的数据整页重渲染，不刷新、不重新请求 API。覆盖范围包括页面标题、导航、KPI 标签、
面板标题与说明、按钮、表头、状态与枚举值标签、空状态、错误与运行时提示（`document.documentElement.lang` 同步更新）。

**其它**：每 20 秒自动刷新（页面可见时）、浅色/深色主题切换（`localStorage` key `qa-dashboard-theme`）。

### JSON API（只读，仅 `GET` / `HEAD`）

面向领域的接口（看板默认读这些）：

| 端点 | 返回 |
| --- | --- |
| `GET /api/health` | 服务版本、data 目录是否存在 |
| `GET /api/overview` | 质量总览：summary + QA 对象计数 + 需求覆盖率 + 门禁摘要 + `generated_at`（`/api/summary` 仍是同一份 summary） |
| `GET /api/requirements` / `:id` | 需求与业务规则（`kind`、`lifecycle`、`tag`、`component`、`gap`、`covered`、`q` 过滤） |
| `GET /api/scenarios` / `:id` | 场景及其上游 / 下游 |
| `GET /api/cases` / `:id` | 测试用例与脚本 |
| `GET /api/defects` / `:id` | 缺陷 |
| `GET /api/sets` / `:id`, `GET /api/sets/:id/resolve?param=value` | 测试集合与解析（`/api/test-sets` 保留兼容） |
| `GET /api/plans` / `:id`, `GET /api/plans/:id/resolve?param=value` | 测试计划与解析（含门禁） |
| `GET /api/runs` / `:id` | 测试运行 |
| `GET /api/failures` | 失败结果 + 语料中的缺陷（`open=true`、`asset`、`component`、`tag` 过滤） |
| `GET /api/evidence` / `:id` | 运行证据记录 |
| `GET /api/evidence-assets` / `:id` | QA 证据资产 |
| `GET /api/risk` | 风险与覆盖率报告 |
| `GET /api/gate` | 发布门禁报告（逐项检查 + 阻塞项 + 策略说明） |
| `GET /api/validate` | 完整校验报告（含 ecosystem 分区） |
| `GET /api/snapshots` | 快照与可复现性 |
| `GET /api/assets` / `:id` | 测试资产清单（`type`、`tag`、`lifecycle`、`risk`、`maturity`、`component`、`q` 过滤）+ `latest_result` |

内部 / 开发者接口（不在默认首页的数据里）：

| 端点 | 返回 |
| --- | --- |
| `GET /api/internal/skills` | 技能注册表视图 |
| `GET /api/internal/ecosystem` | 完整内部生态投影 |
| `GET /api/internal/contracts` / `evals` / `workflows` / `traceability` | 相应的内部视图 |

兼容保留：`/api/summary`、`/api/test-sets`、`/api/skills`、`/api/ecosystem`、`/api/contracts`、
`/api/evals`、`/api/workflows`、`/api/traceability` 仍然可用（与 `/api/internal/*` 返回同样的 payload）。

未知路由返回 `404` JSON；不支持的方法返回 `405`；缺少 data 目录返回 `503`（`/api/health` 仍返回 `200`）。

## 数据模型

```
qa-data/
  config.json           项目元数据 + 看板标题/副标题
  assets/<id>.json      测试资产（CLI、集合/计划选择器、看板和快照读的扁平记录）
  envelope/<id>.json    QA 资产语料：requirement / business_rule / scenario / test_case / test_script / defect / evidence / test_data
  test-sets/<id>.json   动态选择器 + 参数默认值
  test-plans/<id>.json  目标 + 门禁
  test-runs/<id>.json   执行结果
  evidence/<id>.json    日志、截图、链路、报告
  snapshots/<id>.json   数据摘要 + 解析后的集合与计划
```

一条记录一个 JSON 文件，文件名 `<id>.json`。枚举与必填字段在 `src/lib/schema.js`。

两种资产表示刻意共存：`assets/*.json` 是既有的扁平记录（集合 DSL、计划、快照都基于它，行为未变）；
`envelope/*.json` 是 QA 资产契约记录，带生命周期、来源、关联与校验历史，是
`qa requirements/scenarios/cases`、`qa gate check` 和看板领域面板的数据源。
快照摘要仍然只覆盖五个既有集合。

### 测试资产（`qa-data/assets`）

```json
{
  "id": "asset-auth-mfa-challenge",
  "name": "MFA challenge flow",
  "description": "End-to-end MFA challenge UI flow with timeout regression coverage.",
  "asset_type": "ui-flow",
  "tags": ["auth", "mfa", "smoke", "security"],
  "lifecycle_status": "active",
  "maturity_level": "stable",
  "related_component": "auth-service",
  "risk_level": "critical",
  "owner": "identity-team",
  "provenance": {
    "source": "intent-mining",
    "reference": "JIRA-AUTH-221",
    "created_at": "2026-11-18T08:30:00.000Z",
    "created_by": "qa-intent-miner"
  },
  "requirements": ["AUTH-221", "SEC-032"],
  "created_at": "2026-11-18T08:30:00.000Z",
  "updated_at": "2026-12-18T15:00:00.000Z"
}
```

- `asset_type`：`unit`、`api`、`ui-flow`、`e2e`、`contract`、`security`、`data`、`performance`、`accessibility`
- `lifecycle_status`：`proposed`、`active`、`deprecated`、`archived`
- `maturity_level`：`experimental`、`developing`、`stable`、`hardened`
- `risk_level`：`low`、`medium`、`high`、`critical`
- `provenance.source`：`manual`、`intent-mining`、`impact-analysis`、`incident`、`migration`、`automation`
- `tags` 必填且至少一项。

### QA 资产语料（`qa-data/envelope`）

| 语料类型 | 字段 | 说明 |
| --- | --- | --- |
| `requirement` / `business_rule` | `qa requirements list` | 需求与规则，`--gap` 找出没有场景或用例的 |
| `scenario` | `qa scenarios list` | 场景，含 `derived_from` 上游与覆盖它的用例 |
| `test_case` / `test_script` | `qa cases list` | 用例与自动化脚本，含 `covers` / `verifies` |
| `defect` | `qa failures list` | 缺陷，含 `severity` 与被引用的证据 |
| `evidence` | `qa evidence list` | 证据资产，含 `run_id`、`uri`、`digest` |

信封契约（`contracts/asset-envelope.schema.json` + `contracts/payloads/*.schema.json`）定义了
身份、生命周期（`draft → validated → reviewed → proven → trusted`）、来源、关联、版本三元组与 payload 槽位。
详见 [`contracts/README.md`](contracts/README.md)。

### 动态测试集合

```json
{
  "id": "ts-component-regression",
  "name": "Component regression ({{component}})",
  "selector": {
    "all": [{ "related_component": "{{component}}" }, { "tags": ["regression"] }],
    "none": [{ "lifecycle_status": "archived" }]
  },
  "params": { "component": "checkout-web" },
  "tags": ["regression", "parameterized"]
}
```

### 测试计划

```json
{
  "id": "plan-auth-release",
  "name": "Auth release gate",
  "risk_level": "high",
  "params": { "component": "auth-service" },
  "targets": [
    "ts-smoke",
    { "test_set": "ts-component-regression" },
    { "selector": { "all": [{ "provenance": { "source": "incident" } }] } }
  ],
  "gates": [
    { "type": "min_asset_count", "value": 6 },
    { "type": "require_risk_coverage", "value": ["critical", "high"] },
    { "type": "require_evidence", "value": true }
  ]
}
```

目标可以是集合 id 字符串、`{ "test_set": "<id>", "params": {...} }` 或 `{ "selector": {...}, "params": {...} }`。
支持的门禁：`min_asset_count`、`max_asset_count`、`require_asset`、`require_risk_coverage`、`require_evidence`。

### 运行与证据

```json
{
  "id": "run-2026-12-17-01",
  "plan_id": "plan-payments-canary",
  "status": "failed",
  "environment": "production-canary",
  "commit": "c9e0f10",
  "started_at": "2026-12-17T22:05:00.000Z",
  "finished_at": "2026-12-17T22:19:00.000Z",
  "results": [
    {
      "asset_id": "asset-payments-refund-ledger",
      "status": "failed",
      "duration_ms": 7400,
      "evidence": ["ev-2026-12-17-01-payments-refund-ledger-log"]
    }
  ]
}
```

```json
{
  "id": "ev-2026-12-17-01-payments-refund-ledger-log",
  "run_id": "run-2026-12-17-01",
  "asset_id": "asset-payments-refund-ledger",
  "kind": "log",
  "uri": "artifacts/run-2026-12-17-01/payments-refund-ledger/log.txt",
  "captured_at": "2026-12-17T22:06:00.000Z",
  "digest": "sha256:…",
  "summary": "Ledger mismatch: refund amount duplicated for partial refunds."
}
```

运行状态：`passed`、`failed`、`running`、`blocked`、`cancelled`。结果状态：`passed`、`failed`、`skipped`、`flaky`、`blocked`。
证据类型：`log`、`screenshot`、`trace`、`report`、`metric`、`video`、`artifact`。

## 发布门禁

`qa gate check` 只回答一个 QA 问题：**当前的资产、运行和证据是否支持发布**。它包含 7 项检查：

| 检查 id | 通过条件 |
| --- | --- |
| `qa-data-valid` | `qa-data` 的 schema、关系、选择器与快照校验无错误 |
| `qa-asset-contracts` | `qa-data/envelope` 通过资产信封 / payload / 关系 / 生命周期契约（无语料或无条件契约时记为 `skipped`） |
| `snapshot-reproducible` | 最新快照与当前数据摘要一致（没有快照时为 `skipped`） |
| `no-open-failures` | 没有未关闭的失败记录 |
| `high-risk-covered` | 所有严重 / 高风险测试资产的最新结果都是通过 |
| `plan-gates-satisfied` | 所有测试计划都能解析且门禁全部满足 |
| `requirement-traceability` | 每个需求都能追溯到一个测试用例（没有需求资产时为 `skipped`） |

`skipped` 从不阻塞发布；任何 `fail` 都会阻塞。**内部技能体系的 lint / eval 不属于发布门禁**——
所以一个绿灯的门禁意味着「QA 资产与证据支持发布」，而不是「开发工具链自检通过」。
`qa gate check` 默认只报告结论（退出码 0），`--strict` 在阻塞时退出码 1。

## 校验与快照

`qa validate` 检查：

1. **Schema** — 必填字段、枚举、模式、ISO 时间、重复 id、文件名一致性、未知字段（警告）。
2. **关系** — 运行 → 计划/集合/资产，结果 → 证据（含 run/asset 归属），证据 → 运行/资产，计划目标 → 集合，选择器占位符 → 参数或供给它的计划，运行状态与结果一致性。
3. **动态解析** — 每个集合与计划都能解析（或被计划显式参数化）；不满足的门禁记为警告。
4. **快照可复现性** — 重新计算数据摘要与解析结果；最新快照漂移是错误，历史快照漂移是警告。
5. **QA 资产语料** — 信封、payload、关系、生命周期与追溯覆盖率。

退出码在无错误时为 `0`。`--json` 输出包含 `errors[]`、`warnings[]`、`checked` 计数、快照摘要，以及把结论分开的 `sections`：

```jsonc
"sections": {
  "qa_data":            { "status": "pass", "errors": 0, "warnings": 0 },
  "static_validation":  { "status": "pass", "detail": { "contracts": {...}, "skills": {...}, "registry": {...}, "workflows": {...}, "asset_contracts": {...}, "harness": { "status": "pass", "checks": [...] } } },
  "eval_static_checks": { "status": "pass", "cases": 65, "pass": 65, "fail": 0, "not_run": 0, "blocked": 0 },
  "runtime_evidence":   { "status": "NOT_RUN", "reason": "No runtime execution happens during static validation…" }
}
```

快照行为：

- `computeDataDigest` 对 `assets`、`testSets`、`testPlans`、`testRuns`、`evidence` 的规范化 JSON 求哈希（按 id 排序、对象键排序）。
- 快照保存 `data_digest`、`counts`、紧凑资产索引、`resolved_test_sets` 与 `resolved_plans`。
- 快照 id 默认 `snap-<摘要前 12 位>`；`qa snapshot create` 对未变数据是幂等的。
- `qa snapshot verify` 在漂移时退出码 1；`qa overview` 与看板会说明最新快照是否可复现。

## 动态测试集合选择器 DSL

选择器是带 `all` / `any` / `none` 与条件字段的对象，顶层条件等价于 `all`。

| 字段 | 语义 |
| --- | --- |
| `tags` | 资产必须包含全部列出的标签 |
| `tags_any` | 至少包含一个 |
| `asset_type`、`lifecycle_status`、`maturity_level`、`related_component`、`risk_level`、`owner`、`id` | 任一匹配（字符串或数组） |
| `provenance` | 字符串/数组匹配 `provenance.source`；对象匹配字段（`source`、`reference`、`created_at`、`created_by`） |

- `all`：全部满足；`any`：至少一个；`none`：一个都不能满足。
- 参数：`{{name}}` 或 `{{name|default}}`。整串只有一个占位符时保留参数类型（可用数组）；内联占位符只接受标量。
- 优先级：`test_set.params < plan.params < target.params < CLI --param`。
- 结果始终按资产 id 排序；选择器摘要是规范化（键排序）选择器的 `sha256`。

```bash
node bin/qa.js sets resolve ts-component-regression --param component=auth-service --json
node bin/qa.js plans resolve plan-auth-release --json
node bin/qa.js plans resolve --all --strict --json
```

## 示例数据集

| 指标 | 值 |
| --- | --- |
| 测试资产 | 16（13 启用、2 待确认、1 已废弃）— 风险：3 严重、5 高、5 中、3 低 |
| QA 资产语料 | 12（2 需求与规则、3 场景、3 用例与脚本、1 缺陷、2 证据、1 测试数据），需求追溯 100% |
| 动态测试集合 | 5（`ts-smoke` 4、`ts-component-regression` 2、`ts-high-risk-production` 6、`ts-incident-regressions` 3、`ts-dynamic-tagged` 2） |
| 测试计划 | 4，全部门禁满足（`plan-auth-release` 8、`plan-checkout-hotfix` 4、`plan-payments-canary` 3、`plan-full-regression` 10） |
| 测试运行 | 5（2 通过、2 失败、1 运行中） |
| 证据 | 20 条运行证据记录 + 2 个证据资产 |
| 覆盖率 | 50% 整体（8/16），62.5% 已执行，已执行通过率 80% |
| 高风险未覆盖 | 2（`asset-payments-refund-ledger` 失败、`asset-payments-webhook-retry` 不稳定） |
| 失败与缺陷 | 3 条失败记录（2 条未关闭）+ 1 个缺陷 |
| 快照 | 1 个可复现快照 |
| 发布门禁 | **阻塞**：2 项失败（未关闭失败、高风险未覆盖），5 项通过 |

这份示例数据刻意保留失败与未覆盖的高风险资产，所以 `qa gate check` 在老实的报 BLOCKED。

## 内部实现层：skills、contracts、harness

> 以下是工具链的内部实现，用户不需要它来完成 QA 工作。开发者在改这套工具、
> 做治理或排查校验问题时才需要。

### 技能包与子技能

```
skills/<bundle>/
  SKILL.md              role, sub-skill index, workflow, gates, commands
  bundle.yaml           machine-readable bundle contract
  evals/                bundle-level eval case
  references/ examples/ one level deep, linked from SKILL.md
  subskills/<id>/
    SKILL.md skill.yaml input.schema.json output.schema.json
    validation.yaml evals/ references/ examples/ scripts/check.mjs
```

| 技能包 | 角色 | 子技能 |
| --- | --- | --- |
| [`qa-requirement-intelligence`](skills/qa-requirement-intelligence/SKILL.md) | Requirement Analyst | `requirement-decomposition`, `business-rule-extraction`, `requirement-ambiguity-analysis` |
| [`qa-scenario-engineering`](skills/qa-scenario-engineering/SKILL.md) | Scenario Designer | `scenario-generation`, `edge-case-discovery`, `state-transition-analysis` |
| [`qa-test-design`](skills/qa-test-design/SKILL.md) | Test Designer | `test-case-generation`, `test-case-review`, `coverage-validation` |
| [`qa-test-automation`](skills/qa-test-automation/SKILL.md) | Automation Engineer | `test-automation-generation` + api / browser / mobile / integration adapters |
| [`qa-test-intelligence`](skills/qa-test-intelligence/SKILL.md) | Impact Analyst, Test Set Curator | `impact-analysis`, `test-set-curation`, `test-execution-planning` |
| [`qa-failure-intelligence`](skills/qa-failure-intelligence/SKILL.md) | Failure Analyst | `failure-triage`, `bug-reproduction`, `root-cause-analysis`, `flaky-test-detection`, `regression-analysis` |
| [`qa-asset-governance`](skills/qa-asset-governance/SKILL.md) | QA Critic, Asset Governor | `asset-deduplication`, `asset-validation`, `asset-promotion`, `asset-versioning`, `provenance-management`, `relationship-discovery` |
| [`qa-exploratory-testing`](skills/qa-exploratory-testing/SKILL.md) | Exploratory Tester | `agentic-browser-testing`, `observability-driven-testing`, `exploratory-session` |
| [`qa-dashboard`](skills/qa-dashboard/SKILL.md) | QA Lead | `qa-console-review` |

9 个技能包、28 个子技能、65 个 eval 用例 —— 用 `qa skills list --json` 与 `registry/skills.json` 核对。

内部命令（都在 `qa --help` 的「Developer / internal」小节）：

| 命令 | 说明 |
| --- | --- |
| `qa skills list [--bundle <id>] [--status <s>] [--json]` | 列出注册的子技能：版本、类别、状态、输出、eval 数量。 |
| `qa skills show <skill-id> [--json]` | 查看一个技能包或子技能：契约摘要、权限、依赖、eval 结论。 |
| `qa skills validate [--json]` | 校验契约、技能包、子技能、registry、工作流、资产契约与 eval 用例。 |
| `qa skills eval --skill <skill-id> \| --all [--json]` | 运行每个 eval 用例的确定性静态检查，`PASS` / `FAIL` / `NOT_RUN` / `BLOCKED` 分开报告。 |
| `qa workflow show <workflow-id> [--json]` / `qa workflow validate [--json]` | 查看或校验内部工作流定义。 |

### 契约、注册表与 harness

| 产物 | 用途 |
| --- | --- |
| [`contracts/skill-contract.schema.json`](contracts/skill-contract.schema.json) | 每个 `bundle.yaml` / `skill.yaml` 必须满足的契约 |
| [`contracts/skill-contract.yaml`](contracts/skill-contract.yaml) | 人类可读对照表，与 schema 逐字段比对，不允许漂移 |
| [`contracts/asset-envelope.schema.json`](contracts/asset-envelope.schema.json) + [`contracts/payloads/*.schema.json`](contracts/payloads) | QA 资产信封与各类型 payload 的契约（这是用户功能层也在用的那一份） |
| [`registry/skills.json`](registry/skills.json) | 技能包与子技能注册表，`node harness/sync-registry.mjs --write` 重新生成 |
| [`workflows/requirement-to-qa-assets.yaml`](workflows/requirement-to-qa-assets.yaml) | 需求 → 场景 → 用例 → 评审 → 治理 |
| [`workflows/change-to-test-execution.yaml`](workflows/change-to-test-execution.yaml) | 影响分析 → 集合筛选 → 计划 → 执行 → 失败分析 → 资产演进 |
| `harness/*.mjs` | 零依赖确定性检查：契约 lint、schema 校验、registry/磁盘一致性、依赖解析、追溯覆盖率、证据绑定、版本独立性、eval 静态检查 |

```bash
node harness/run-all.mjs              # 全部 harness 检查
node harness/lint-skills.mjs          # 技能包 / 子技能契约 lint
node harness/check-registry.mjs       # registry 与磁盘一致性
node harness/check-traceability.mjs   # requirement → scenario → test case 覆盖
node harness/check-evidence.mjs       # 证据绑定 + 晋升证据
node harness/check-versions.mjs       # 资产 / schema / 技能版本独立性
node harness/run-evals.mjs            # eval 静态检查
```

### eval 数据集与诚实报告

每个 eval 用例都有相同七个字段 —— `id`、`input`、`expected`、`anti_patterns`、`checks`、`oracle`、`status` ——
`checks` 是可执行的静态检查（`contract`、`frontmatter`、`json_schema`、`asset_envelope`、`asset_id_prefix`、
`provenance_binding`、`version_independence`、`resource_links`、`forbidden_regex` 等）。

65 个 eval 用例**不会**做的事：不调用任何模型或 LLM 评审（`oracle_policy` 处处是 `static_only`）；
跑不了的检查报 `NOT_RUN`，未知检查类型报 `BLOCKED`，只有所有检查通过才是 `PASS`；
不把任何外部项目的历史测试结果当作自己的验证。

`qa validate`、`qa skills validate`、`qa skills eval` 分三行打印**静态校验**、**eval 静态检查**、
**运行时证据（NOT_RUN）**，避免把静态全绿误读成运行时已验证。

### 职责边界

| 层 | 拥有 | 不拥有 |
| --- | --- | --- |
| **Agent** | 决定跑哪个技能包、调用工具、向人或其他 agent 提问 | 技能契约、资产 schema、门禁语义 |
| **技能包 / 子技能** | 流程、决策规则、输入输出契约、校验规则、权限、追溯策略 | 执行测试、保存状态、编造证据 |
| **工具 / 运行时** | 跑脚本、采集证据、评估门禁 | 决定测什么、晋升资产 |
| **QA 资产** | 已知什么、可信到什么程度（生命周期、记录、来源、关联） | 自己给自己发证 |

### 从 0.1.x 的六个扁平技能升级

| 0.1 技能 | 现在 |
| --- | --- |
| `qa-intent-mining` | `qa-requirement-intelligence`（+ `qa-scenario-engineering`） |
| `qa-asset-curation` | `qa-asset-governance` |
| `qa-impact-analysis` | `qa-test-intelligence` |
| `qa-test-planning` | `qa-test-design`、`qa-scenario-engineering`、`qa-test-intelligence` |
| `qa-failure-diagnosis` | `qa-failure-intelligence` |
| `qa-dashboard` | `qa-dashboard/qa-console-review` |

数据模型没有变化：选择器 DSL、计划、运行、证据、快照与 `qa-data/assets/*.json` 照旧校验与解析，
`qa summary`、`qa assets`、`qa plans`、`qa snapshot` 的命令与输出形状保持不变。

## 项目结构

```
agentic-qa-skills/
  bin/qa.js                 CLI 入口
  src/
    cli.js                  参数解析、命令分发、帮助
    index.js                编程接口导出
    commands/
      domain.js             overview, risk, gate, requirements, scenarios, cases, sets, runs, failures, evidence
      summary.js validate.js assets.js plans.js snapshot.js serve.js init.js
      skills.js workflow.js  内部 / 开发者命令
    lib/
      qa-domain.js          QA 领域模型：语料投影、过滤、风险报告、发布门禁
      store.js              qa-data 集合加载 + 加载错误
      schema.js             枚举、允许字段、id / 摘要模式
      selector.js           选择器 DSL：规范化、参数、匹配、解析、描述
      resolve.js            集合 / 计划解析、参数优先级、门禁
      snapshot.js           数据摘要、快照构建 / 校验 / 创建
      validate.js           schema + 关系 + 选择器 + 快照 + 内部技能检查
      summary.js            纯函数质量摘要（不含时间戳）
      dashboard-server.js   http 服务：静态看板 + JSON API（领域 + /api/internal/*）
      assets-query.js       资产过滤（CLI 与 API 共用）
      params.js             CLI / query 参数解析
      starter-data.js fixtures.js   确定性起步数据集
      skills.js yaml.js json-schema.js ecosystem.js skill-bundles.js workflows.js
      asset-contracts.js evals.js ecosystem-report.js harness-checks.js   （内部实现层）
      format.js util.js errors.js package-info.js
  contracts/                内部技能契约 + QA 资产信封 / 关系 / payload 契约
  registry/skills.json      内部技能注册表
  workflows/                内部工作流定义
  harness/                  确定性检查脚本
  skills/                   9 个技能包 / 28 个子技能
  dashboard/                index.html, styles.css, app.js（零依赖、中英双语）
  qa-data/                  示例数据集（`qa init` 生成）+ envelope/ QA 资产语料
  test/                     node:test 测试（领域 CLI、领域 API、看板渲染、i18n、契约、注册表、工作流、eval、追溯、权限）
  research/                 只读参考资料与分析报告（不作为代码交付）
  .github/workflows/ci.yml  GitHub Actions CI（Node 20/22/24）
```

更多设计取舍见 [`ARCHITECTURE.md`](ARCHITECTURE.md)。

## 开发

```bash
npm test                  # node --test test/（无需安装依赖）
npm run validate          # node bin/qa.js validate
npm run overview          # node bin/qa.js overview
npm run dashboard         # node bin/qa.js serve
npm run skills:validate   # 内部：node bin/qa.js skills validate
npm run skills:eval       # 内部：node bin/qa.js skills eval --all
npm run workflow:validate # 内部：node bin/qa.js workflow validate
npm run contracts:validate# node bin/qa.js assets validate-contracts
npm run harness           # node harness/run-all.mjs
npm run registry:sync     # node harness/sync-registry.mjs --write
npm run snapshot          # node bin/qa.js snapshot create
npm run check             # validate + skills validate + workflow validate + test
```

提交指南见 [`CONTRIBUTING.md`](CONTRIBUTING.md)，内部设计见 [`ARCHITECTURE.md`](ARCHITECTURE.md)。

## 研究资料与许可边界

`research/` 保存了形成这套设计时做的调研：`REFERENCE_ANALYSIS.md`、各仓库报告，以及六个公开 QA 技能仓库的只读快照
（本地留档，不随包发布也不执行 —— `npm test` 只跑 `test/`）。`research/sources/` 下的完整快照与
`research/raw/tarballs/` 已被 Git 忽略，也排除在 `package.json#files` 之外。

- 本仓库的每个技能包、子技能、契约、harness 检查与 eval 用例都是**原创**（`source: original`、`license: MIT`）。
  参考仓库只用来借鉴结构思路（阶段门禁、oracle 门禁、分层 eval 报告、追溯），没有复制内容。
- 没有复制任何 **PolyForm Noncommercial** 仓库的内容 —— 没有提示词、`SKILL.md` 文本、模板、脚本或 eval 用例。
- 不把任何外部项目的历史测试结果、eval 分数或 CI 证据当作本项目的验证结果。
- 文中提到的第三方工具（Playwright、Cypress、Jira、Grafana…）各自遵循其许可与商标，本项目不打包它们。

`registry/skills.json` 记录了这条边界（`license_boundary`），harness 会在缺失时报错，看板的「系统 / 开发者」区域会渲染它。

## 发布到 GitHub（维护者清单）

1. **创建 GitHub 仓库**（空的，不带 README/license），例如 `agentic-qa-skills`。
2. **初始化 git 并推送**：
   ```bash
   git init -b main
   git add .
   git commit -m "feat: QA CLI, data model and bilingual dashboard"
   git remote add origin git@github.com:<your-org>/agentic-qa-skills.git
   git push -u origin main
   ```
3. **启用 GitHub Actions**（CI 跑 `qa validate`、`npm test` 与看板 API 冒烟测试，Node 20/22/24）。
4. 可选：设置仓库描述/主题（`qa`、`testing`、`dashboard`），开启分支保护，创建 `v0.2.0` tag/release。
5. 可选 npm 发布：包无依赖且暴露 `qa` bin，先确认名称可用再 `npm publish --access public`。

## License

MIT —— 见 [`LICENSE`](LICENSE)。
