# Dashboard JSON API 参考

`qa serve` 启动的本地 HTTP 服务（默认 `http://127.0.0.1:4317`）同时提供静态看板与只读 JSON API。仅支持 `GET` / `HEAD`；其他方法返回 `405`。响应带 `Cache-Control: no-store`，每次请求重新读取 `qa-data`。

## 端点总览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/` | 看板页面 `dashboard/index.html` |
| GET | `/styles.css`, `/app.js` | 静态资源（同目录内，无外部依赖） |
| GET | `/api/health` | 服务信息与数据目录是否存在 |
| GET | `/api/summary` | 与 `qa summary --json` 同源的汇总 + `generated_at` |
| GET | `/api/assets` | 资产列表，支持过滤（见下） |
| GET | `/api/assets/:id` | 单个资产 + `latest_result` |
| GET | `/api/test-sets` | 动态集合列表 + 默认参数解析结果 |
| GET | `/api/test-sets/:id` | 单个集合详情 + `resolution` |
| GET | `/api/test-sets/:id/resolve` | 用查询参数作为 params 解析集合 |
| GET | `/api/plans` | 测试计划列表 + 解析结果 |
| GET | `/api/plans/:id` | 单个计划详情 + `resolution` |
| GET | `/api/plans/:id/resolve` | 用查询参数作为 params 解析计划 |
| GET | `/api/runs` | 全部 test runs（按 `started_at` 升序） |
| GET | `/api/runs/:id` | 单个 run |
| GET | `/api/evidence` | 全部 evidence（按 id 升序） |
| GET | `/api/evidence/:id` | 单条 evidence |
| GET | `/api/snapshots` | 快照列表与 `reproducible` 状态 |
| GET | `/api/validate` | 完整校验报告（包含 skills，如果存在 `skills/`） |

未知 API 路径返回 `404 { "error": "not_found", "message": ... }`。数据目录不存在时业务 API 返回 `503 { "error": "data_dir_missing" }`（`/api/health` 仍返回 200 并给出 `data_dir_exists: false`）。

## `/api/assets` 过滤参数

可重复或逗号分隔（`tags` 支持逗号拆分）：

| 参数 | 语义 |
| --- | --- |
| `type` / `asset_type` | 资产类型 any-of |
| `tag` | 必须包含的标签（多个 tag 取交集） |
| `tags` | 同 `tag`，支持 `tags=auth,smoke` |
| `lifecycle` / `status` | 生命周期 any-of |
| `risk` | 风险等级 any-of |
| `maturity` | 成熟度 any-of |
| `component` | 组件 any-of |
| `q` | 对 id、name、description、component、owner、tags 做不区分大小写子串搜索 |

响应形状：

```json
{
  "count": 4,
  "total": 16,
  "filters": { "types": [], "tags": ["smoke"], "lifecycles": [], "risks": [], "maturities": [], "components": [], "query": "" },
  "items": [
    {
      "id": "asset-auth-login-api",
      "name": "Login API contract",
      "asset_type": "api",
      "lifecycle_status": "active",
      "maturity_level": "stable",
      "risk_level": "high",
      "related_component": "auth-service",
      "tags": ["auth", "smoke", "contract", "regression"],
      "latest_result": { "status": "passed", "run_id": "run-2026-12-19-01", "run_status": "running", "run_started_at": "..." }
    }
  ]
}
```

## 解析端点

`/api/test-sets/:id/resolve` 与 `/api/plans/:id/resolve` 把 query string 当作参数（值按 JSON-ish 解析：数组、数字、布尔、字符串）：

```bash
curl -s 'http://127.0.0.1:4317/api/test-sets/ts-component-regression/resolve?component=auth-service'
curl -s 'http://127.0.0.1:4317/api/test-sets/ts-dynamic-tagged/resolve?requiredTags=%5B%22contract%22%2C%22smoke%22%5D'
curl -s 'http://127.0.0.1:4317/api/plans/plan-auth-release/resolve?component=auth-service'
```

响应包含 `ok`、`params`、`count`、`ids`、`assets`（精简字段）；计划还包含 `gates`、`errors`、`targets`。解析失败时 `ok: false` 且 `error` / `errors` 给出原因，HTTP 状态仍为 200（便于前端展示）。

## `/api/summary` 主要字段

- `totals`: `assets`、`test_sets`、`test_plans`、`test_runs`、`evidence`、`snapshots`
- `assets`: `byType`、`byLifecycle`、`byMaturity`、`byRisk`、`byComponent`
- `coverage`: `tracked_assets`（未归档）、`executed_assets`、`passing_assets`、`overall_percent`、`executed_percent`、`pass_rate_percent`、`by_component[]`
- `risk`: `distribution`、`high_risk_total`、`high_risk_uncovered`、`uncovered[]`
- `runs`: `by_status`、`pass_rate_percent`、`latest`、`recent[]`（含 `result_counts`）
- `failures`: `total`、`open`、`items[]`（`is_latest`、`evidence`、`latest_status` 等）
- `test_sets.items[]`: `ok`、`count`、`ids`、`selector_description`、`params`、`error`
- `plans.items[]`: `ok`、`count`、`ids`、`gates[]`、`targets[]`、`errors[]`
- `snapshots`: `total`、`latest`（`reproducible`、`data_digest`）、`current_digest`
- `validation`: `ok`、`errors`（数量）、`warnings`（数量）
- `generated_at`（仅 API 添加，CLI `summary` 不包含时间戳以保证纯函数输出）

## 安全与运行

- 默认只监听 `127.0.0.1`；如需局域网访问显式传 `--host 0.0.0.0`。
- 静态文件路径做了 `..` 越界与目录限制，只服务 `dashboard/` 目录内文件。
- 页面响应带 CSP（`default-src 'self'`，无外部脚本/样式/字体）与 `X-Content-Type-Options: nosniff`。
- 服务不写文件、不调用外部网络。
