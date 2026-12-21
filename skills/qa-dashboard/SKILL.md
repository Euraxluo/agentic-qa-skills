---
name: qa-dashboard
version: 1.0.0
license: MIT
description: 启动并解读本地 QA 看板与 JSON API，汇总资产数量、风险敞口、覆盖率、运行状态、最近失败与动态集合解析结果，并配合校验与快照流程排查异常。
triggers:
  - 需要查看 QA 资产、风险、覆盖率、运行状态与最近失败的全景
  - 用户要求启动看板或查询 JSON API（summary、assets、test-sets、plans、runs、validate、snapshots）
  - 需要在浏览器中检查动态 Test Set 与测试计划的解析/门禁状态
  - 看板显示校验失败、快照过期或解析错误，需要定位原因
inputs:
  - qa-data/（assets、test-sets、test-plans、test-runs、evidence、snapshots、config.json）
  - skills/（校验面板会检查技能 frontmatter 与 references/examples 链接）
outputs:
  - 本地看板（默认 http://127.0.0.1:4317）与 JSON API 响应
  - 基于指标的健康结论与后续动作建议
  - 故障定位结论（通常转交 validate/snapshot/planning 技能）
quality_gates:
  - 看板只读 qa-data，不修改数据；所有修复动作回到对应技能执行
  - 指标口径以 qa summary / /api/summary 为准，不手算或用过时截图
  - 端口、主机与数据目录可配置，默认仅监听 127.0.0.1
---

# QA Dashboard

启动本地看板与 JSON API，把 `qa-data` 变成可读的 QA 健康视图，并用它驱动下一步决策。

## 触发条件

- 需要总览资产数量、风险分布、覆盖率、运行状态、最近失败与动态集合结果。
- 需要把某个计划/动态集合解析结果可视化或提供给其他工具（JSON API）。
- 看板出现异常（验证失败、快照 stale、解析错误）需要定位。
- 用户要求"打开看板"或"看看 QA 健康度"。

## 工作流

1. **确认数据就绪**：运行 `node bin/qa.js validate`；若无 `qa-data`，先运行 `node bin/qa.js init`。
2. **启动服务**：`node bin/qa.js serve`（默认 `http://127.0.0.1:4317`）；可选 `--port`、`--host`、`--data-dir`。服务每次请求重新读取数据，编辑 qa-data 后点击 Refresh 即可看到变化。
3. **读顶部 KPI**：
   - `QA assets`：总量与生命周期分布。
   - `Overall coverage`：最新结果 passed 的资产 / 未归档资产（`tracked_assets`）。
   - `High-risk uncovered`：critical/high 且最新结果不是 passed 的数量（与 `risk.uncovered` 同源）。
   - `Latest run`：最新一次运行状态与计划。
   - `Open failures`：当前仍为最新失败/异常的记录数；`failures.total` 含已被后续通过覆盖的历史失败。
   - `Dynamic sets · plans`：可解析的动态集合数与计划门禁通过数。
4. **下钻面板**：
   - **Risk & exposure**：风险分布 + 未覆盖高风险资产（含最新状态与 run id）。
   - **Coverage**：总体环图、执行率、执行通过率、按组件覆盖条、生命周期分布。
   - **Run status**：最新 run 的结果分布、状态分布、近期 run 列表。
   - **Dynamic test sets**：每个集合的 selector 描述、参数、解析资产数与错误。
   - **Test plans**：targets、门禁逐项通过情况、解析并集。
   - **Recent failures**：失败/异常结果表，区分 `open` 与 `resolved since`，显示 evidence 数量（悬停查看 id）。
   - **Validation**：错误/警告列表与检查计数（含 skills）。
   - **Snapshots**：最新快照是否可复现、当前数据摘要、快照列表。
   - **QA assets**：可按搜索/类型/生命周期/风险过滤的资产表（含最新结果）。
5. **用 JSON API 自动化**：接口清单与字段见 [references/dashboard-api.md](references/dashboard-api.md)。例如：
   ```bash
   curl -s http://127.0.0.1:4317/api/summary | head
   curl -s 'http://127.0.0.1:4317/api/test-sets/ts-component-regression/resolve?component=auth-service'
   curl -s 'http://127.0.0.1:4317/api/plans/plan-checkout-hotfix/resolve?component=checkout-web'
   ```
6. **异常处理**：
   - 验证失败：看 Validation 面板的 `code` 与 `path`，回到 `qa-asset-curation` / `qa-test-planning` 修复数据。
   - 快照 stale：确认数据变更合理后运行 `node bin/qa.js snapshot create`，再 `snapshot verify`。
   - 动态集合解析错误：检查参数是否缺失、selector 字段是否合法。
   - `data_dir_missing`：运行 `node bin/qa.js init` 或检查 `--data-dir`。
7. **输出结论**：结合 [examples/dashboard-review.json](examples/dashboard-review.json) 的结构，给出"关键指标 → 异常项 → 建议动作/交接"。

## 输入

- `qa-data/` 全部数据与 `qa-data/config.json`（项目名、看板标题/副标题）。
- `skills/` 目录（`/api/validate` 会一并校验技能格式）。
- 可选的 `--data-dir`、`--port`、`--host`。

## 输出

- 运行中的本地看板与 API（只读）。
- 指标解读：覆盖率、高风险未覆盖、运行状态、失败趋势、门禁状态。
- 异常定位结论与建议命令/交接对象。

## 质量约束

- **只读**：看板不写 qa-data；任何修复通过 CLI 与对应技能完成。
- **口径一致**：引用数值时说明口径（例如 coverage 分母为未归档资产；failures.open 为当前仍最新者）。
- **安全默认**：默认只绑定 `127.0.0.1`，不对外暴露；无外部 CDN、无遥测。
- **实时刷新**：API 每次请求重新加载数据；页面自动刷新 20 秒一次，仅当页面可见且开关开启。
- **可访问与可读**：保留 HTML 语义结构、颜色对比与键盘可达；不依赖颜色作为唯一状态编码（同时有文字标签）。
- **不臆造**：看板没有展示的字段（如具体日志内容）需通过读取 evidence 文件或在 API/CLI 获取，不能猜。

## 参考与示例

- JSON API 端点与字段：[references/dashboard-api.md](references/dashboard-api.md)
- 看板巡检报告示例：[examples/dashboard-review.json](examples/dashboard-review.json)

## 命令速查

```bash
node bin/qa.js serve
node bin/qa.js serve --port 4400 --host 127.0.0.1
node bin/qa.js serve --data-dir ./other/qa-data
curl -s http://127.0.0.1:4317/api/health
curl -s http://127.0.0.1:4317/api/validate
```

## 上下游衔接

- 指标异常 → `qa-failure-diagnosis`（失败归因）、`qa-impact-analysis`（风险敞口影响面）。
- 动态集合/门禁异常 → `qa-test-planning`。
- 资产字段/标签/生命周期异常 → `qa-asset-curation`。
- 新缺口 → `qa-intent-mining`。
