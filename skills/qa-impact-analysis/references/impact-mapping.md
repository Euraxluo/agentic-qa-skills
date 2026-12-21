# 影响映射参考（Impact Mapping）

## 1. 变更 → 组件映射

| 变更信号 | 映射方式 | 示例 |
| --- | --- | --- |
| 路径前缀 | `src/<component>/…` 或 `services/<component>/…` → `related_component` | `services/payments-api/ledger.ts` → `payments-api` |
| 包/模块名 | 包名或入口目录映射到组件 | `web/checkout` → `checkout-web` |
| PR 标题/描述 | 提取组件名与领域词 | `fix(auth): MFA timeout` → `auth-service` |
| 事故编号 | `provenance.reference` 命中，如 `INC-2087` | 直接关联 `asset-payments-refund-ledger` |
| 无明确路径 | 在报告中列为"假设映射"，并给出置信度 | 需人工确认后再决定回归范围 |

映射不到组件时不要臆造：列出待确认项，并先用标签（`tags_any`）做保守范围。

## 2. 影响分层

### 第 1 层：直接受影响

- `related_component` 等于变更组件，或
- `tags` 命中变更领域标签（如 `checkout`、`payments`、`auth`），或
- 事故编号 / PR 编号命中 `provenance.reference`。

### 第 2 层：契约相邻

- 上游或下游组件共享 `contract` 标签，或
- 被计划门禁 `require_asset` 指定，或
- 最新结果不是 `passed` 且 `risk_level` 为 `high`/`critical`。

### 第 3 层：回归友军

- 命中 `ts-incident-regressions`（`provenance.source=incident`）且 `lifecycle_status=active` 的资产。
- 计划中用于风险覆盖的 `require_risk_coverage`（`critical`/`high`）资产。

## 3. 动态集合与计划的命中关系

- 每个 Test Set 的 selector 经过参数替换后确定性解析，资产按 `id` 升序排列。
- 计划的解析结果 = 所有 target 解析结果的并集（`sortedUnique`）。
- 修改 `component` 参数只会影响使用了 `{{component}}` 的 selector；例如 `ts-component-regression` 在 `component=checkout-web` 时命中 `asset-checkout-cart-totals`、`asset-checkout-order-api`。
- 计划的 `ok` 由"target 无错误 && 所有 gates 通过"决定；`require_risk_coverage` 缺少任一风险等级会立即失败。

## 4. 典型命令

```bash
# 基础影响扫描
node bin/qa.js assets list --component auth-service --json
node bin/qa.js assets list --tag smoke --tag regression --json

# 计划级影响
node bin/qa.js plans resolve plan-auth-release --json
node bin/qa.js plans resolve --all --json

# 临时重定向参数化集合（不写文件）
node bin/qa.js plans resolve plan-checkout-hotfix --param component=checkout-web --json

# 验证变更后的数据
node bin/qa.js validate
node bin/qa.js snapshot create
```

## 5. 缺口判定表

| 现象 | 判定 | 建议交接 |
| --- | --- | --- |
| 组件没有任何资产 | 完全缺口 | `qa-intent-mining` 产出候选 |
| 只有 `proposed`/`experimental` 资产 | 未成熟缺口 | `qa-asset-curation` 评审，`qa-test-planning` 暂不纳入门禁 |
| `high`/`critical` 资产最新结果非 `passed` | 风险敞口 | `qa-failure-diagnosis` 追踪失败原因 |
| 资产缺少 evidence | 证据缺口 | 补运行记录或在 plan 中打开 `require_evidence` |
| 计划 `require_asset` 指定资产未解析到 | 范围漂移 | 修正 selector 或 tags |

## 6. 报告结构建议

每条结论至少包含：`signal`（变更信号）、`layer`（影响层级）、`reason`（依据字段与值）、`assets`、`test_sets`、`plans`、`suggested_commands`。可直接参考 `examples/impact-report.json`。
