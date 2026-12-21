# 失败诊断标准（Diagnosis Rubric）

## 1. 根因类别

| 类别 | 典型证据 | 典型下一步 | 负责人 |
| --- | --- | --- | --- |
| 产品缺陷 | 断言在多个环境稳定失败；trace 显示业务逻辑错误；账本/数据不一致 | 提交缺陷单，保留资产为 `active`，关联事故编号 | 组件 owner |
| 测试缺陷 | 断言与最新规格不符；选择器易碎；固定等待导致超时 | 修测试或降低断言脆弱度，补 evidence | QA 资产 owner |
| 环境/基础设施 | 依赖超时、配额、部署未就绪；失败集中在 setup 阶段 | 重跑并记录环境信息；修复流水线 | 平台/运维 |
| 数据一致性 | 夹具过期、缓存/账本状态不对；仅在共享环境失败 | 修正测试数据或清理状态 | QA/组件 owner |
| 需求变更 | 行为按新规格变化；PR 关联明确 | 更新资产断言说明与 requirements | QA + 产品 |
| flaky | 无代码变更，pass/fail 摆动；evidence 含时序或重试差异 | 标记 flaky，评估隔离，不作为通过 | QA 资产 owner |

## 2. 置信度评估

- **高**：至少两条独立证据（例如 `trace` + `log`）指向同一原因，且失败可稳定复现。
- **中**：只有一条证据指向原因，或仅在部分环境复现。
- **低**：证据缺失、互相矛盾或只有现象没有因果链。

报告中的每条结论都应带置信度；低置信度结论只能作为假设，不能作为关闭失败的依据。

## 3. flaky 识别步骤

1. 找出同一 `asset_id` 最近若干次运行的结果序列（按 `started_at` 升序）。
2. 若代码/环境未变而结果在 `passed` 与 `failed` 间摆动，进入 flaky 候选。
3. 检查 evidence：trace/log 是否显示超时、重试、并发、时钟或依赖抖动。
4. 决定处置：
   - 保留资产、从门禁移除（修改 plan selector 或 gate）；
   - 或在 `notes` 写隔离说明并保持 `active`（由 `qa-asset-curation` 评审是否下调 maturity）；
   - 修复测试或环境后重新运行并补 evidence。

## 4. 失败影响排序

排序依据（优先级从高到低）：

1. `risk_level = critical` 且最新结果 `failed`。
2. `risk_level = high` 且最新结果 `failed` 或 `flaky`。
3. 命中发布门禁（plan gates）的失败。
4. 同一资产在最近 N 次运行中重复失败。
5. 只有 `blocked`/`skipped` 的结果（先排查基础设施）。

## 5. 诊断报告必填字段

- `run_id`、`asset_id`、`status`、`risk_level`、`related_component`
- `evidence`: 数组，每项包含 `id`、`kind`、`summary`
- `root_cause_category`、`confidence`、`reasoning`
- `impact`: 受影响 plan / test set / 关联事故
- `next_actions`: 每项包含动作、负责人、是否需要修改 qa-data
- `verification`: 修改后要运行的命令

## 6. 禁止事项

- 不把 flaky 结论写成 passed。
- 不删除失败 run 或 evidence 来"变绿"。
- 不在缺少 evidence 时凭直觉归因为"环境问题"。
- 不为通过门禁而临时降低 `require_risk_coverage`；如需调整，必须走 `qa-test-planning` 评审并在报告中说明。
