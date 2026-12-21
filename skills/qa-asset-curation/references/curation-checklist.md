# 资产治理检查清单（Curation Checklist）

## 1. 字段规范

| 字段 | 规则 | 常见问题 |
| --- | --- | --- |
| `id` | `^[a-z0-9][a-z0-9._-]*$`，与文件名一致 | 修改 name 时误改 id |
| `name` | 可读、动词/对象清晰 | 与 id 完全重复、含版本号 |
| `asset_type` | 枚举：`unit`、`api`、`ui-flow`、`e2e`、`contract`、`security`、`data`、`performance`、`accessibility` | 把 contract 写成 integration |
| `tags` | 至少 1 个非空字符串；建议包含领域、用途、组件相关词 | 标签过大（`all`）、重复标签 |
| `lifecycle_status` | `proposed`、`active`、`deprecated`、`archived` | 未评审就设为 active |
| `maturity_level` | `experimental`、`developing`、`stable`、`hardened` | 新增即标 hardened |
| `related_component` | 与团队组件名一致 | 使用仓库路径或人名 |
| `risk_level` | `low`、`medium`、`high`、`critical` | 按"感觉"定级，无理由 |
| `provenance.source` | `manual`、`intent-mining`、`impact-analysis`、`incident`、`migration`、`automation` | 自创 source |
| `provenance.reference` | 需求/PR/事故编号或链接 | 缺失、指向已关闭的无关条目 |
| `created_at` / `updated_at` / `last_reviewed_at` | ISO-8601 带时区 | 只写日期、缺时区 |

## 2. 生命周期晋升条件

| 迁移 | 必备条件 |
| --- | --- |
| `proposed → active` | 有 `owner`；断言可执行；至少被一个 test set 或 test plan 解析到 |
| `active → deprecated` | 已有替代资产或功能下线计划；`notes` 说明替代者 |
| `deprecated → archived` | 不再被任何 plan 的 `require_asset` / `require_evidence` 命中；无未完成事故跟进 |
| `experimental → developing` | 至少一次真实运行结果（含 evidence） |
| `developing → stable` | 连续多次最新结果为 passed，断言覆盖正常与异常路径 |
| `stable → hardened` | 明确沉淀为回归网（`regression` 标签），且在计划门禁中使用 |

## 3. 去重与合并

1. 以 `related_component` 分组，比较 `name`、`description`、`tags`、`requirements`。
2. 相同断言的资产合并：
   - 保留被更多 test set / plan 引用的 id。
   - 把另一方的 `requirements`、`links` 并入主资产。
   - 重复方设为 `deprecated`，`notes` 写 `Superseded by <id>`。
3. 若两个资产断言不同但共享标签，不要合并，改为细化 `tags`。

## 4. 风险复核问题

- 失败是否会直接影响资金、身份认证或生产数据完整性？→ 至少 `high`。
- 是否存在绕过校验、重放、幂等失效的可能？→ 检查 `security` / `contract` 资产。
- 事故是否来自缺失的回归网？→ 对应资产提升到 `high`/`critical`，并考虑纳入 `ts-incident-regressions`。
- 资产是否已废弃但仍占高风险管理带宽？→ 评估降级为 `deprecated`。

## 5. 影响力检查（修改前）

```bash
node bin/qa.js assets list --json
node bin/qa.js plans resolve --all --json
node bin/qa.js summary
```

- 修改 `tags`、`risk_level`、`lifecycle_status`、`related_component` 会改变动态 Test Set 的解析结果，必须重跑 `plans resolve --all` 并在快照中体现。
- 修改完成后：

```bash
node bin/qa.js validate
node bin/qa.js snapshot create
node bin/qa.js snapshot verify
```

## 6. 完成判定

- `node bin/qa.js validate` 返回 0，无 error。
- 新快照包含本次变更且 `reproducible`。
- 治理记录可逐条对应到字段变化与理由。
