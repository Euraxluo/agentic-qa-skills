# 风险驱动测试规划手册

## 1. 计划设计步骤

1. **写清 objective**：一句话说明"什么发布/变更，在什么风险下，必须验证到什么程度"。
2. **列 target 来源**：
   - 静态集合：`"ts-smoke"`
   - 参数化集合：`{ "test_set": "ts-component-regression" }`（由 `plan.params.component` 驱动）
   - 临时精确范围：`{ "selector": { ... } }`（复用 DSL，不必先建集合）
3. **设定 params**：把可变维度放到 `plan.params`（如 `component`），便于 CLI 覆盖与复用。
4. **选 gates**：门禁必须可失败、可解释、与风险匹配。
5. **解析并核对**：`qa plans resolve <id> --json`，确认 `ids` 与预期一致，检查 `gates` 的 `detail`。
6. **记录取舍**：在 objective 或 PR 描述中说明为什么不纳入某些资产（如 deprecated、非目标组件）。

## 2. 门禁目录

| gate | value | 语义 | 适用场景 |
| --- | --- | --- | --- |
| `min_asset_count` | number | 解析出的唯一资产数 ≥ value | 防止 selector 意外收缩为空/过小 |
| `max_asset_count` | number | 解析出的唯一资产数 ≤ value | 防止集合膨胀导致流水线过慢 |
| `require_asset` | asset id | 该资产必须在解析结果中 | 关键路径资产（如支付面板）不可遗漏 |
| `require_risk_coverage` | risk 数组 | 解析结果覆盖所有列出的风险等级 | 发布门禁需要覆盖 critical/high |
| `require_evidence` | boolean | 每个解析资产至少有一条 evidence 记录 | 强调证据可追溯的合规/审计场景 |

门禁评估结果写入计划解析的 `gates` 字段：`{ "type": "...", "passed": true/false, "detail": "..." }`。计划 `ok` 要求 target 无错误且所有 gates 通过。

## 3. 按发布场景的推荐组合

| 场景 | 目标 | 推荐 targets | 推荐 gates |
| --- | --- | --- | --- |
| 常规发布 | 稳定证据 + 风险覆盖 | smoke + `ts-component-regression` + `ts-incident-regressions` | `min_asset_count`、`require_risk_coverage: [critical, high]`、`require_evidence: true` |
| 热修 | 最小但精准 | `ts-component-regression` + 精确 inline selector | `min_asset_count`、`require_asset`（关键资产） |
| Canary | 事故回归优先 | `ts-incident-regressions` + 组件 regression | `min_asset_count`、`require_risk_coverage`、`require_evidence: true` |
| 定时全量 | 广覆盖、低频 | active + stable/hardened 的 inline selector | `min_asset_count`、`require_risk_coverage` |

## 4. 风险与覆盖目标对照

- `critical` 资产：必须出现在发布门禁计划或 canary 计划中；`require_asset` 优先。
- `high` 资产：至少被一个活跃 Test Set 命中；`require_risk_coverage` 覆盖。
- `proposed` / `experimental` 资产：默认不进门禁，由 `qa-asset-curation` 评审后再纳入。
- `deprecated` 资产：用 `none: [{ "lifecycle_status": "deprecated" }]` 或显式排除，避免噪声。

## 5. 参数化设计守则

- 参数名语义明确：`component`、`requiredTags`、`environment`。
- 数组参数使用整值占位符：`"tags": "{{requiredTags}}"`；不要写成 `"tags": ["{{requiredTags}}"]`。
- 测试集提供合理默认值，保证看板与单独解析可用；计划可以覆盖。
- `plan.params` 作用于所有 target；`target.params` 只影响单个 target，用于一次性的局部覆盖。

## 6. 验证清单

- [ ] `node bin/qa.js plans resolve <plan> --json`：`errors` 为空，`count` 合理，`ok` 符合预期。
- [ ] `node bin/qa.js plans resolve --all --strict --json`：所有计划 `ok`（若某些计划故意失败，记录原因）。
- [ ] `node bin/qa.js validate`：0 error。
- [ ] `node bin/qa.js snapshot create` 后 `node bin/qa.js snapshot verify`：全部 reproducible。
- [ ] 对参数化集合，至少用另一个 `--param` 值验证过重定向行为。

## 7. 与其他技能的边界

- 资产内容（标签、风险、生命周期）由 `qa-asset-curation` 维护；规划技能只消费这些字段。
- 失败原因由 `qa-failure-diagnosis` 判定；规划技能依据其结论决定是否调整门禁。
- 看板仅展示解析与门禁结果，不替代这里的设计与验证步骤。
